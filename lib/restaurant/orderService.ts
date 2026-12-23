/**
 * lib/restaurant/orderService.ts
 *
 * What staff do with restaurant orders: the live board, riders, handover and taking payment.
 * State changes go through orderLifecycle.ts, deliveries through delivery-lifecycle.ts, and money through
 * syncAuthoritativePayment.
 */
import { randomInt } from "crypto";
import { retryOnConflict } from "@/lib/retryOnConflict";
import prisma from "../../server/db/prismadb";
import { normalizePermissions, type AuthorizationContext } from "../rbac";
import { assertTenantAssignees } from "../logistics/tenantGuards";
import { transitionDeliveryStatus } from "../delivery-lifecycle";
import { NotificationService } from "../notifications/notificationService";
import { syncAuthoritativePayment } from "../payments/syncPayment";
import { preparePosMpesaPayment, settlePosMpesaPayment } from "../pos/posMpesaSettlement";
import {
  ACTION_PERMISSIONS, allowedActions, awaitsPayment, clearOrderCaches, getOrderStage, isDeliveryOrder, isPaid,
  releaseTable, transitionRestaurantOrder, withAudit, type OrderAction, type OrderActor,
} from "./orderLifecycle";
import { OrderRefusedError } from "./orderPolicies";

type Staff = Pick<AuthorizationContext, "userId" | "isSuperAdmin" | "isCompanyOwner" | "permissions" | "accessScope">;
const RIDER_ACTIONS: OrderAction[] = ["DISPATCH", "COMPLETE", "FAIL_DELIVERY"];

const holds = (staff: Staff, any: string[]) =>
  staff.isSuperAdmin || staff.isCompanyOwner || any.some((p) => (staff.permissions as string[]).includes(p));
/** Riders with "own records" access see and touch only what is assigned to them. */
const ownOnly = (staff: Staff) => staff.accessScope === "OWN_RECORDS" && !staff.isSuperAdmin && !staff.isCompanyOwner;

export const ASSIGN_PERMISSIONS = ["logistics.manage", "orders.cancel"];
export const PAYMENT_PERMISSIONS = ["pos.create_sale", "orders.cancel", "finance.transactions"];

function actionsFor(staff: Staff, order: any): string[] {
  const own = ownOnly(staff);
  const actions: string[] = allowedActions(order).filter((a) => holds(staff, ACTION_PERMISSIONS[a]) && (!own || RIDER_ACTIONS.includes(a)));
  const stage = getOrderStage(order);
  if (!own) {
    if (isDeliveryOrder(order) && ["PENDING", "CONFIRMED", "PREPARING", "READY", "DELIVERY_FAILED"].includes(stage) && holds(staff, ASSIGN_PERMISSIONS)) actions.push("ASSIGN_RIDER");
    if (!isPaid(order) && !awaitsPayment(order) && !["CANCELLED", "REJECTED"].includes(stage) && order.paymentStatus !== "REFUNDED" && holds(staff, PAYMENT_PERMISSIONS)) actions.push("TAKE_PAYMENT");
  }
  return actions;
}

const BOARD_SELECT = {
  id: true, trackingNumber: true, name: true, phone: true, status: true, paymentStatus: true, paymentOption: true, paymentMethod: true,
  serviceMode: true, delivery: true, kitchenStatus: true, storeConfirmationStatus: true, storeDeclineReason: true, tableNumber: true, tableId: true, posSessionId: true,
  channel: true, orderSource: true, totalFinalPrice: true, totalShipping: true, shippingAddress: true, deliveryInstructions: true, notes: true, deliveryTimeSlot: true,
  createdAt: true, kitchenSentAt: true, readyForPickupAt: true, estimatedArrival: true, orderAudits: true, customerUpdates: true, mergedIntoId: true,
  items: { select: { id: true, quantity: true, price: true, totalPrice: true, selectedOptions: true, serviceNotes: true, kitchenStatus: true, marketplaceListing: { select: { name: true } } } },
  Delivery: { select: { id: true, riderId: true, riderName: true, status: true, trackingNumber: true, rider: { select: { name: true, phone: true } } } },
} as const;

