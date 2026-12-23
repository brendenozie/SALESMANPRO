// =========================================================
// app/api/admin/event-orders/[id]/status/route.ts
// =========================================================

import { hasAnyPermission } from "@/lib/rbac";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface Params {
  params: Promise<{ id: string }>;
}

async function updateOrderStatus(request: Request, context: any) {
  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized company context required", 403);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const rawStatus = String(body?.status || "").toUpperCase();

  const validStatuses = ["COMPLETED", "PAID", "PENDING", "REFUNDED", "CANCELLED"];
  if (!rawStatus || !validStatuses.includes(rawStatus)) {
    return formatResponse(
      false,
      null,
      `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
      400
    );
  }

  // Map UI alias COMPLETED -> Prisma TicketPaymentStatus.PAID
  const prismaStatus = rawStatus === "COMPLETED" ? "PAID" : rawStatus;

  const purchase = await prisma.eventTicketPurchase.findFirst({
    where: {
      id,
      OR: [{ companyId }, { event: { companyId } }],
    },
    include: {
      ticket: true,
    },
  });

  if (!purchase) {
    return formatResponse(false, null, "Order not found in your store", 404);
  }

  const may = (...ids: string[]) => hasAnyPermission(context.authContext, ids);

  if (prismaStatus === "PAID" && purchase.paymentStatus !== "PAID" && !may("finance.transactions")) {

    return formatResponse(false, null, "Recording a payment needs the finance permission", 403);

  }

  if (prismaStatus === "REFUNDED" && !may("orders.refund", "finance.transactions")) {

    return formatResponse(false, null, "Recording a refund needs the refund permission", 403);

  }

  // Its places have been released and may be sold again.

  if (["REFUNDED", "CANCELLED"].includes(String(purchase.paymentStatus)) && ["PAID", "PENDING"].includes(prismaStatus)) {

    return formatResponse(false, null, "A cancelled or refunded order cannot be reopened. Create a new one.", 409);

  }

  

  const isTransitioningToCancelled =
    (prismaStatus === "REFUNDED" || prismaStatus === "CANCELLED") &&
    purchase.paymentStatus !== "REFUNDED" &&
    purchase.paymentStatus !== "CANCELLED";

  const updatedPurchase = await prisma.$transaction(async (tx) => {
    // 1. Update purchase payment status
    const updated = await tx.eventTicketPurchase.update({
      where: { id },
      data: {
        paymentStatus: prismaStatus as any,
      },
    });

    // 2. If cancelling or refunding, reinstate ticket inventory & cancel attendee passes
    if (isTransitioningToCancelled && purchase.ticketId) {
      await tx.eventTicket.update({
        where: { id: purchase.ticketId },
        data: {
          quantitySold: {
            decrement: Math.min(purchase.quantity, purchase.ticket?.quantitySold || purchase.quantity),
          },
        },
      });

      await tx.eventTicketAttendee.updateMany({
        where: { purchaseId: id },
        data: {
          checkInStatus: "CANCELLED",
        },
      });
    }

    return updated;
  });

  return formatResponse(
    true,
    {
      order: updatedPurchase,
      newStatus: prismaStatus,
    },
    `Order status successfully updated to ${prismaStatus}`,
    200
  );
}

export const PUT = withApiHandler(updateOrderStatus, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["orders.refund", "orders.cancel", "finance.transactions", "services.manage"], companyRecords: { id: "eventTicketPurchase", ticketId: "eventTicket", purchaseId: "eventTicketPurchase" },
});
export const PATCH = withApiHandler(updateOrderStatus, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["orders.refund", "orders.cancel", "finance.transactions", "services.manage"], companyRecords: { id: "eventTicketPurchase", ticketId: "eventTicket", purchaseId: "eventTicketPurchase" },
});
