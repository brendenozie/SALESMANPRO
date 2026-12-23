import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const ALLOWED_STATES = new Set(["ACTIVE", "RESERVED", "SOLD", "UNDER_INSPECTION", "ARCHIVED"]);

const automotiveStatusSchema = z.object({
  listingId: objectIdSchema,
  targetStatus: z.string().trim().min(1),
  handover: z.record(z.unknown()).optional().nullable(),
});

/**
 * POST /api/admin/automotive/status
 * Controlled vehicle availability lifecycle & handover recording.
 */
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, automotiveStatusSchema);
          if (!parsed.success) {
      return parsed.response;
    }

          const { listingId, targetStatus, handover } = parsed.data;

          const normalizedStatus = targetStatus.toUpperCase();
          if (!ALLOWED_STATES.has(normalizedStatus)) {
            return NextResponse.json(
              { success: false, message: `Invalid targetStatus. Allowed: ${Array.from(ALLOWED_STATES).join(", ")}` },
              { status: 400 }
            );
          }

          const existing = await prisma.marketplaceListings.findFirst({
            where: { id: listingId, companyId },
            select: { id: true, name: true, status: true, fulfillmentStatus: true, isAvailable: true },
          });

          if (!existing) {
            return NextResponse.json({ success: false, message: "Vehicle listing not found" }, { status: 404 });
          }

          const isAvailable = normalizedStatus === "ACTIVE";
          const fulfillmentStatus =
            normalizedStatus === "RESERVED"
              ? "RESERVED"
              : normalizedStatus === "SOLD"
                ? "SOLD"
                : normalizedStatus === "UNDER_INSPECTION"
                  ? "UNDER_INSPECTION"
                  : null;

          const updated = await prisma.marketplaceListings.update({
            where: { id: existing.id },
            data: {
              status: normalizedStatus === "ARCHIVED" ? "ARCHIVED" : "ACTIVE",
              fulfillmentStatus,
              isAvailable,
            },
            select: {
              id: true,
              name: true,
              status: true,
              fulfillmentStatus: true,
              isAvailable: true,
            },
          });

                  await prisma.auditLog
                    .create({
                      data: {
                        userId: context.user!.id,
                        companyId,
                        action: "VEHICLE_STATUS_CHANGE",
                        entityType: "marketplaceListings",
                        entityId: existing.id,
                        metadata: {
                          fromStatus: existing.fulfillmentStatus || existing.status,
                          toStatus: normalizedStatus,
                          ...(handover ? { handover: handover as any } : {}),
                        },
                      },
        })
      .catch(() => null);

return NextResponse.json({
  success: true,
  message: `Vehicle status updated to ${normalizedStatus}`,
  data: updated,
});
    } catch (error: any) {
  console.error("[AUTOMOTIVE_STATUS_POST_ERROR]", error);
  return NextResponse.json(
    { success: false, message: "Failed to update vehicle status" },
    { status: 500 }
  );
}
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { listingId: "marketplaceListings" } }
);
