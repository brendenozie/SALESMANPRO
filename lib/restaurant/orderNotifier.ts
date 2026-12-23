/**
 * lib/restaurant/orderNotifier.ts
 *
 * Tells a restaurant's customer what is happening to their order.
 *
 * An update is written on the order in the same transaction as the change (`queueOrderUpdate`) and sent
 * afterwards, so a crash or a gateway failure leaves a record that the cron worker retries. Each event is
 * queued once per order: pressing a button twice never messages the customer twice.
 */
import { randomBytes } from "crypto";
import prisma from "../../server/db/prismadb";
import { deliverToCustomer } from "../services/bookingNotifier";

export type OrderEvent =
  | "RECEIVED"
  | "PAID"
  | "ACCEPTED"
  | "PREPARING"
  | "READY"
  | "DISPATCHED"
  | "COMPLETED"
  | "DELIVERY_FAILED"
  | "REJECTED"
  | "CANCELLED";

export interface OrderUpdate {
  id: string;
  event: OrderEvent;
  message: string;
  status: "PENDING" | "SENT" | "FAILED" | "NO_CHANNEL";
  channel?: string;
  attempts: number;
  error?: string;
  at: string;
  sentAt?: string;
}

const MAX_ATTEMPTS = 5;
const RETRY_MINUTES = [2, 10, 30, 120];

function describe(event: OrderEvent, order: any, restaurant: string, extra?: string | null): string {
  const mode = String(order.serviceMode || "").toUpperCase();
  const note = extra ? ` ${extra}` : "";
  const lines: Record<OrderEvent, string> = {
    RECEIVED: "we have received your order. We will let you know as soon as it is accepted.",
    PAID: "we have received your payment, and your order is with the restaurant.",
    ACCEPTED: `your order has been accepted.${note}`,
    PREPARING: "the kitchen has started on your order.",
    READY:
      mode === "DELIVERY"
        ? "your food is ready and will leave with a rider shortly."
        : mode === "DINE_IN"
          ? "your food is ready and on its way to your table."
          : "your order is ready to collect.",
    DISPATCHED: `your order is on its way.${note}`,
    COMPLETED: mode === "DELIVERY" ? "your order has been delivered. Enjoy your meal!" : "your order is complete. Thank you!",
    DELIVERY_FAILED: `we could not deliver your order.${note} The restaurant will contact you.`,
    REJECTED: `we are sorry, the restaurant could not take your order.${note}`,
    CANCELLED: `your order has been cancelled.${note}`,
  };
  return `Hello ${String(order.name || "there").trim().split(/\s+/)[0]}, ${lines[event]}\n\nOrder ${order.trackingNumber || order.id.slice(-6).toUpperCase()} - ${restaurant}`;
}

const list = (raw: unknown): OrderUpdate[] => (Array.isArray(raw) ? (raw as OrderUpdate[]) : []);

/** Whether there is anyone to tell. Counter sales have no real contact details. */
export function hasCustomerContact(order: { phone?: string | null; email?: string | null }): boolean {
  const digits = String(order.phone || "").replace(/\D/g, "");
  return (digits.length >= 9 && !/^0+$/.test(digits)) || /^\S+@(?!pos\.local$)\S+\.\S+$/i.test(String(order.email || ""));
}

/** The fields to merge into an order write so its customer is told. Empty when they already were. */
export function queueOrderUpdate(order: any, event: OrderEvent, restaurant: string, extra?: string | null): Record<string, any> {
  const previous = list(order.customerUpdates);
  // A second rider or a second failed attempt is new information. Anything else is said once.
  const repeats = event === "DISPATCHED" || event === "DELIVERY_FAILED";
  if (!hasCustomerContact(order) || (repeats ? previous.at(-1)?.event === event : previous.some((u) => u.event === event))) return {};
  const update: OrderUpdate = {
    id: randomBytes(8).toString("hex"),
    event,
    message: describe(event, order, restaurant, extra),
    status: "PENDING",
    attempts: 0,
    at: new Date().toISOString(),
  };
  return { customerUpdates: [...previous, update].slice(-30), customerUpdateDueAt: new Date() };
}

