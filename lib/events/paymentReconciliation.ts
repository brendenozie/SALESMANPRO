/**
 * lib/events/paymentReconciliation.ts
 *
 * The only place a ticket order becomes paid, cancelled or refunded. One checkout can hold several
 * purchases (one per ticket type); they share a `checkoutReference` and always change together.
 */
import prisma from "@/server/db/prismadb";
import type { Prisma } from "@prisma/client";
import { isUnset } from "@/lib/isUnset";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getOrCreateStoreSettlementBalance, runBalanceTransaction } from "@/lib/payments/ledgerService";
import { creditTicketSale, deductTicketRefund, reportUncredited } from "@/lib/events/ticketSettlement";
import {
  leadPurchase,
  notifyEventAdmins,
  notifyIfNearlyFull,
  queueTicketUpdate,
  sendSoon,
  type TicketUpdateEvent,
} from "@/lib/events/ticketNotifier";

export interface ReconcileEventPaymentParams {
  references: Array<string | null | undefined>;
  transactionId?: string | null;
  paymentMethod?: string | null;
  status: "PAID" | "FAILED" | "CANCELLED";
  paidAmount?: number | null;
  /** Set when the confirmation came from a store's own gateway account: it may only settle that store's orders. */
  companyId?: string | null;
}

export interface ReconcileEventPaymentResult {
  matched: boolean;
  updatedCount: number;
  status?: string;
  underpaid?: boolean;
  /** The money arrived but the tickets could not be issued. The store has been told. */
  needsAttention?: boolean;
  purchaseIds?: string[];
}

const WITH_EVENT = {
  event: { select: { id: true, title: true, startDateTime: true, location: true, companyId: true, eventStatus: true } },
  ticket: { select: { name: true } },
} as const;
type Purchase = Prisma.EventTicketPurchaseGetPayload<{ include: typeof WITH_EVENT }>;

/** Released because no payment had arrived, so a payment that arrives after all may take the seats again. */
const RESTORABLE = new Set(["EXPIRED", "PAYMENT_FAILED"]);
const isRestorable = (p: Purchase) =>
  (p.paymentStatus === "CANCELLED" || p.paymentStatus === "FAILED") && RESTORABLE.has(p.statusReason || "");

const ownerOf = (p: Purchase) => p.companyId || p.event.companyId || "";
const orderLabel = (p: Purchase) => p.checkoutReference || p.id.slice(-8).toUpperCase();

/** Every purchase of the checkouts these references name. */
async function findOrder(
  references: Array<string | null | undefined>,
  companyId?: string | null,
  { signedByStore = false }: { signedByStore?: boolean } = {},
): Promise<Purchase[]> {
  const refs = [...new Set(references.map((r) => (typeof r === "string" ? r.trim() : "")).filter(Boolean))];
  if (refs.length === 0) return [];
  const ids = refs.filter((r) => isValidObjectId(r));
  // The platform's money is confirmed by the platform's account only. A store could otherwise sign its own credit.
  const owner: Prisma.EventTicketPurchaseWhereInput = companyId
    ? { event: { companyId }, ...(signedByStore ? { AND: { OR: [{ collectedBy: "STORE" }, isUnset("collectedBy")] } } : {}) }
    : {};
  const named = await prisma.eventTicketPurchase.findMany({
    where: {
      ...owner,
      OR: [{ checkoutReference: { in: refs } }, { transactionId: { in: refs } }, ...(ids.length ? [{ id: { in: ids } }] : [])],
    },
    include: WITH_EVENT,
  });
  const checkouts = [...new Set(named.map((p) => p.checkoutReference).filter((r): r is string => Boolean(r)))];
  if (checkouts.length === 0) return named;
  const together = await prisma.eventTicketPurchase.findMany({
    where: { ...owner, checkoutReference: { in: checkouts } },
    include: WITH_EVENT,
  });
  return [...new Map([...named, ...together].map((p) => [p.id, p])).values()];
}

async function releaseSeats(tx: Prisma.TransactionClient, p: { id: string; ticketId: string; quantity: number }) {
  const released = await tx.eventTicket.updateMany({
    where: { id: p.ticketId, quantitySold: { gte: p.quantity } },
    data: { quantitySold: { decrement: p.quantity } },
  });
  if (released.count === 0) await tx.eventTicket.updateMany({ where: { id: p.ticketId }, data: { quantitySold: 0 } });
  await tx.eventTicketAttendee.updateMany({ where: { purchaseId: p.id }, data: { checkInStatus: "CANCELLED" } });
}

