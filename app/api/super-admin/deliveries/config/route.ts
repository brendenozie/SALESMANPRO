import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const patchConfigSchema = z.object({
  transactionFeePercent: z.coerce.number().min(0).max(50).optional(),
  minRiderFee: z.coerce.number().min(0).optional(),
  maxRiderFee: z.coerce.number().min(0).optional(),
  defaultDispatchRadiusKm: z.coerce.number().min(0.1).max(200).optional(),
  maxDispatchRadiusKm: z.coerce.number().min(0.1).max(500).optional(),
  escrowAutoRelease: z.boolean().optional(),
});

// GET /api/super-admin/deliveries/config: Retrieve platform delivery configuration
    export const GET = withApiHandler(
      async () => {
        try {
          let config = await prisma.platformDeliveryConfig.findFirst();

          if (!config) {
            // Initialize with default 4% transaction cost
            config = await prisma.platformDeliveryConfig.create({
              data: {
                transactionFeePercent: 4.0,
                minRiderFee: 100.0,
                maxRiderFee: 5000.0,
                defaultDispatchRadiusKm: 5.0,
                maxDispatchRadiusKm: 25.0,
                escrowAutoRelease: true,
              },
            });
          }

          // Also compute live escrow statistics
          const [escrowAgg, totalEarnings] = await Promise.all([
            prisma.deliveryRequest.aggregate({
              where: {
                paymentType: "GHUBA_ESCROW",
                escrowStatus: { in: ["DEPOSITED", "RELEASED_TO_RIDER"] },
              },
              _sum: { escrowAmount: true, platformFee: true },
              _count: { _all: true },
            }),
            prisma.riderEarning.aggregate({
              _sum: { platformCommission: true, netAmount: true },
            }),
          ]);

              return json({
                success: true,
                data: {
                  ...config,
                  stats: {
                    totalEscrowDeposited: escrowAgg._sum.escrowAmount || 0,
                    totalPlatformCommissionCollected: totalEarnings._sum.platformCommission || 0,
                    totalReleasedToRiders: totalEarnings._sum.netAmount || 0,
                    totalEscrowTrips: escrowAgg._count._all || 0,
                  },
                },
              });
            } catch (error: any) {
              console.error("[GET_PLATFORM_DELIVERY_CONFIG_ERROR]", error);
              return json({ success: false, message: "Failed to load config" }, 500);
            }
          },
          { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);

// PATCH /api/super-admin/deliveries/config: Update transaction fee & platform parameters
    export const PATCH = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const parsed = await parseJsonBody(req, patchConfigSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const {
            transactionFeePercent,
            minRiderFee,
            maxRiderFee,
            defaultDispatchRadiusKm,
            maxDispatchRadiusKm,
            escrowAutoRelease,
          } = parsed.data;

          let config = await prisma.platformDeliveryConfig.findFirst();

              if (!config) {
                config = await prisma.platformDeliveryConfig.create({
                  data: {
                    transactionFeePercent: transactionFeePercent ?? 4.0,
                    minRiderFee: minRiderFee ?? 100.0,
                    maxRiderFee: maxRiderFee ?? 5000.0,
                    defaultDispatchRadiusKm: defaultDispatchRadiusKm ?? 5.0,
                    maxDispatchRadiusKm: maxDispatchRadiusKm ?? 25.0,
                    escrowAutoRelease: escrowAutoRelease ?? true,
                    updatedBy: context.user!.id,
                  },
                });
              } else {
                config = await prisma.platformDeliveryConfig.update({
                  where: { id: config.id },
                  data: {
                    ...(transactionFeePercent !== undefined && { transactionFeePercent }),
                    ...(minRiderFee !== undefined && { minRiderFee }),
                    ...(maxRiderFee !== undefined && { maxRiderFee }),
                    ...(defaultDispatchRadiusKm !== undefined && { defaultDispatchRadiusKm }),
                    ...(maxDispatchRadiusKm !== undefined && { maxDispatchRadiusKm }),
                    ...(escrowAutoRelease !== undefined && { escrowAutoRelease }),
                    updatedBy: context.user!.id,
                  },
                });
              }

                return json({
                  success: true,
                  message: `Platform delivery config updated. Transaction fee set to ${config.transactionFeePercent}%.`,
                  data: config,
                });
              } catch (error: any) {
                console.error("[PATCH_PLATFORM_DELIVERY_CONFIG_ERROR]", error);
                return json({ success: false, message: "Failed to update config" }, 500);
              }
        },
        { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "ADMIN"] }
);
