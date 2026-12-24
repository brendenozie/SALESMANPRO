import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { findLeadCompany } from "@/lib/properties/leads";
import { refreshVehiclePages } from "@/lib/automotive/refresh";
import { DealError, setVehicleStage } from "@/lib/automotive/deals";
import { vehicleTitle } from "@/lib/automotive/vehicleStatus";
import { generateJobNumber } from "@/lib/services/jobCardSync";

const schema = z.object({
  listingId: objectIdSchema,
  reconCost: z.number().min(0).max(1e12).optional(),
  inspectionVerified: z.boolean().optional(),
  inspectionSummary: z.string().trim().max(1000).optional().nullable(),
  publishNow: z.boolean().optional(),
  createJobCard: z.boolean().optional(),
});

/**
 * POST /api/admin/automotive/recon
 * Records the pre-sale inspection and its cost, can open a workshop job card, and can put the vehicle on sale.
 */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) return parsed.response;
    const { listingId, reconCost, inspectionVerified, inspectionSummary, publishNow, createJobCard } = parsed.data;
    const company = await findLeadCompany(context.companyId);
    const vehicle = company && (await prisma.marketplaceListings.findFirst({ where: { id: listingId, companyId: company.id }, select: { id: true, name: true, make: true, model: true, year: true, mileage: true, vin: true } }));
    if (!company || !vehicle) return formatResponse(false, null, "Vehicle not found", 404);

    try {
      // First, because a vehicle held for a customer cannot be put back on sale.
      if (publishNow) await setVehicleStage(company, vehicle.id, "AVAILABLE", context.user?.name);
    } catch (error) {
      if (error instanceof DealError) return formatResponse(false, null, error.message, error.status);
      throw error;
    }
    const updated = await prisma.marketplaceListings.update({
      where: { id: vehicle.id },
      data: {
        ...(reconCost !== undefined ? { reconCost } : {}),
        ...(inspectionVerified !== undefined ? { inspectionVerified } : {}),
        ...(inspectionSummary !== undefined ? { inspectionSummary } : {}),
      },
      select: { id: true, name: true, reconCost: true, inspectionVerified: true, inspectionSummary: true, status: true, fulfillmentStatus: true, isAvailable: true },
    });
    const jobCard = createJobCard
      ? await prisma.serviceJobCard.create({
          data: {
            companyId: company.id, marketplaceListingId: vehicle.id, jobNumber: generateJobNumber("AUTOMOTIVE_REPAIR"), vertical: "AUTOMOTIVE_REPAIR", stage: "INTAKE",
            customerName: `${company.name} (own stock)`, customerPhone: "", diagnosticFindings: inspectionSummary || "Pre-sale inspection and reconditioning",
            estimatedPartsCost: reconCost ?? 0,
            servicePayload: { assetLabel: vehicleTitle(vehicle), vehicle: { make: vehicle.make || "", model: vehicle.model || "", plate: vehicle.vin || "", mileage: vehicle.mileage || "" } },
          },
          select: { id: true, jobNumber: true },
        })
      : null;
    await refreshVehiclePages(company, vehicle.id);
    await prisma.auditLog.create({
      data: { userId: context.user!.id, action: "VEHICLE_RECON_UPDATED", details: JSON.stringify({ companyId: company.id, listingId: vehicle.id, reconCost, inspectionVerified, publishNow: Boolean(publishNow), jobCardId: jobCard?.id || null }) },
    }).catch((e) => console.warn("[VEHICLE_AUDIT]", e?.message));
    return formatResponse(true, { vehicle: updated, jobCard }, `Inspection saved${publishNow ? ". The vehicle is on sale" : ""}${jobCard ? `. Job card ${jobCard.jobNumber} opened` : ""}.`, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["products.edit", "products.publish"], companyRecords: { listingId: "marketplaceListings" } },
);