/** Takes seats back for an order whose own were released. False when they have been sold. */
async function retakeSeats(tx: Prisma.TransactionClient, p: { id: string; ticketId: string; quantity: number }) {
  const ticket = await tx.eventTicket.findUnique({ where: { id: p.ticketId }, select: { quantityTotal: true } });
  if (!ticket) return false;
  const taken = await tx.eventTicket.updateMany({
    where: { id: p.ticketId, quantityTotal: ticket.quantityTotal, quantitySold: { lte: ticket.quantityTotal - p.quantity } },
    data: { quantitySold: { increment: p.quantity } },
  });
  if (taken.count === 0) return false;
  await tx.eventTicketAttendee.updateMany({ where: { purchaseId: p.id }, data: { checkInStatus: "PENDING" } });
  return true;
}

class SeatsGone extends Error {}

/** Cancels or refunds purchases once each, gives back their seats and voids their tickets. */
async function closePurchases(
  purchases: Purchase[],
  change: {
    to: "CANCELLED" | "FAILED" | "REFUNDED";
    from: Array<"PENDING" | "PAID" | "CANCELLED" | "FAILED">;
    reason: string;
    transactionId?: string | null;
    by?: string | null;
    tell?: TicketUpdateEvent;
    extra?: string | null;
  },
): Promise<{ closed: number; seats: number }> {
  if (purchases.length === 0) return { closed: 0, seats: 0 };
  const lead = leadPurchase(purchases);
  const result = await runBalanceTransaction(async (tx) => {
    let closed = 0;
    let seats = 0;
    for (const p of purchases) {
      const held = p.paymentStatus === "PENDING" || p.paymentStatus === "PAID";
      const claim = await tx.eventTicketPurchase.updateMany({
        // Matching the exact status we read keeps seats from being given back twice.
        where: { id: p.id, paymentStatus: { in: change.from.filter((s) => s === p.paymentStatus) } },
        data: {
          paymentStatus: change.to,
          statusReason: change.reason,
          needsAttention: null,
          ...(change.transactionId ? { transactionId: change.transactionId } : {}),
          ...(change.to === "REFUNDED" ? { refundedAt: new Date(), refundedBy: change.by || null } : {}),
          ...(change.tell && p.id === lead.id ? queueTicketUpdate(p, change.tell, p.event, change.extra) : {}),
        },
      });
      if (claim.count === 0) continue;
      closed++;
      if (held) {
        await releaseSeats(tx, p);
        seats += p.quantity;
      }
    }
    return { closed, seats };
  });
  if (change.tell && result.closed > 0) sendSoon(lead.id);
  return result;
}

/** Money came in that a person has to sort out. Recorded on the order, and the store is told at once. */
async function flagOrder(purchases: Purchase[], problem: string, options: { transactionId?: string | null; tellBuyer?: boolean; received?: number } = {}) {
  const lead = leadPurchase(purchases);
  for (const p of purchases) {
    await prisma.eventTicketPurchase.update({
      where: { id: p.id },
      data: {
        needsAttention: problem,
        ...(options.received ? { gatewayPaidAmount: options.received } : {}),
        ...(options.transactionId ? { transactionId: options.transactionId } : {}),
        ...(options.tellBuyer && p.id === lead.id ? queueTicketUpdate(p, "PAID_NEEDS_HELP", p.event) : {}),
      },
    });
  }
  if (options.tellBuyer) sendSoon(lead.id);
  await notifyEventAdmins({
    companyId: ownerOf(lead),
    eventType: "EVENT_PAYMENT_ATTENTION",
    severity: "WARNING",
    title: `Ticket payment needs a decision: ${lead.event.title}`,
    message: `${lead.buyerName}, order ${orderLabel(lead)}. ${problem}`,
    page: "manage-event-orders",
    query: `orderId=${lead.id}`,
    resourceId: lead.id,
    key: `event-attention-${lead.id}-${options.transactionId || problem.slice(0, 40)}`,
  });
}

/** Tells the buyer and the store about an order that has just been paid. */
async function announcePaid(purchases: Purchase[]) {
  const lead = leadPurchase(purchases);
  sendSoon(lead.id);
  const total = purchases.reduce((sum, p) => sum + p.totalAmount, 0);
  const tickets = purchases.map((p) => `${p.quantity} x ${p.ticket.name}`).join(", ");
  const companyId = ownerOf(lead);
  await notifyEventAdmins({
    companyId,
    eventType: "EVENT_TICKETS_SOLD",
    title: total > 0 ? `Tickets sold: ${lead.event.title}` : `New registration: ${lead.event.title}`,
    message: `${lead.buyerName}: ${tickets}${total > 0 ? ` (${lead.currency} ${total.toLocaleString()})` : ""}. Order ${orderLabel(lead)}.`,
    page: "manage-event-orders",
    query: `orderId=${lead.id}`,
    resourceId: lead.id,
    key: `event-sale-${lead.id}`,
    quiet: true,
  });
  await notifyIfNearlyFull(lead.eventId, companyId).catch(() => undefined);
}

