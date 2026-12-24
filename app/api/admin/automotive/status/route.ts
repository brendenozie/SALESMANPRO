import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { findLeadCompany } from "@/lib/properties/leads";
import { refreshVehiclePages } from "@/lib/automotive/refresh";
import { DealError, setVehicleStage } from "@/lib/automotive/deals";
import { toVehicleStage } from "@/lib/automotive/vehicleStatus";

const schema = z.object({
  listingId: objectIdSchema,
  /** DRAFT, UNDER_INSPECTION, AVAILABLE (or ACTIVE), RESERVED, SOLD or ARCHIVED. */
  targetStatus: z.string().trim().min(1).max(30).optional(),
  isFeatured: z.boolean().optional(),
  showOnGhuba: z.boolean().optional(),
}).refine((b) => b.targetStatus !== undefined || b.isFeatured !== undefined || b.showOnGhuba !== undefined, "Nothing to change");

/**
 * POST /api/admin/automotive/status
 * Where a vehicle stands, whether it is featured, and whether Ghuba shows it. A sale to a known buyer goes through
 * the deal instead (/api/admin/offers/[offerId]).
 */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) return parsed.response;
    const { listingId, targetStatus, isFeatured, showOnGhuba } = parsed.data;
    const stage = targetStatus === undefined ? undefined : toVehicleStage(targetStatus);
    if (targetStatus !== undefined && !stage) return formatResponse(false, null, "Unknown vehicle status", 400);
    const company = await findLeadCompany(context.companyId);
    const vehicle = company && (await prisma.marketplaceListings.findFirst({ where: { id: listingId, companyId: company.id }, select: { id: true, name: true, status: true, fulfillmentStatus: true } }));
    if (!company || !vehicle) return formatResponse(false, null, "Vehicle not found", 404);

    try {
      if (stage) await setVehicleStage(company, vehicle.id, stage, context.user?.name || context.user?.email);
      if (isFeatured !== undefined || showOnGhuba !== undefined) {
        await prisma.marketplaceListings.update({ where: { id: vehicle.id }, data: { ...(isFeatured !== undefined ? { isFeatured } : {}), ...(showOnGhuba !== undefined ? { showOnGhuba } : {}) } });
        await refreshVehiclePages(company, vehicle.id);
      }
    } catch (error) {
      if (error instanceof DealError) return formatResponse(false, null, error.message, error.status);
      throw error;
    }
    await prisma.auditLog.create({
      data: {
        userId: context.user!.id,
        action: "VEHICLE_STATUS_CHANGE",
        details: JSON.stringify({ companyId: company.id, listingId: vehicle.id, from: vehicle.fulfillmentStatus || vehicle.status, to: stage, isFeatured, showOnGhuba }),
      },
    }).catch((e) => console.warn("[VEHICLE_AUDIT]", e?.message));
    const updated = await prisma.marketplaceListings.findUnique({ where: { id: vehicle.id }, select: { id: true, name: true, status: true, fulfillmentStatus: true, listingMarketStatus: true, isAvailable: true, isFeatured: true, showOnGhuba: true } });
    return formatResponse(true, updated, "Vehicle updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["products.edit", "products.publish"], companyRecords: { listingId: "marketplaceListings" } },
);
