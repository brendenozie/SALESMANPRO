/**
 * lib/restaurant/statusRequest.ts
 *
 * The general order APIs set a status directly. For a restaurant's own order the same request goes through
 * the restaurant lifecycle, so every screen, and the desktop app, follows one set of rules.
 */
import prisma from "@/server/db/prismadb";
import { hasAnyPermission } from "@/lib/rbac";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { ACTION_PERMISSIONS, actionForStatus, transitionRestaurantOrder } from "./orderLifecycle";
import { isRestaurantCompany, OrderRefusedError } from "./orderPolicies";

/** True when the request was handled here. Throws OrderRefusedError when the step is not allowed. */
export async function applyRestaurantStatus(input: {
  companyId: string; orderId: string; status?: string | null; reason?: string | null; context: HandlerContext;
}): Promise<boolean> {
  const { companyId, orderId, status, context } = input;
  if (!status) return false;
  const order = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
    select: { status: true, Company: { select: { category: true, variant: true } } },
  });
  if (!order || !isRestaurantCompany(order.Company)) return false;
  if (order.status === status) return true;
  const action = actionForStatus(status);
  if (!action) {
    throw new OrderRefusedError(
      ["PAID", "REFUNDED"].includes(status) ? "Payments and refunds are recorded where the money moves, not by changing the status." : "A restaurant order cannot be given that status.", 400
    );
  }
  if (context.authContext && !hasAnyPermission(context.authContext, ACTION_PERMISSIONS[action])) {
    throw new OrderRefusedError("You do not have permission to do that.", 403);
  }
  await transitionRestaurantOrder({
    companyId, orderId, action, reason: input.reason || (action === "CANCEL" ? "Cancelled by the restaurant" : undefined),
    actor: { id: context.user?.id, name: context.user?.name || "Staff", role: context.authContext?.roleName || context.user?.role },
  });
  return true;
}