/** What the platform holds for the store from this order, ready to be credited. Null when it holds nothing. */
async function platformMoney(order: Purchase[], received?: number | null) {
  const lead = leadPurchase(order);
  const gross = Math.min(received || 0, order.reduce((sum, p) => sum + p.totalAmount, 0));
  if (gross <= 0 || !lead.checkoutReference || order.some((p) => p.collectedBy !== "PLATFORM")) return null;
  const sale = { companyId: ownerOf(lead), reference: lead.checkoutReference, currency: lead.currency, gross, eventTitle: lead.event.title };
  // Opened outside the transaction, because a first balance counts the store's earlier sales.
  const balance = await getOrCreateStoreSettlementBalance(sale.companyId);
  if (balance.currency === sale.currency) return sale;
  await reportUncredited(sale);
  return null;
}

async function markPaid(
  order: Purchase[],
  params: { transactionId?: string | null; paymentMethod?: string | null; received?: number | null },
) {
  const lead = leadPurchase(order);
  // Staff may issue tickets for money that arrived earlier but could not be matched.
  const received = params.received ?? Math.max(0, ...order.map((p) => p.gatewayPaidAmount || 0));
  const sale = await platformMoney(order, received);
  return runBalanceTransaction(async (tx) => {
    if (sale) await creditTicketSale(tx, sale);
    let count = 0;
    for (const p of order) {
      if (p.paymentStatus !== "PENDING" && !(await retakeSeats(tx, p))) throw new SeatsGone();
      const claim = await tx.eventTicketPurchase.updateMany({
        where: { id: p.id, paymentStatus: p.paymentStatus },
        data: {
          paymentStatus: "PAID",
          paidAt: new Date(),
          ...(received > 0 ? { gatewayPaidAmount: received } : {}),
          statusReason: null,
          needsAttention: null,
          ...(params.transactionId ? { transactionId: params.transactionId } : {}),
          ...(params.paymentMethod ? { paymentMethod: params.paymentMethod } : {}),
          ...(p.id === lead.id ? queueTicketUpdate(p, "ISSUED", p.event) : {}),
        },
      });
      // Someone else settled it first. Undo everything, including any seats taken above.
      if (claim.count === 0) throw new AlreadySettled();
      count++;
    }
    return count;
  });
}

class AlreadySettled extends Error {}

/**
 * Settles a ticket order on a gateway's confirmation. Safe to repeat: an order that is already paid,
 * refunded or cancelled by staff is never changed.
 */
