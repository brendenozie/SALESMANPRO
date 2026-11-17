import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

    const recordPayoutSchema = z.object({
      orderId: objectIdSchema,
      amount: z.coerce.number().positive("A valid payout amount is required"),
      method: z.string().trim().optional(),
      riderPhone: z.string().trim().optional().nullable(),
      riderName: z.string().trim().optional().nullable(),
      reference: z.string().trim().optional().nullable(),
      notes: z.string().optional().nullable(),
    });

    export const GET = withApiHandler(
      async (_req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

          const orders = await prisma.customerOrder.findMany({
            where: {
              companyId,
              delivery: true,
            },
            select: {
              id: true,
              trackingNumber: true,
              name: true,
              phone: true,
              deliveryFee: true,
              deliveryPersonName: true,
              deliveryPersonContact: true,
              deliveryStatus: true,
              status: true,
              paymentStatus: true,
              totalFinalPrice: true,
              orderAudits: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
            take: 100,
          });

          let totalDeliveryFeesCollected = 0;
          let totalPaidToRiders = 0;
          let pendingPayoutsCount = 0;
          let pendingPayoutsAmount = 0;

          const deliveryOrders = orders.map((order) => {
            const audits = (order.orderAudits as any) || {};
            const riderPayout = audits.riderPayout || null;
            const isPaidToRider = Boolean(riderPayout && riderPayout.status === "PAID");
            const fee = Number(order.deliveryFee || 0);

            totalDeliveryFeesCollected += fee;
            if (isPaidToRider) {
              totalPaidToRiders += Number(riderPayout.amount || fee);
            } else if (fee > 0) {
              pendingPayoutsCount += 1;
              pendingPayoutsAmount += fee;
            }

            return {
              id: order.id,
              trackingNumber: order.trackingNumber || order.id,
              customerName: order.name || "Customer",
              customerPhone: order.phone || "",
              deliveryFee: fee,
              orderTotal: order.totalFinalPrice || 0,
              orderStatus: order.status,
              paymentStatus: order.paymentStatus,
              deliveryStatus: order.deliveryStatus || "PENDING",
              riderName: order.deliveryPersonName || "Unassigned",
              riderPhone: order.deliveryPersonContact || "",
              isPaidToRider,
              riderPayout,
              createdAt: order.createdAt,
            };
          });

          return NextResponse.json({
            success: true,
            data: {
              orders: deliveryOrders,
              summary: {
                totalDeliveryFeesCollected,
                totalPaidToRiders,
                pendingPayoutsCount,
                pendingPayoutsAmount,
              },
            },
          });
        } catch (err: any) {
          console.error("[ADMIN_RIDER_PAYOUTS_GET_ERROR]", err);
          return NextResponse.json(
            { success: false, error: "Failed to fetch rider payouts" },
            { status: 500 }
          );
        }
      },
      { requireAuth: true, requireTenant: true, requireRateLimit: true, allowedRoles: ["ADMIN", "SUPER_ADMIN"] }
);

      export const POST = withApiHandler(
        async (req: NextRequest, context) => {
          try {
            const companyId = context.companyId!;
            const user = context.user!;

            const parsed = await parseJsonBody(req, recordPayoutSchema);
            if ("error" in parsed) {
              return parsed.error;
            }

            const { orderId, amount: numAmount, method, riderPhone, riderName, reference, notes } = parsed.data;

            const order = await prisma.customerOrder.findFirst({
              where: { id: orderId, companyId },
            });

            if (!order) {
              return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
            }

            const audits = (order.orderAudits as any) || {};
            const refCode = reference ? reference.trim().toUpperCase() : `RPAY-${Date.now().toString().slice(-6)}`;
            const assignedRiderName = riderName || order.deliveryPersonName || "Assigned Rider";
            const assignedRiderPhone = riderPhone || order.deliveryPersonContact || "";

            const riderPayoutRecord = {
              status: "PAID",
              amount: numAmount,
              method: method || "MPESA",
              riderPhone: assignedRiderPhone,
              riderName: assignedRiderName,
              reference: refCode,
              paidAt: new Date().toISOString(),
              paidByUserId: user.id,
              paidByName: user.name || user.email || "Store Admin",
              notes: notes || null,
            };

            const updatedOrder = await prisma.customerOrder.update({
              where: { id: orderId },
              data: {
                deliveryPersonName: assignedRiderName,
                deliveryPersonContact: assignedRiderPhone,
                notes: `${order.notes || ""} [Rider Paid: KES ${numAmount} via ${method || "MPESA"} Ref: ${refCode}]`.trim(),
                orderAudits: {
                  ...audits,
                  riderPayout: riderPayoutRecord,
                },
              },
            });

            return NextResponse.json({
              success: true,
              message: `Rider payout of KES ${numAmount} recorded successfully (Ref: ${refCode}).`,
              data: {
                orderId: updatedOrder.id,
                payout: riderPayoutRecord,
              },
            });
    } catch (err: any) {
      console.error("[ADMIN_RIDER_PAYOUTS_POST_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to record rider payout" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, allowedRoles: ["ADMIN", "SUPER_ADMIN"] }
);
