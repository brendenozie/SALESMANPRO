import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const resolveDisputeSchema = z.object({
  disputeId: objectIdSchema,
  action: z.enum(["RESOLVED", "DISMISSED"]),
  resolution: z.string().trim().optional().nullable(),
});

// GET /api/super-admin/deliveries/disputes: List disputes
    export const GET = withApiHandler(
      async (req: NextRequest) => {
        try {
          const { searchParams } = new URL(req.url);
          const status = searchParams.get("status");
          const parsedLimit = parseInt(searchParams.get("limit") || "50", 10);
          const limit = Math.min(Math.max(1, Number.isFinite(parsedLimit) ? parsedLimit : 50), 100);

                  const disputes = await prisma.deliveryDispute.findMany({
                    where: status && status !== "ALL" ? { status } : undefined,
                    take: limit,
                    include: {
                      deliveryRequest: {
                        select: {
                          trackingNumber: true,
                          pickupAddress: true,
                          dropoffAddress: true,
                          company: { select: { name: true } },
                        },
                      },
                    },
          orderBy: { createdAt: "desc" },
        });

return json({ success: true, disputes });
    } catch (error: any) {
  console.error("[DISPUTES_GET_ERROR]", error);
  return json({ success: false, message: "Failed to load disputes" }, 500);
}
  },
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);

// POST /api/super-admin/deliveries/disputes: Resolve or dismiss dispute
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const parsed = await parseJsonBody(req, resolveDisputeSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { disputeId, resolution, action } = parsed.data;

            const updated = await prisma.deliveryDispute.update({
              where: { id: disputeId },
              data: {
                status: action === "RESOLVED" ? "RESOLVED" : "DISMISSED",
                resolution: resolution || null,
                resolvedById: context.user!.id,
                resolvedAt: new Date(),
              },
            });

            return json({
              success: true,
              message: `Dispute marked as ${updated.status}.`,
              dispute: updated,
            });
          } catch (error: any) {
            console.error("[DISPUTE_RESOLVE_ERROR]", error);
            return json({ success: false, message: "Failed to resolve dispute" }, 500);
          }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
