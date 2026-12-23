import { restoreOrderInventoryOnCancellation } from "@/lib/inventory/inventory-service";
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import prisma from "@/server/db/prismadb";
import { OrderStatus } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
    export const PATCH = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const { orderItemId, status, date, timeSlot, notes, riderId } = body;

          // 1. Updating an OrderItem or its parent order
          if (orderItemId) {
            if (!isValidObjectId(orderItemId)) {
              return NextResponse.json({ success: false, error: "Invalid orderItemId" }, { status: 400 });
            }
            const orderItem = await prisma.orderItem.findUnique({
              where: { id: orderItemId },
              include: { order: true },
            });

              if (!orderItem || orderItem.order?.companyId !== companyId) {
                return NextResponse.json({ success: false, error: "Service order item not found" }, { status: 404 });
              }

              const refusal = statusProblem(orderItem.order.status, status, context.permissions);
              if (refusal) return NextResponse.json({ success: false, error: refusal.error }, { status: refusal.code });

              // Update the OrderItem
              const updatedItem = await prisma.orderItem.update({
                where: { id: orderItemId },
                data: {
                  ...(date !== undefined ? { date } : {}),
                  ...(timeSlot !== undefined ? { timeSlot } : {}),
                  ...(serviceNotesUpdate(notes)),
                  ...(riderId !== undefined ? { riderId } : {}),
                },
              });

                // If status is provided, update parent CustomerOrder status
                let updatedOrder = null;
                if (status) {
                  const mappedStatus = mapToOrderStatus(status);
                  updatedOrder = await prisma.customerOrder.update({
                    where: { id: orderItem.orderId },
                    data: {
                      status: mappedStatus,
                      ...(riderId ? { deliveryPersonName: riderId } : {}),
                    },
                  });
                  await returnStockIfCancelled(orderItem.order, updatedOrder, companyId, context.user?.id);
                }

                return NextResponse.json({
                  success: true,
                  data: {
                    item: updatedItem,
                    order: updatedOrder || orderItem.order,
                    status: updatedOrder?.status || status,
                  },
                });
              }

              // 2. Direct CustomerOrder update by order ID
              if (body.orderId) {
                if (!isValidObjectId(body.orderId)) {
                  return NextResponse.json({ success: false, error: "Invalid orderId" }, { status: 400 });
                }
                const existingOrder = await prisma.customerOrder.findFirst({
                  where: { id: body.orderId, companyId },
                  select: { id: true, companyId: true, status: true },
                });
                if (!existingOrder) {
                  return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
                }

                    const refusal = statusProblem(existingOrder.status, status, context.permissions);
                    if (refusal) return NextResponse.json({ success: false, error: refusal.error }, { status: refusal.code });
                    const mappedStatus = status ? mapToOrderStatus(status) : undefined;
                    const updatedOrder = await prisma.customerOrder.update({
                      where: { id: body.orderId },
                      data: {
                        ...(mappedStatus ? { status: mappedStatus } : {}),
                        ...(notes !== undefined ? { notes } : {}),
                        ...(riderId ? { deliveryPersonName: riderId } : {}),
                      },
                    });
                    await returnStockIfCancelled(existingOrder, updatedOrder, companyId, context.user?.id);

                    return NextResponse.json({
                      success: true,
                      data: {
                        order: updatedOrder,
                        status: updatedOrder.status,
                      },
                    });
                  }

                  return NextResponse.json(
                    { success: false, error: "Missing orderItemId or orderId" },
                    { status: 400 }
                  );
                } catch (error: any) {
                  console.error("[Calendar Services API Error]:", error);
                  return NextResponse.json(
                    { success: false, error: "Failed to update calendar service" },
                    { status: 500 }
                  );
                }
              },
              { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage", "orders.process"], companyRecords: { orderItemId: "orderItem", orderId: "customerOrder" } }
);

function serviceNotesUpdate(notes: string | undefined) {
  if (notes === undefined) return {};
  return { serviceNotes: notes };
}

/** The calendar moves a booking along. Payments are recorded on the order, not here. */
function statusProblem(current: string | null, next: string | undefined, permissions: string[] = []) {
  if (!next) return null;
  if (String(next).toUpperCase() === "PAID") return { code: 400, error: "Record the payment on the order instead" };
  const mapped = mapToOrderStatus(String(next));
  if (current === "CANCELLED" && mapped !== "CANCELLED") {
    return { code: 409, error: "This order was cancelled and its stock returned. Create a new one." };
  }
  if (mapped === "CANCELLED" && !permissions.some((id) => id === "orders.cancel" || id === "services.manage")) {
    return { code: 403, error: "You do not have permission to cancel orders" };
  }
  return null;
}

async function returnStockIfCancelled(
  before: { id: string; status: string | null },
  after: { status: string | null },
  companyId: string,
  actor?: string,
) {
  if (before.status === "CANCELLED" || after.status !== "CANCELLED") return;
  await restoreOrderInventoryOnCancellation(before.id, companyId, actor || "admin");
}

function mapToOrderStatus(status: string): OrderStatus {
  const s = status.toUpperCase();
  if (s === "COMPLETED" || s === "DELIVERED") return OrderStatus.COMPLETED;
  if (s === "PROCESSING") return OrderStatus.PROCESSING;
  if (s === "CANCELLED" || s === "REJECTED") return OrderStatus.CANCELLED;
  return OrderStatus.PENDING;
}