export async function reconcileEventTicketPayment(params: ReconcileEventPaymentParams): Promise<ReconcileEventPaymentResult> {
  const purchases = await findOrder(params.references, params.companyId, { signedByStore: true });
  if (purchases.length === 0) return { matched: false, updatedCount: 0 };
  const purchaseIds = purchases.map((p) => p.id);

  if (params.status !== "PAID") {
    const pending = purchases.filter((p) => p.paymentStatus === "PENDING");
    const { closed } = await closePurchases(pending, {
      to: params.status,
      from: ["PENDING"],
      reason: "PAYMENT_FAILED",
      transactionId: params.transactionId,
    });
    return { matched: true, updatedCount: closed, status: closed > 0 ? params.status : purchases[0].paymentStatus, purchaseIds };
  }

  const unpaid = purchases.filter((p) => p.paymentStatus !== "PAID" && p.paymentStatus !== "REFUNDED");
  if (unpaid.length === 0 && purchases[0].paymentStatus === "PAID" && !purchases[0].gatewayPaidAmount) {
    // Staff marked it paid before the gateway answered. The money is the store's all the same.
    const received = params.paidAmount ?? purchases.reduce((sum, p) => sum + p.totalAmount, 0);
    const sale = await platformMoney(purchases, received);
    await runBalanceTransaction(async (tx) => {
      if (sale) await creditTicketSale(tx, sale);
      await tx.eventTicketPurchase.updateMany({ where: { id: { in: purchaseIds } }, data: { gatewayPaidAmount: received } });
    });
  }
  if (unpaid.length === 0) return { matched: true, updatedCount: 0, status: purchases[0].paymentStatus, purchaseIds };

  const lead = leadPurchase(unpaid);
  const due = unpaid.reduce((sum, p) => sum + p.totalAmount, 0);
  const received = params.paidAmount ?? due;
  if (typeof params.paidAmount === "number" && due > 0 && params.paidAmount < due - 1) {
    await flagOrder(unpaid, `Received ${lead.currency} ${params.paidAmount.toLocaleString()} of ${due.toLocaleString()}. No tickets were issued.`, {
      received,
      transactionId: params.transactionId,
    });
    return { matched: true, updatedCount: 0, underpaid: true, needsAttention: true, status: lead.paymentStatus, purchaseIds };
  }

  const stopped = unpaid.some((p) => p.paymentStatus !== "PENDING" && !isRestorable(p));
  if (stopped) {
    // The same confirmation may be sent again; the store only needs to hear once.
    if (unpaid.every((p) => p.needsAttention)) return { matched: true, updatedCount: 0, needsAttention: true, status: lead.paymentStatus, purchaseIds };
    await flagOrder(unpaid, "The payment arrived after the order was cancelled. Refund the customer or create a new order.", {
      received,
      transactionId: params.transactionId,
      tellBuyer: true,
    });
    return { matched: true, updatedCount: 0, needsAttention: true, status: lead.paymentStatus, purchaseIds };
  }

  try {
    const updatedCount = await markPaid(unpaid, { ...params, received });
    if (lead.event.eventStatus === "CANCELLED") {
      await flagOrder(unpaid, "The payment arrived after the event was cancelled. Refund the customer.", { tellBuyer: true });
      return { matched: true, updatedCount, needsAttention: true, status: "PAID", purchaseIds };
    }
    await announcePaid(unpaid);
    return { matched: true, updatedCount, status: "PAID", purchaseIds };
  } catch (err) {
    if (err instanceof AlreadySettled) return { matched: true, updatedCount: 0, status: "PAID", purchaseIds };
    if (!(err instanceof SeatsGone)) throw err;
    await flagOrder(unpaid, "The payment arrived late and the tickets had been sold to someone else. Refund the customer or add tickets.", {
      received,
      transactionId: params.transactionId,
      tellBuyer: true,
    });
    return { matched: true, updatedCount: 0, needsAttention: true, status: lead.paymentStatus, purchaseIds };
  }
}

/** Marks an order paid that needs no gateway: free admission, or money taken at the counter. */
export async function settleWithoutGateway(checkoutReference: string, paymentMethod?: string) {
  const order = (await findOrder([checkoutReference])).filter((p) => p.paymentStatus === "PENDING");
  if (order.length === 0) return 0;
  const count = await markPaid(order, { paymentMethod });
  await announcePaid(order);
  return count;
}

/** The gateway refused to start the payment, so the seats go straight back on sale. */
export async function abandonCheckout(checkoutReference: string) {
  const order = await findOrder([checkoutReference]);
  return closePurchases(order, { to: "FAILED", from: ["PENDING"], reason: "NOT_STARTED" });
}

/** A refund reported by a gateway. A part refund leaves the tickets valid and is brought to the store's attention. */
export async function reconcileEventTicketRefund(params: {
  references: Array<string | null | undefined>;
  amount: number;
  /** The gateway's id for this refund, so a repeated notice counts once. */
  refundId?: string | null;
  companyId?: string | null;
}): Promise<{ matched: boolean; refunded: number }> {
  const order = await findOrder(params.references, params.companyId, { signedByStore: true });
  if (order.length === 0) return { matched: false, refunded: 0 };
  // The balance follows the gateway, also when staff had already marked the order refunded.
  const lead = leadPurchase(order);
  let refundedSoFar = params.amount;
  if (lead.checkoutReference && order.every((p) => p.collectedBy === "PLATFORM")) {
    const money = {
      companyId: ownerOf(lead), reference: lead.checkoutReference, currency: lead.currency,
      amount: params.amount, refundId: params.refundId || `${params.amount}`,
    };
    refundedSoFar = await runBalanceTransaction((tx) => deductTicketRefund(tx, money));
  }
  const open = order.filter((p) => p.paymentStatus !== "REFUNDED" && (p.paymentStatus === "PAID" || p.needsAttention));
  if (open.length === 0) return { matched: true, refunded: 0 };
  const paid = open.reduce((sum, p) => sum + p.totalAmount, 0);
  if (refundedSoFar < paid - 1) {
    await flagOrder(open, `The gateway refunded ${open[0].currency} ${refundedSoFar.toLocaleString()} of ${paid.toLocaleString()}. The tickets are still valid.`);
    return { matched: true, refunded: 0 };
  }
  const { closed } = await closePurchases(open, {
    to: "REFUNDED", from: ["PAID", "CANCELLED", "FAILED", "PENDING"], reason: "GATEWAY_REFUND", by: "Payment gateway", tell: "REFUNDED",
  });
  return { matched: true, refunded: closed };
}

