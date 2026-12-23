import { hasPermission } from "@/lib/rbac";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { invalidateLogisticsDashboardCache } from "@/lib/logistics/tenantGuards";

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

          // Financial definitions (kept strictly separate so nothing is presented as collected
          // unless the customer's payment actually completed):
          //  - billed:      delivery fees on non-cancelled / non-refunded orders
          //  - collected:   delivery fees on orders whose paymentStatus is COMPLETED
          //  - outstanding: billed but not yet collected
          let totalDeliveryFeesBilled = 0;
          let totalDeliveryFeesCollected = 0;
          let totalDeliveryFeesOutstanding = 0;
          let totalPaidToRiders = 0;
          let pendingPayoutsCount = 0;
          let pendingPayoutsAmount = 0;

          const deliveryOrders = orders.map((order) => {
            const audits = (order.orderAudits as any) || {};
            const riderPayout = audits.riderPayout || null;
            const isPaidToRider = Boolean(riderPayout && riderPayout.status === "PAID");
            const fee = Number(order.deliveryFee || 0);
            const isVoid =
              order.status === "CANCELLED" ||
              order.paymentStatus === "CANCELLED" ||
              order.paymentStatus === "REFUNDED";

            if (!isVoid) {
              totalDeliveryFeesBilled += fee;
              if (order.paymentStatus === "COMPLETED") totalDeliveryFeesCollected += fee;
              else totalDeliveryFeesOutstanding += fee;
            }
            if (isPaidToRider) {
              totalPaidToRiders += Number(riderPayout.amount || 0);
            } else if (fee > 0 && !isVoid) {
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
                totalDeliveryFeesBilled,
                totalDeliveryFeesCollected,
                totalDeliveryFeesOutstanding,
                totalPaidToRiders,
                pendingPayoutsCount,
                pendingPayoutsAmount,
                sampleSize: orders.length,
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
      { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { orderId: "customerOrder" } }
);

      export const POST = withApiHandler(
        async (req: NextRequest, context) => {
          try {
            const companyId = context.companyId!;
            const user = context.user!;

            const parsed = await parseJsonBody(req, recordPayoutSchema);
            if (!parsed.success) {
      return parsed.response;
    }

            const { orderId, amount: numAmount, method, riderPhone, riderName, reference, notes } = parsed.data;

            const order = await prisma.customerOrder.findFirst({
              where: { id: orderId, companyId },
            });

            if (!order) {
              return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
            }

            const audits = (order.orderAudits as any) || {};

            // Prevent double payouts
            if (audits.riderPayout?.status === "PAID") {
              return NextResponse.json(
                {
                  success: false,
                  error: `Rider was already paid for this order (Ref: ${audits.riderPayout.reference || "n/a"}).`,
                },
                { status: 409 }
              );
            }
            if (order.status === "CANCELLED" || order.paymentStatus === "REFUNDED") {
              return NextResponse.json(
                { success: false, error: "Cannot pay a rider for a cancelled or refunded order." },
                { status: 409 }
              );
            }
            const orderFee = Number(order.deliveryFee || 0);
            if (orderFee > 0 && numAmount > orderFee) {
              return NextResponse.json(
                {
                  success: false,
                  error: `Payout (KES ${numAmount}) exceeds the delivery fee charged (KES ${orderFee}).`,
                },
                { status: 400 }
              );
            }
            // With no fee on the order there is nothing to check the amount against.
            if (orderFee <= 0 && !hasPermission(context.authContext, "finance.approve")) {
              return NextResponse.json(
                { success: false, error: "This order has no delivery fee. Someone who can approve payments must record the payout." },
                { status: 403 }
              );
            }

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

            const expenseId = `RPAY-${orderId}`;
            const [updatedOrder, expenseRecord] = await prisma.$transaction([
              prisma.customerOrder.update({
                where: { id: orderId },
                data: {
                  deliveryPersonName: assignedRiderName,
                  deliveryPersonContact: assignedRiderPhone,
                  notes: `${order.notes || ""} [Rider Paid: KES ${numAmount} via ${method || "MPESA"} Ref: ${refCode}]`.trim(),
                  orderAudits: {
                    ...audits,
                    riderPayout: { ...riderPayoutRecord, expenseId },
                  },
                },
              }),
              prisma.expense.create({
                data: {
                  expenseId,
                  companyId,
                  category: "Rider Payouts",
                  description: `Rider payout for order ${order.trackingNumber || order.id}`,
                  vendor: assignedRiderName,
                  amount: numAmount,
                  paymentMethod: (method || "MPESA").toUpperCase(),
                  reference: refCode,
                  costCenter: "Logistics",
                  approvedBy: user.name || user.email || "Store Admin",
                  status: "Paid",
                  notes: notes || null,
                },
              }),
            ]);

            await invalidateLogisticsDashboardCache(companyId);

            return NextResponse.json({
              success: true,
              message: `Rider payout of KES ${numAmount} recorded successfully (Ref: ${refCode}).`,
              data: {
                orderId: updatedOrder.id,
                expenseId: expenseRecord.expenseId,
                payout: { ...riderPayoutRecord, expenseId: expenseRecord.expenseId },
              },
            });
    } catch (err: any) {
      if (err?.code === "P2002") {
        return NextResponse.json(
          { success: false, error: "A payout ledger entry already exists for this order." },
          { status: 409 }
        );
      }
      console.error("[ADMIN_RIDER_PAYOUTS_POST_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to record rider payout" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { orderId: "customerOrder" } }
);
