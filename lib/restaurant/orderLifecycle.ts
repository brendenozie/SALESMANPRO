/**
 * lib/restaurant/orderLifecycle.ts
 *
 * The one place a restaurant order changes state: storefront, admin, kitchen display, POS, riders and
 * payment confirmation all come here.
 *
 *   PENDING -> CONFIRMED -> PREPARING -> READY -> DISPATCHED (delivery only) -> COMPLETED
 *                 \-> REJECTED / CANCELLED                \-> DELIVERY_FAILED -> DISPATCHED again
 *
 * No status of its own is stored. The stage is read from fields the rest of the platform already uses
 * (`status`, `storeConfirmationStatus`, `kitchenStatus`), so older screens and the desktop app keep working.
 * Every step is one transaction that also writes the audit entry and queues the customer's update.
 */
import { randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "../../server/db/prismadb";
import { cacheDel } from "../cache";
import { retryOnConflict } from "../retryOnConflict";
import { NotificationService } from "../notifications/notificationService";
import { deductRecipeInventoryForOrder, restoreRecipeInventoryForOrder } from "../pos/restaurantInventoryService";
import { OrderRefusedError, isRestaurantCompany } from "./orderPolicies";
import { queueOrderUpdate, sendOrderUpdates, type OrderEvent } from "./orderNotifier";

export type OrderStage =
  | "PENDING_PAYMENT"
  | "PENDING"
  | "CONFIRMED"
  | "PREPARING"
  | "READY"
  | "DISPATCHED"
  | "DELIVERY_FAILED"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED";

export type OrderAction = "ACCEPT" | "REJECT" | "START" | "READY" | "DISPATCH" | "COMPLETE" | "FAIL_DELIVERY" | "CANCEL";

export interface OrderActor {
  id?: string | null;
  name?: string | null;
  role?: string | null;
}

const up = (v: unknown) => String(v ?? "").toUpperCase();
const PAY_LATER = ["COD", "PICKUPATSHOP", "PICKUP", "PENDING", "CASH", "SPLIT", ""];

export const isPaid = (o: any) => up(o.paymentStatus) === "COMPLETED";
/** An online payment that has not arrived. The kitchen must not start on it. */
export const awaitsPayment = (o: any) =>
  !isPaid(o) && !/REFUNDED/.test(up(o.paymentStatus)) && !PAY_LATER.includes(up(o.paymentOption)) && up(o.status) !== "PAID";
export const isDeliveryOrder = (o: any) => up(o.serviceMode) === "DELIVERY" || (!o.serviceMode && Boolean(o.delivery));

export function getOrderStage(o: any): OrderStage {
  const status = up(o.status);
  const kitchen = up(o.kitchenStatus);
  if (status === "CANCELLED") return up(o.storeConfirmationStatus) === "DECLINED" ? "REJECTED" : "CANCELLED";
  if (status === "COMPLETED") return "COMPLETED";
  if (status === "FAILED") return "DELIVERY_FAILED";
  if (status === "SHIPPED" || status === "OUT_FOR_DELIVERY") return "DISPATCHED";
  if (awaitsPayment(o)) return "PENDING_PAYMENT";
  if (kitchen === "SERVED" && isPaid(o) && !isDeliveryOrder(o)) return "COMPLETED";
  if (kitchen === "READY" || kitchen === "SERVED" || status === "READY_FOR_PICKUP") return "READY";
  if (kitchen === "PREPARING") return "PREPARING";
  if (up(o.storeConfirmationStatus) === "ACCEPTED" || status === "PROCESSING") return "CONFIRMED";
  // Staff placed it, so there is nothing left to accept.
  if (up(o.channel) === "POS" && kitchen === "SENT") return "CONFIRMED";
  return "PENDING";
}

/** What may be done to an order at each stage. */
const ALLOWED: Record<OrderStage, OrderAction[]> = {
  PENDING_PAYMENT: ["CANCEL"],
  PENDING: ["ACCEPT", "REJECT", "START", "READY", "CANCEL"],
  CONFIRMED: ["START", "READY", "CANCEL"],
  PREPARING: ["READY", "CANCEL"],
  READY: ["DISPATCH", "COMPLETE", "START", "CANCEL"],
  DISPATCHED: ["COMPLETE", "FAIL_DELIVERY"],
  DELIVERY_FAILED: ["DISPATCH", "CANCEL"],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
};

export function allowedActions(o: any): OrderAction[] {
  const delivery = isDeliveryOrder(o);
  return ALLOWED[getOrderStage(o)].filter((a) => {
    if (a === "DISPATCH") return delivery;
    // A delivery is finished by handing it over, not from the kitchen.
    if (a === "COMPLETE") return !delivery || getOrderStage(o) === "DISPATCHED";
    return true;
  });
}

/** The permissions that open each action. Holding any one is enough. */
export const ACTION_PERMISSIONS: Record<OrderAction, string[]> = {
  ACCEPT: ["orders.process", "restaurant.manage"],
  REJECT: ["orders.cancel"],
  START: ["orders.process", "restaurant.manage"],
  READY: ["orders.process", "restaurant.manage"],
  DISPATCH: ["logistics.view", "logistics.manage", "orders.cancel"],
  COMPLETE: ["orders.process", "pos.create_sale", "restaurant.manage", "logistics.view"],
  FAIL_DELIVERY: ["logistics.view", "logistics.manage", "orders.cancel"],
  CANCEL: ["orders.cancel"],
};

const EVENTS: Record<OrderAction, OrderEvent> = {
  ACCEPT: "ACCEPTED",
  REJECT: "REJECTED",
  START: "PREPARING",
  READY: "READY",
  DISPATCH: "DISPATCHED",
  COMPLETE: "COMPLETED",
  FAIL_DELIVERY: "DELIVERY_FAILED",
  CANCEL: "CANCELLED",
};

function auditEntry(order: any, action: string, newState: string, actor: OrderActor, description: string) {
  return {
    id: `AUD-${Date.now()}-${randomBytes(3).toString("hex").toUpperCase()}`,
    timestamp: new Date().toISOString(),
    actor: { id: actor.id || "SYSTEM", name: actor.name || "System", role: actor.role || "SYSTEM" },
    action,
    previousState: getOrderStage(order),
    newState,
    description,
  };
}
export const withAudit = (order: any, entry: any) => [...(Array.isArray(order.orderAudits) ? order.orderAudits : []), entry];

/** Fields an action writes to the order. */
function changesFor(action: OrderAction, order: any, reason?: string | null): Record<string, any> {
  const now = new Date();
  switch (action) {
    case "ACCEPT":
      return {
        status: "PROCESSING",
        storeConfirmationStatus: "ACCEPTED",
        ...(["", "NOT_SENT"].includes(up(order.kitchenStatus)) ? { kitchenStatus: "SENT", kitchenSentAt: now } : {}),
      };
    case "START":
      return { status: "PROCESSING", storeConfirmationStatus: "ACCEPTED", kitchenStatus: "PREPARING", kitchenSentAt: order.kitchenSentAt || now };
    case "READY":
      return {
        status: isDeliveryOrder(order) || up(order.serviceMode) === "DINE_IN" ? "PROCESSING" : "READY_FOR_PICKUP",
        storeConfirmationStatus: "ACCEPTED",
        kitchenStatus: "READY",
        kitchenSentAt: order.kitchenSentAt || now,
        readyForPickupAt: order.readyForPickupAt || now,
      };
    case "DISPATCH":
      return { status: "OUT_FOR_DELIVERY", kitchenStatus: "SERVED", deliveryStatus: "Out For Delivery" };
    case "COMPLETE":
      return {
        status: "COMPLETED",
        kitchenStatus: "SERVED",
        deliveryStatus: isDeliveryOrder(order) ? "Delivered" : "Collected",
        ...(isDeliveryOrder(order) ? { deliveryDate: now } : {}),
      };
    case "FAIL_DELIVERY":
      return { status: "FAILED", deliveryStatus: "Delivery Failed" };
    case "REJECT":
      return { status: "CANCELLED", storeConfirmationStatus: "DECLINED", storeDeclineReason: reason || null, deliveryStatus: "Cancelled" };
    case "CANCEL":
      return { status: "CANCELLED", deliveryStatus: "Cancelled" };
  }
}

const ORDER_INCLUDE = { Company: { select: { name: true, slug: true, category: true, variant: true } } } as const;

/**
 * Moves an order on. Repeating the last action is harmless; anything the stage does not allow is refused.
 * The caller has already checked the person's permission and company.
 */
export async function transitionRestaurantOrder(input: {
  companyId: string;
  orderId: string;
  action: OrderAction;
  actor: OrderActor;
  reason?: string | null;
  /** Added to the customer's message, such as the rider's name and handover code. */
  customerNote?: string | null;
  prepMinutes?: number | null;
  /** More fields to write with the change. */
  extra?: Record<string, any>;
}): Promise<{ order: any; stage: OrderStage; changed: boolean }> {
  const { companyId, orderId, action, actor } = input;
  const reason = String(input.reason || "").trim().slice(0, 300) || null;
  if ((action === "REJECT" || action === "CANCEL" || action === "FAIL_DELIVERY") && !reason) {
    throw new OrderRefusedError("Please give a reason. The customer will see it.", 400);
  }

  const result = await retryOnConflict(() =>
    prisma.$transaction(async (tx) => {
      const order: any = await tx.customerOrder.findFirst({ where: { id: orderId, companyId }, include: ORDER_INCLUDE });
      if (!order) throw new OrderRefusedError("Order not found.", 404);
      const stage = getOrderStage(order);
      const target = getOrderStage({ ...order, ...changesFor(action, order, reason) });
      const isRepeat = stage === target && stage !== "PENDING_PAYMENT";
      if (isRepeat && !input.extra) return { order, stage, changed: false };
      if (!allowedActions(order).includes(action) && !isRepeat) {
        const why =
          stage === "PENDING_PAYMENT"
            ? "The customer has not paid yet."
            : `This order is ${stage.toLowerCase().replace(/_/g, " ")}, so that cannot be done.`;
        throw new OrderRefusedError(why);
      }

      const eta = action === "ACCEPT" && input.prepMinutes ? Math.min(600, Math.max(1, Math.round(input.prepMinutes))) : null;
      const note = action === "ACCEPT" ? (eta ? `It should be ready in about ${eta} minutes.` : null) : input.customerNote || (reason ? `Reason: ${reason}.` : null);
      const data: any = {
        ...changesFor(action, order, reason),
        ...(eta ? { estimatedPrepTime: `${eta} min`, estimatedArrival: new Date(Date.now() + eta * 60_000) } : {}),
        ...(input.extra || {}),
        orderAudits: withAudit(order, auditEntry(order, action, target, actor, reason ? `${action}: ${reason}` : action)),
        ...queueOrderUpdate(order, EVENTS[action], order.Company?.name || "", note),
      };
      const updated = await tx.customerOrder.update({ where: { id: order.id }, data });
      const items = kitchenItemStatus(action);
      if (items) await tx.orderItem.updateMany({ where: { orderId: order.id, kitchenStatus: { not: "VOID" } }, data: { kitchenStatus: items } });
      if (["CANCEL", "REJECT", "COMPLETE"].includes(action)) await releaseTable(tx, order);
      if (action === "CANCEL" || action === "REJECT") {
        await tx.payment.updateMany({ where: { orderId: order.id, status: "PENDING" }, data: { status: "CANCELLED" } });
      }
      return { order: updated, stage: target, changed: true };
    }, { maxWait: 10_000, timeout: 20_000 })
  );
  if (result.changed) await afterChange(companyId, result.order, action, actor);
  return { order: result.order, stage: result.stage, changed: result.changed };
}

function kitchenItemStatus(action: OrderAction): string | null {
  if (action === "ACCEPT") return "SENT";
  if (action === "START") return "PREPARING";
  if (action === "READY") return "READY";
  if (action === "COMPLETE" || action === "DISPATCH") return "SERVED";
  return null;
}

/** Frees the table once nothing else on it is still to be paid. */
export async function releaseTable(tx: Prisma.TransactionClient, order: any) {
  if (!order.tableId) return;
  const open = await tx.customerOrder.count({
    where: {
      companyId: order.companyId, tableId: order.tableId, id: { not: order.id },
      status: { notIn: ["COMPLETED", "CANCELLED", "FAILED", "REFUNDED"] },
      paymentStatus: { not: "COMPLETED" },
      ...(order.tableSessionId ? { tableSessionId: order.tableSessionId } : {}),
    },
  });
  if (open > 0) return;
  const table = await tx.restaurantTable.findFirst({ where: { id: order.tableId, companyId: order.companyId } });
  if (!table || (order.tableSessionId && table.currentSessionId && table.currentSessionId !== order.tableSessionId)) return;
  await tx.restaurantTable.update({ where: { id: table.id }, data: { status: "AVAILABLE", currentOrderId: null, currentSessionId: null } });
  if (order.tableSessionId) {
    await tx.tableSession.updateMany({ where: { id: order.tableSessionId, companyId: order.companyId }, data: { status: "CLOSED", closedAt: new Date() } });
  }
}

/** Stock, staff notices and the customer's message. None of these may undo a change that is already saved. */
async function afterChange(companyId: string, order: any, action: OrderAction, actor: OrderActor) {
  const warn = (what: string) => (e: any) => console.warn(`[restaurant order] ${what}:`, e?.message || e);
  if (["START", "READY", "COMPLETE"].includes(action)) {
    await deductRecipeInventoryForOrder(companyId, order.id, actor.name || undefined).catch(warn("ingredient deduction"));
  }
  if (action === "CANCEL" || action === "REJECT") {
    const { restoreOrderInventoryOnCancellation } = await import("../inventory/inventory-service");
    await restoreOrderInventoryOnCancellation(order.id, companyId, actor.id || "system").catch(warn("stock restore"));
    // Food already cooked has used its ingredients. Only an order the kitchen never started gives them back.
    if (["", "NOT_SENT", "SENT"].includes(up(order.kitchenStatus))) {
      await restoreRecipeInventoryForOrder(companyId, order.id, actor.name || undefined).catch(warn("ingredient restore"));
    }
  }
  await clearOrderCaches(companyId);
  void sendOrderUpdates(order.id).catch(warn("customer update"));

  const ref = order.trackingNumber || order.id.slice(-6).toUpperCase();
  const base = { companyId, resourceType: "order" as const, resourceId: order.id, actionUrl: `/admin/orders/${order.id}`, channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"] as any };
  if (action === "READY") {
    await NotificationService.publishEvent({
      ...base, eventType: "ORDER_UPDATED", severity: "INFO", title: `Order ${ref} is ready`,
      message: isDeliveryOrder(order) ? "Hand it to a rider." : order.tableNumber ? `Serve it at table ${order.tableNumber}.` : "The customer can collect it.",
      recipientPolicy: { type: "STORE_STAFF" }, idempotencyKey: `restaurant_${order.id}_ready`,
    }).catch(warn("staff notice"));
  }
  if (action === "COMPLETE" || action === "CANCEL" || action === "REJECT" || action === "FAIL_DELIVERY") {
    const needsRefund = (action === "CANCEL" || action === "REJECT") && isPaid(order);
    await NotificationService.publishEvent({
      ...base,
      eventType: action === "COMPLETE" ? "ORDER_FULFILLED" : action === "FAIL_DELIVERY" ? "ORDER_UPDATED" : "ORDER_CANCELLED",
      severity: action === "COMPLETE" ? "INFO" : "WARNING",
      title: action === "COMPLETE" ? `Order ${ref} completed` : action === "FAIL_DELIVERY" ? `Order ${ref} was not delivered` : `Order ${ref} cancelled`,
      message: `By ${actor.name || "System"}.${needsRefund ? " The customer has already paid. Please refund them." : ""}`,
      recipientPolicy: { type: "COMPANY_ADMINS" },
      idempotencyKey: `restaurant_${order.id}_${action.toLowerCase()}${action === "FAIL_DELIVERY" ? `_${Date.now()}` : ""}`,
    }).catch(warn("admin notice"));
  }
}

export async function clearOrderCaches(companyId: string) {
  await Promise.all(
    ["customer-orders:*", "customer-order:*", "seller_orders:*", "orders:*", "restaurent:*"].map((k) => cacheDel(`tenant:${companyId}:${k}`).catch(() => null))
  );
}

/**
 * Called inside the payment transaction. A paid online order goes to the kitchen, and a late payment never
 * pulls an order that has moved on back to "paid". Returns null for businesses that are not restaurants.
 */
export function restaurantPaymentChanges(order: any): Record<string, any> | null {
  if (!isRestaurantCompany(order.Company)) return null;
  const status = up(order.status);
  if (["COMPLETED", "OUT_FOR_DELIVERY", "SHIPPED", "PROCESSING", "READY_FOR_PICKUP", "CANCELLED"].includes(status)) {
    return { status: order.status, deliveryStatus: order.deliveryStatus };
  }
  // POS orders keep the kitchen state the register chose.
  const online = !order.posSessionId && !["POS"].includes(up(order.channel));
  if (!online || !["", "NOT_SENT"].includes(up(order.kitchenStatus)) || order.isHeld) return {};
  return {
    kitchenStatus: "SENT",
    kitchenSentAt: new Date(),
    orderAudits: withAudit(order, { ...auditEntry(order, "PAID", "PENDING", {}, "Payment confirmed. Sent to the kitchen.") }),
    ...queueOrderUpdate(order, "PAID", order.Company?.name || ""),
  };
}

/** After the payment transaction: show paid items on the kitchen display and message the customer. */
export async function afterRestaurantPayment(order: any) {
  if (!isRestaurantCompany(order.Company)) return;
  await prisma.orderItem.updateMany({ where: { orderId: order.id, kitchenStatus: "PENDING" }, data: { kitchenStatus: "SENT" } });
  await clearOrderCaches(order.companyId);
  void sendOrderUpdates(order.id).catch(() => null);
  if (up(order.status) === "CANCELLED") {
    await NotificationService.publishEvent({
      companyId: order.companyId, eventType: "PAYMENT_COMPLETED", severity: "WARNING",
      title: `Payment for cancelled order ${order.trackingNumber || ""}`.trim(),
      message: "A payment arrived after this order was cancelled. Please refund the customer.",
      resourceType: "order", resourceId: order.id, actionUrl: `/admin/orders/${order.id}`,
      recipientPolicy: { type: "COMPANY_ADMINS" }, channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
      idempotencyKey: `restaurant_${order.id}_paid_after_cancel`,
    }).catch(() => null);
  }
}

/** Generic order screens and the desktop app set a status. This is what each one means for a restaurant order. */
export function actionForStatus(status: string): OrderAction | null {
  switch (up(status)) {
    case "PROCESSING": case "CONFIRMED": return "ACCEPT";
    case "PREPARING": return "START";
    case "READY": case "READY_FOR_PICKUP": return "READY";
    case "SHIPPED": case "OUT_FOR_DELIVERY": return "DISPATCH";
    case "COMPLETED": case "DELIVERED": return "COMPLETE";
    case "CANCELLED": return "CANCEL";
    default: return null;
  }
}