/**
 * A staff decision on one order. Confirming, cancelling or refunding covers the whole checkout, since
 * the customer paid for it at once.
 */
export async function decideEventOrder(input: {
  purchaseId: string;
  companyId: string;
  to: "PAID" | "CANCELLED" | "REFUNDED";
  by: string;
}): Promise<{ ok: true; changed: number; order: Purchase[] } | { ok: false; status: number; message: string }> {
  const order = await findOrder([input.purchaseId], input.companyId);
  if (order.length === 0) return { ok: false, status: 404, message: "Order not found in your store" };
  const reread = async (changed: number) => ({ ok: true as const, changed, order: await findOrder([input.purchaseId], input.companyId) });

  if (input.to === "PAID") {
    if (order.every((p) => p.paymentStatus === "PAID")) return reread(0);
    // Money that arrived too late may still buy the tickets, once staff have made room.
    const mayIssue = (p: Purchase) => p.paymentStatus === "PENDING" || (p.needsAttention && p.paymentStatus !== "REFUNDED" && p.paymentStatus !== "PAID");
    if (!order.every(mayIssue)) {
      return { ok: false, status: 409, message: "A cancelled or refunded order cannot be reopened. Create a new one." };
    }
    if (order[0].event.eventStatus === "CANCELLED") return { ok: false, status: 409, message: "This event has been cancelled." };
    try {
      const changed = await markPaid(order, {});
      await announcePaid(order);
      return reread(changed);
    } catch (err) {
      if (err instanceof AlreadySettled) return { ok: false, status: 409, message: "The order has just changed. Refresh and try again." };
      if (err instanceof SeatsGone) return { ok: false, status: 409, message: "There are not enough tickets left. Add tickets first, or refund the customer." };
      throw err;
    }
  }

  if (input.to === "CANCELLED") {
    if (order.some((p) => p.paymentStatus === "PAID")) {
      return { ok: false, status: 409, message: "This order is paid. Refund it instead of cancelling it." };
    }
    const { closed } = await closePurchases(order, { to: "CANCELLED", from: ["PENDING"], reason: "STAFF", by: input.by, tell: "CANCELLED" });
    return reread(closed);
  }

  const refundable = order.filter((p) => p.paymentStatus === "PAID" || (p.needsAttention && p.paymentStatus !== "REFUNDED"));
  if (refundable.length === 0) {
    return order.every((p) => p.paymentStatus === "REFUNDED")
      ? reread(0)
      : { ok: false, status: 409, message: "Only a paid order can be refunded." };
  }
  const { closed } = await closePurchases(refundable, {
    to: "REFUNDED", from: ["PAID", "PENDING", "CANCELLED", "FAILED"], reason: "STAFF", by: input.by, tell: "REFUNDED",
  });
  return reread(closed);
}

/**
 * Releases unpaid online orders (30 minutes by default) so abandoned checkouts do not hold seats.
 * Orders to be paid at the door or in the shop are left for staff.
 */
export async function releaseExpiredPendingEventPurchases(params?: {
  maxAgeMinutes?: number;
  companyId?: string;
}): Promise<{ expiredCount: number; releasedTickets: number }> {
  const cutoff = new Date(Date.now() - Math.max(5, params?.maxAgeMinutes ?? 30) * 60_000);
  const expired = await prisma.eventTicketPurchase.findMany({
    where: {
      paymentStatus: "PENDING",
      createdAt: { lt: cutoff },
      paymentMethod: { notIn: ["cod", "pickupatshop"] },
      ...(params?.companyId ? { event: { companyId: params.companyId } } : {}),
    },
    include: WITH_EVENT,
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  const orders = new Map<string, Purchase[]>();
  for (const p of expired) {
    const key = p.checkoutReference || p.id;
    orders.set(key, [...(orders.get(key) || []), p]);
  }
  let expiredCount = 0;
  let releasedTickets = 0;
  for (const order of orders.values()) {
    try {
      const { closed, seats } = await closePurchases(order, { to: "CANCELLED", from: ["PENDING"], reason: "EXPIRED", tell: "EXPIRED" });
      expiredCount += closed;
      releasedTickets += seats;
    } catch (err: any) {
      console.warn(`[EventPaymentReconciliation] Failed to expire order ${orderLabel(order[0])}:`, err?.message || err);
    }
  }
  return { expiredCount, releasedTickets };
}
