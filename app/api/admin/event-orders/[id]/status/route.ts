// =========================================================
// app/api/admin/event-orders/[id]/status/route.ts
// =========================================================

import { hasAnyPermission, type PermissionId } from "@/lib/rbac";
import { operatorName } from "@/lib/events/checkIn";
import { clearEventCaches } from "@/lib/events/eventCache";
import { decideEventOrder } from "@/lib/events/paymentReconciliation";
import { declineRefund } from "@/lib/events/ticketOrder";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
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

  const validStatuses = ["COMPLETED", "PAID", "REFUNDED", "CANCELLED", "DECLINE_REFUND"];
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

  const may = (...ids: PermissionId[]) => hasAnyPermission(context.authContext, ids);
  if (rawStatus === "DECLINE_REFUND") {
    if (!may("orders.refund", "finance.transactions")) return formatResponse(false, null, "Deciding a refund needs the refund permission", 403);
    const declined = await declineRefund(companyId, id, String(body?.note || "").slice(0, 500));
    return declined.ok ? formatResponse(true, { newStatus: "PAID" }, "Refund request declined") : formatResponse(false, null, declined.message, declined.status);
  }
  if (prismaStatus === "PAID" && !may("finance.transactions")) {
    return formatResponse(false, null, "Recording a payment needs the finance permission", 403);
  }
  if (prismaStatus === "REFUNDED" && !may("orders.refund", "finance.transactions")) {
    return formatResponse(false, null, "Recording a refund needs the refund permission", 403);
  }

  const result = await decideEventOrder({
    purchaseId: id,
    companyId,
    to: prismaStatus as "PAID" | "CANCELLED" | "REFUNDED",
    by: operatorName(context.user),
  });
  if (!result.ok) return formatResponse(false, null, result.message, result.status);
  await clearEventCaches(companyId, result.order[0]?.eventId);
  const order = result.order.find((p) => p.id === id);
  return formatResponse(
    true,
    { order: { id, eventId: order?.eventId, paymentStatus: order?.paymentStatus, totalAmount: order?.totalAmount }, newStatus: order?.paymentStatus },
    result.changed > 0 ? `Order status successfully updated to ${prismaStatus}` : `The order is already ${prismaStatus}`,
    200,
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
