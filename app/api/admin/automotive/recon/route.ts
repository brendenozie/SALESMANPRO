import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const reconSchema = z.object({
  listingId: objectIdSchema,
  reconCost: z.number().min(0).optional(),
  inspectionVerified: z.boolean().optional(),
  inspectionSummary: z.string().max(1000).optional().nullable(),
  publishNow: z.boolean().optional(),
  createJobCard: z.boolean().optional(),
});

/**
 * POST /api/admin/automotive/recon
 * Records pre-sale inspection & recon costs, optionally creates an AUTOMOTIVE_REPAIR job card,
 * and transitions verified vehicles to ACTIVE.
 */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, reconSchema);
      if (!parsed.success) return parsed.response;

      const { listingId, reconCost, inspectionVerified, inspectionSummary, publishNow, createJobCard } =
        parsed.data;

      const existing = await prisma.marketplaceListings.findFirst({
        where: { id: listingId, companyId },
        select: { id: true, name: true, reconCost: true, inspectionVerified: true },
      });

      if (!existing) {
        return NextResponse.json({ success: false, message: "Vehicle listing not found" }, { status: 404 });
      }

      const updateData: Record<string, any> = {};
      if (reconCost !== undefined) updateData.reconCost = reconCost;
      if (inspectionVerified !== undefined) updateData.inspectionVerified = inspectionVerified;
      if (inspectionSummary !== undefined) updateData.inspectionSummary = inspectionSummary;
      if (publishNow) {
        updateData.status = "ACTIVE";
        updateData.fulfillmentStatus = null;
        updateData.isAvailable = true;
        updateData.inspectionVerified = true;
      }

      const updated = await prisma.marketplaceListings.update({
        where: { id: existing.id },
        data: updateData,
        select: {
          id: true,
          name: true,
          reconCost: true,
          inspectionVerified: true,
          inspectionSummary: true,
          status: true,
          fulfillmentStatus: true,
          isAvailable: true,
        },
      });

      let jobCard: { id: string; jobNumber: string } | null = null;
      if (createJobCard) {
        const jobNumber = `RECON-${Date.now().toString().slice(-6)}`;
        jobCard = await prisma.serviceJobCard
          .create({
            data: {
              companyId,
              jobNumber,
              vertical: "AUTOMOTIVE_REPAIR",
              status: "INTAKE",
              customerName: "Internal Dealership Recon",
              assetLabel: existing.name,
              diagnosisNotes: inspectionSummary || "Pre-sale mechanical & body reconditioning",
              estimatedTotal: reconCost ?? 0,
            },
            select: { id: true, jobNumber: true },
          })
          .catch(() => null);
      }

      await prisma.auditLog
        .create({
          data: {
            userId: context.user!.id,
            action: "VEHICLE_RECON_UPDATED",
            details: JSON.stringify({
              companyId,
              entityType: "marketplaceListings",
              entityId: existing.id,
              reconCost: updated.reconCost,
              inspectionVerified: updated.inspectionVerified,
              publishNow: Boolean(publishNow),
              jobCardId: jobCard?.id || null,
            }),
          },
        })
        .catch(() => null);

      return NextResponse.json({
        success: true,
        message: publishNow
          ? "Inspection verified and vehicle published to active inventory."
          : "Recon & inspection details saved.",
        data: { vehicle: updated, jobCard },
      });
    } catch (error: any) {
      console.error("[AUTOMOTIVE_RECON_POST_ERROR]", error);
      return NextResponse.json({ success: false, message: "Failed to save recon/inspection" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