export function orderTrackingUrl(company: { slug?: string | null } | null, trackingNumber?: string | null): string | null {
  if (!company?.slug || !trackingNumber) return null;
  const base = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  const site = base
    ? `${base.replace(/\/+$/, "")}/site/${company.slug}`
    : `https://${company.slug}.${process.env.PLATFORM_BASE_DOMAIN || "salesmanpro.store"}`;
  return `${site}/restaurent/trackorder?trackingNumber=${encodeURIComponent(trackingNumber)}`;
}

/** Sends whatever is outstanding on one order and records the true result. */
export async function sendOrderUpdates(orderId: string): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  // Claim first, so the request that queued it and the cron sweep never both send it.
  const claimed = await prisma.customerOrder.updateMany({
    where: { id: orderId, customerUpdateDueAt: { lte: new Date() } },
    data: { customerUpdateDueAt: new Date(Date.now() + 2 * 60_000) },
  });
  if (claimed.count === 0) return result;
  const order = await prisma.customerOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true, companyId: true, name: true, phone: true, email: true, trackingNumber: true, customerUpdates: true,
      Company: { select: { name: true, slug: true } },
    },
  });
  if (!order?.companyId) return result;

  const done = new Map<string, OrderUpdate>();
  for (const update of list(order.customerUpdates)) {
    if ((update.status !== "PENDING" && update.status !== "FAILED") || update.attempts >= MAX_ATTEMPTS) continue;
    const delivery = await deliverToCustomer({
      companyId: order.companyId,
      phone: order.phone,
      email: order.email,
      name: order.name,
      subject: `${order.Company?.name || "Your order"}: ${order.trackingNumber || ""}`.trim(),
      text: update.message,
      actionUrl: orderTrackingUrl(order.Company, order.trackingNumber),
      idempotencyKey: `order-update-${order.id}-${update.id}-${update.attempts}`,
    });
    if (delivery.status === "SENT") result.sent++;
    if (delivery.status === "FAILED") result.failed++;
    done.set(update.id, {
      ...update,
      status: delivery.status,
      channel: delivery.channel,
      error: delivery.error,
      attempts: update.attempts + 1,
      ...(delivery.status === "SENT" ? { sentAt: new Date().toISOString() } : {}),
    });
  }

  // The order may have moved on while messages were going out, so merge into the latest copy.
  for (let tries = 0; tries < 5; tries++) {
    const latest = await prisma.customerOrder.findUnique({ where: { id: orderId }, select: { customerUpdates: true, updatedAt: true } });
    if (!latest) return result;
    const merged = list(latest.customerUpdates).map((u) => done.get(u.id) || u);
    const open = merged.filter((u) => u.status === "PENDING" || (u.status === "FAILED" && u.attempts < MAX_ATTEMPTS));
    const wait = open.some((u) => u.status === "PENDING")
      ? 0
      : RETRY_MINUTES[Math.min(RETRY_MINUTES.length, Math.max(1, ...open.map((u) => u.attempts))) - 1];
    const saved = await prisma.customerOrder.updateMany({
      where: { id: orderId, updatedAt: latest.updatedAt },
      data: { customerUpdates: merged as any, customerUpdateDueAt: open.length ? new Date(Date.now() + wait * 60_000) : null },
    });
    if (saved.count > 0) break;
  }
  return result;
}

/** Cron: sends updates that never went out and retries the ones a gateway refused. */
export async function retryOrderUpdates(limit = 100) {
  const due = await prisma.customerOrder.findMany({
    where: { customerUpdateDueAt: { lte: new Date() } },
    select: { id: true },
    orderBy: { customerUpdateDueAt: "asc" },
    take: limit,
  });
  const report = { scanned: due.length, sent: 0, failed: 0 };
  for (const { id } of due) {
    const r = await sendOrderUpdates(id).catch(() => ({ sent: 0, failed: 1 }));
    report.sent += r.sent;
    report.failed += r.failed;
  }
  return report;
}
