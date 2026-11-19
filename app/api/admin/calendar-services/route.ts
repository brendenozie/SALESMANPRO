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
                  select: { id: true, companyId: true },
                });
                if (!existingOrder) {
                  return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
                }

                    const mappedStatus = status ? mapToOrderStatus(status) : undefined;
                    const updatedOrder = await prisma.customerOrder.update({
                      where: { id: body.orderId },
                      data: {
                        ...(mappedStatus ? { status: mappedStatus } : {}),
                        ...(notes !== undefined ? { notes } : {}),
                        ...(riderId ? { deliveryPersonName: riderId } : {}),
                      },
                    });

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
              { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

function serviceNotesUpdate(notes: string | undefined) {
  if (notes === undefined) return {};
  return { serviceNotes: notes };
}

function mapToOrderStatus(status: string): OrderStatus {
  const s = status.toUpperCase();
  if (s === "COMPLETED" || s === "DELIVERED") return OrderStatus.COMPLETED;
  if (s === "PROCESSING") return OrderStatus.PROCESSING;
  if (s === "CANCELLED" || s === "REJECTED") return OrderStatus.CANCELLED;
  if (s === "PAID") return OrderStatus.PAID;
  return OrderStatus.PENDING;
}