function toCard(staff: Staff, o: any) {
  return {
    id: o.id,
    reference: o.trackingNumber || o.id.slice(-6).toUpperCase(),
    stage: getOrderStage(o),
    actions: actionsFor(staff, o),
    customerName: o.name, customerPhone: o.phone,
    serviceMode: isDeliveryOrder(o) ? "DELIVERY" : o.serviceMode || "DINE_IN",
    tableNumber: o.tableNumber, channel: o.channel,
    paid: isPaid(o), paymentStatus: o.paymentStatus, paymentOption: o.paymentOption,
    total: Number(o.totalFinalPrice || 0),
    address: (o.shippingAddress as any)?.display_name || (o.shippingAddress as any)?.address || null,
    deliveryInstructions: o.deliveryInstructions, notes: o.notes, pickupTime: o.deliveryTimeSlot,
    reason: o.storeDeclineReason,
    createdAt: o.createdAt, sentToKitchenAt: o.kitchenSentAt, readyAt: o.readyForPickupAt, expectedAt: o.estimatedArrival,
    rider: o.Delivery ? { id: o.Delivery.riderId, name: o.Delivery.rider?.name || o.Delivery.riderName, phone: o.Delivery.rider?.phone, status: o.Delivery.status } : null,
    items: o.items.map((i: any) => ({
      id: i.id, name: i.marketplaceListing?.name || "Item", quantity: i.quantity, total: i.totalPrice ?? i.price * i.quantity,
      options: Array.isArray(i.selectedOptions) ? i.selectedOptions.map((s: any) => s?.name).filter(Boolean) : [], notes: i.serviceNotes, kitchenStatus: i.kitchenStatus,
    })),
    history: ownOnly(staff) ? [] : (Array.isArray(o.orderAudits) ? o.orderAudits : []).map((a: any) => ({ at: a.timestamp, by: a.actor?.name, from: a.previousState, to: a.newState, what: a.description })),
    messages: ownOnly(staff) ? [] : (Array.isArray(o.customerUpdates) ? o.customerUpdates : []).map((u: any) => ({ at: u.sentAt || u.at, event: u.event, status: u.status, channel: u.channel })),
  };
}

const CLOSED = ["COMPLETED", "CANCELLED", "REFUNDED"] as any[];

/** The board: everything still open, or what was finished in the last day. */
export async function listRestaurantOrders(companyId: string, staff: Staff, view: "open" | "closed" = "open") {
  const dayAgo = new Date(Date.now() - 24 * 60 * 60_000);
  const rows = await prisma.customerOrder.findMany({
    where: {
      companyId,
      ...(ownOnly(staff) ? { Delivery: { is: { riderId: staff.userId } } } : {}),
      ...(view === "open"
        ? { status: { notIn: CLOSED }, createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60_000) } }
        : { updatedAt: { gte: dayAgo } }),
    },
    orderBy: { createdAt: view === "open" ? "asc" : "desc" },
    take: 200,
    select: BOARD_SELECT,
  });
  const done = ["COMPLETED", "CANCELLED", "REJECTED"];
  return rows.map((o) => toCard(staff, o)).filter((c) => done.includes(c.stage) === (view === "closed"));
}

export async function getRestaurantOrder(companyId: string, orderId: string, staff: Staff) {
  const order = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId, ...(ownOnly(staff) ? { Delivery: { is: { riderId: staff.userId } } } : {}) },
    select: BOARD_SELECT,
  });
  if (!order) throw new OrderRefusedError("Order not found.", 404);
  return { order, card: toCard(staff, order) };
}

/** People who can carry an order: this company's riders and drivers. */
export async function listRestaurantRiders(companyId: string) {
  const [drivers, staff] = await Promise.all([
    prisma.transportDriver.findMany({ where: { companyId, status: "ACTIVE" as any }, select: { user: { select: { id: true, name: true, phone: true, isActive: true } } }, take: 100 }).catch(() => []),
    prisma.staffProfile.findMany({
      where: { companyId, employmentStatus: "ACTIVE" },
      select: { jobTitle: true, role: { select: { permissions: true, isActive: true } }, user: { select: { id: true, name: true, phone: true, isActive: true, role: true } } },
      take: 500,
    }),
  ]);
  // A rider is someone hired as one, or whose role covers deliveries but not running the restaurant.
  const carriers = staff.filter((s: any) => {
    const can = new Set<string>(s.role?.isActive === false ? [] : normalizePermissions(s.role?.permissions));
    return /rider|driver|courier/i.test(s.jobTitle || "") || ["RIDER", "STORE_DRIVER"].includes(String(s.user?.role)) || (can.has("logistics.view") && !can.has("orders.cancel"));
  });
  const riders = new Map<string, { id: string; name: string; phone: string | null }>();
  for (const { user } of [...drivers, ...carriers] as any[]) {
    if (user && user.isActive !== false) riders.set(user.id, { id: user.id, name: user.name || "Rider", phone: user.phone || null });
  }
  return [...riders.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Gives the order to a rider, or moves it to another one. The customer's tracking number never changes. */
export async function assignRider(companyId: string, orderId: string, riderId: string, actor: OrderActor) {
  const guard = await assertTenantAssignees(companyId, { riderId });
  if (!guard.ok) throw new OrderRefusedError(guard.message, guard.status);
  const order: any = await prisma.customerOrder.findFirst({
    where: { id: orderId, companyId },
    include: { Delivery: true, Company: { select: { name: true, address: true } }, items: { select: { quantity: true, marketplaceListing: { select: { name: true } } } } },
  });
  if (!order) throw new OrderRefusedError("Order not found.", 404);
  if (!isDeliveryOrder(order)) throw new OrderRefusedError("This order is not for delivery.");
  const stage = getOrderStage(order);
  if (!["PENDING", "CONFIRMED", "PREPARING", "READY", "DELIVERY_FAILED"].includes(stage)) {
    throw new OrderRefusedError(stage === "PENDING_PAYMENT" ? "The customer has not paid yet." : `This order is ${stage.toLowerCase()}, so a rider cannot be assigned.`);
  }
  if (order.Delivery?.riderId === riderId && stage !== "DELIVERY_FAILED") return { deliveryId: order.Delivery.id };

  const address = (order.shippingAddress as any) || {};
  const ref = order.trackingNumber || order.id.slice(-6).toUpperCase();
  const delivery = await retryOnConflict(() => prisma.$transaction(async (tx) => {
    const active = order.Delivery && !["COMPLETED", "DELIVERED", "CANCELLED", "RETURNED"].includes(order.Delivery.status) ? order.Delivery : null;
    const row = active
      ? await tx.delivery.update({ where: { id: active.id }, data: { riderId, riderName: guard.riderName, status: "DRIVER_ASSIGNED" } })
      : await tx.delivery.create({
          data: {
            companyId, trackingNumber: `DLV-${ref}-${randomInt(1000, 9999)}`, status: "DRIVER_ASSIGNED", riderId, riderName: guard.riderName,
            customerName: order.name, customerContact: order.phone, customerEmail: order.email,
            pickupAddress: order.Company?.address || order.Company?.name || "Restaurant",
            deliveryAddress: address.display_name || address.address || "See the customer",
            deliveryInstructions: order.deliveryInstructions || order.notes || null,
            packageDescription: order.items.map((i: any) => `${i.quantity}x ${i.marketplaceListing?.name || "Item"}`).join(", ").slice(0, 300),
            packageType: "food", deliveryFee: Number(order.totalShipping || 0), packageValue: Number(order.totalFinalPrice || 0), totalAmount: Number(order.totalShipping || 0),
            latlngDelivery: address.lat && address.lng ? `${address.lat},${address.lng}` : null,
          },
        });
    if (!active) {
      await tx.deliveryProof.create({
        data: { deliveryId: row.id, type: "OTP", otpCode: String(randomInt(1000, 10000)), recipientName: order.name || "Customer", recipientPhone: order.phone || null, notes: "PENDING_HANDOVER_VERIFICATION" },
      });
    }
    await tx.deliveryTracking.create({
      data: { deliveryId: row.id, riderId, lat: 0, lng: 0, status: "DRIVER_ASSIGNED", locationName: row.pickupAddress || "Restaurant", note: `Assigned to ${guard.riderName || "a rider"} by ${actor.name || "staff"}` },
    });
    await tx.customerOrder.update({
      where: { id: order.id },
      data: {
        deliveryId: row.id, delivery: true, deliveryStatus: "Assigned", deliveryPersonName: guard.riderName,
        orderAudits: withAudit(order, { id: `AUD-${Date.now()}`, timestamp: new Date().toISOString(), actor: { id: actor.id, name: actor.name, role: actor.role }, action: "ASSIGN_RIDER", previousState: stage, newState: stage, description: `Rider: ${guard.riderName || riderId}` }),
      },
    });
    return row;
  }, { maxWait: 10_000, timeout: 20_000 }));
  await clearOrderCaches(companyId);
  await NotificationService.publishEvent({
    companyId, eventType: "RIDER_ASSIGNED", severity: "INFO", title: `Delivery assigned: ${ref}`,
    message: `Take order ${ref} to ${delivery.deliveryAddress}.`, resourceType: "order", resourceId: order.id, actionUrl: `/admin/orders`,
    recipientPolicy: { type: "SPECIFIC_USERS", userIds: [riderId] }, channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
    idempotencyKey: `restaurant_${order.id}_rider_${riderId}_${delivery.id}`,
  });
  return { deliveryId: delivery.id };
}

/** Cash, or the restaurant's own card machine: money the restaurant or its rider has taken for an order. The business already holds it, so it is never paid out again. */
async function recordCounterMoney(order: any, method: "CASH" | "CARD", actor: OrderActor) {
  const total = Number(order.totalFinalPrice || 0);
  await syncAuthoritativePayment({
    orderId: order.id, transactionId: `${method}-${order.trackingNumber || order.id}`, amount: total, provider: method, channel: order.channel || "WEBSITE",
    status: "COMPLETED", companyId: order.companyId, paidAt: new Date(),
    metadata: { ownership: "MERCHANT_MANAGED", recordedByUserId: actor.id || null, recordedByName: actor.name || null },
  });
}

/**
 * Takes payment for an order that already exists, such as a table's bill or cash at the counter. The amount is
 * always the order's own total.
 */
export async function takePayment(input: { companyId: string; orderId: string; method: string; posMpesa?: unknown; actor: OrderActor; user: any }) {
  const { companyId, orderId, actor } = input;
  const order: any = await prisma.customerOrder.findFirst({ where: { id: orderId, companyId } });
  if (!order) throw new OrderRefusedError("Order not found.", 404);
  if (isPaid(order)) return { alreadyPaid: true, total: Number(order.totalFinalPrice || 0) };
  if (awaitsPayment(order)) throw new OrderRefusedError("The customer is paying online. Wait for that payment, or cancel the order.");
  if (["CANCELLED", "REJECTED"].includes(getOrderStage(order))) throw new OrderRefusedError("This order was cancelled.");
  const total = Number(order.totalFinalPrice || 0);
  const method = input.method.toLowerCase();
  if (method === "mpesa") {
    const prepared = await preparePosMpesaPayment({ input: input.posMpesa, user: input.user, companyId, saleTotal: total, cashierName: actor.name });
    await settlePosMpesaPayment(order, prepared);
  } else if (method === "cash" || method === "card") {
    // Card here means the restaurant's own card machine, so that money is already theirs too.
    await recordCounterMoney({ ...order, companyId }, method === "card" ? "CARD" : "CASH", actor);
  } else {
    throw new OrderRefusedError("Choose cash, card or M-Pesa.", 400);
  }
  // The "pay later" placeholder is settled now, so it must not show as still pending.
  await prisma.payment.updateMany({ where: { orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
  await retryOnConflict(() => prisma.$transaction((tx) => releaseTable(tx, order)));
  await clearOrderCaches(companyId);
  return { alreadyPaid: false, total };
}

/** One entry point for the board's buttons. Checks the person's permission for the action itself. */
export async function performOrderAction(input: {
  companyId: string; orderId: string; action: OrderAction; staff: Staff; actor: OrderActor; user: any;
  reason?: string | null; prepMinutes?: number | null; cashReceived?: boolean; handoverCode?: string | null; recipientName?: string | null;
}) {
  const { companyId, orderId, action, staff, actor } = input;
  if (!holds(staff, ACTION_PERMISSIONS[action])) throw new OrderRefusedError("You do not have permission to do that.", 403);
  const { order } = await getRestaurantOrder(companyId, orderId, staff);
  if (ownOnly(staff) && !RIDER_ACTIONS.includes(action)) throw new OrderRefusedError("You do not have permission to do that.", 403);
  if (["COMPLETE", "FAIL_DELIVERY", "DISPATCH"].includes(action) && !allowedActions(order).includes(action)) {
    // Answers "already done" and "not yet" the same way as every other action.
    await transitionRestaurantOrder({ companyId, orderId, action, actor, reason: input.reason || "-" });
    return getRestaurantOrder(companyId, orderId, staff).then((r) => r.card);
  }

  const delivery: any = (order as any).Delivery;
  if (action === "COMPLETE" && delivery) {
    const code = String(input.handoverCode || "").trim();
    const proof = await prisma.deliveryProof.findFirst({ where: { deliveryId: delivery.id, otpCode: { not: null } }, select: { otpCode: true }, orderBy: { createdAt: "asc" } });
    const manager = !ownOnly(staff) && Boolean(input.recipientName?.trim());
    if (proof?.otpCode && code !== proof.otpCode && !manager) {
      throw new OrderRefusedError(code ? "That handover code is not right." : "Enter the customer's 4-digit handover code.", 400);
    }
  }
  if (action === "COMPLETE" && !isPaid(order)) {
    if (!input.cashReceived) throw new OrderRefusedError(`Confirm that KES ${Number(order.totalFinalPrice || 0).toLocaleString()} was collected.`, 400);
    await takePayment({ companyId, orderId, method: "cash", actor, user: input.user });
  }

  if (delivery && (action === "DISPATCH" || action === "COMPLETE" || action === "FAIL_DELIVERY")) {
    if (action === "FAIL_DELIVERY" && !input.reason?.trim()) throw new OrderRefusedError("Please give a reason. The customer will see it.", 400);
    // The delivery record moves the order with it (delivery-lifecycle.ts).
    await transitionDeliveryStatus({
      deliveryId: delivery.id,
      nextStatus: action === "DISPATCH" ? "OUT_FOR_DELIVERY" : action === "COMPLETE" ? "DELIVERED" : "FAILED_DELIVERY",
      actorId: actor.id || undefined, actorName: actor.name || undefined, actorRole: actor.role || undefined,
      failureReason: input.reason || undefined, note: input.reason || undefined,
      otpCode: action === "COMPLETE" ? input.handoverCode || undefined : undefined,
      recipientName: input.recipientName || undefined,
      forceOverride: true, // allowedActions() above has already decided this step is valid
    });
  } else {
    if (action === "DISPATCH") throw new OrderRefusedError("Assign a rider first.");
    await transitionRestaurantOrder({ companyId, orderId, action, actor, reason: input.reason, prepMinutes: input.prepMinutes });
  }
  return (await getRestaurantOrder(companyId, orderId, staff)).card;
}
