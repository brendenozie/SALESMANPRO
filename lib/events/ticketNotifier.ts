/**
 * lib/events/ticketNotifier.ts
 *
 * Tells ticket buyers, the store and the event's staff what happened.
 *
 * Messages to buyers are written on the purchase in the same transaction as the change
 * (`queueTicketUpdate`) and sent afterwards, so a crash or a gateway failure leaves a record that the
 * cron worker retries. A checkout with several ticket types makes several purchases; only the first
 * one (`leadPurchase`) carries the messages, so the buyer hears once.
 */
import { randomBytes } from "crypto";
import prisma from "../../server/db/prismadb";
import { eventTime } from "./format";
import { deliverToCustomer } from "../services/bookingNotifier";
import { buildSignedTrackingToken } from "../services/trackingToken";
import { NotificationService } from "../notifications/notificationService";
import type { NotificationEventType, NotificationSeverity } from "../notifications/types";

export type TicketUpdateEvent =
  | "RESERVED"
  | "ISSUED"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED"
  | "REFUND_REQUESTED"
  | "REFUND_DECLINED"
  | "PAID_NEEDS_HELP"
  | "EVENT_CHANGED"
  | "EVENT_CANCELLED"
  | "REMINDER";

interface TicketUpdate {
  id: string;
  event: TicketUpdateEvent;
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
const REMINDER_HOURS = 24;

/** These can happen more than once to the same order. Everything else is said once. */
const REPEATS = new Set<TicketUpdateEvent>(["EVENT_CHANGED", "REFUND_REQUESTED", "REFUND_DECLINED"]);

const list = (raw: unknown): TicketUpdate[] => (Array.isArray(raw) ? (raw as TicketUpdate[]) : []);

function describe(event: TicketUpdateEvent, buyerName: string, about: { title: string; startDateTime: Date | string; location?: string | null }, extra?: string | null) {
  const when = eventTime(about.startDateTime);
  const where = about.location ? ` at ${about.location}` : "";
  const lines: Record<TicketUpdateEvent, string> = {
    RESERVED: `your tickets for ${about.title} are reserved until we receive your payment.`,
    ISSUED: `your tickets for ${about.title} on ${when}${where} are ready. Open the link to see them and show the QR codes at the entrance.`,
    EXPIRED: `we did not receive a payment for your ${about.title} tickets, so they were released. You are welcome to order again.`,
    CANCELLED: `your order for ${about.title} has been cancelled and its tickets are no longer valid.`,
    REFUNDED: `your order for ${about.title} has been refunded and its tickets are no longer valid.`,
    REFUND_REQUESTED: `we have received your refund request for ${about.title}. We will let you know what the organiser decides.`,
    REFUND_DECLINED: `your refund request for ${about.title} was not approved. Your tickets remain valid.`,
    PAID_NEEDS_HELP: `we have received your payment for ${about.title}, but could not issue the tickets. The organiser has been told and will contact you.`,
    EVENT_CHANGED: `there is a change to ${about.title}. It is now on ${when}${where}. Your tickets remain valid.`,
    EVENT_CANCELLED: `${about.title} on ${when} has been cancelled. The organiser will contact you about your payment.`,
    REMINDER: `${about.title} is coming up on ${when}${where}. Have your ticket QR codes ready at the entrance.`,
  };
  return `Hello ${String(buyerName || "there").trim().split(/\s+/)[0]}, ${lines[event]}${extra ? `\n${extra}` : ""}`;
}

/** The fields to merge into a purchase write so its buyer is told. Empty when they already were. */
export function queueTicketUpdate(
  purchase: { buyerName: string; customerUpdates?: unknown },
  event: TicketUpdateEvent,
  about: { title: string; startDateTime: Date | string; location?: string | null },
  extra?: string | null,
): Record<string, any> {
  const previous = list(purchase.customerUpdates);
  if (!REPEATS.has(event) && previous.some((u) => u.event === event)) return {};
  const update: TicketUpdate = {
    id: randomBytes(8).toString("hex"),
    event,
    message: describe(event, purchase.buyerName, about, extra),
    status: "PENDING",
    attempts: 0,
    at: new Date().toISOString(),
  };
  return { customerUpdates: [...previous, update].slice(-30), customerUpdateDueAt: new Date() };
}

/** The purchase that carries an order's messages. */
export const leadPurchase = <T extends { id: string }>(purchases: T[]): T =>
  purchases.reduce((first, p) => (p.id < first.id ? p : first));

function siteUrl(slug: string) {
  const base = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  return base
    ? `${base.replace(/\/+$/, "")}/site/${slug}`
    : `https://${slug}.${process.env.PLATFORM_BASE_DOMAIN || "salesmanpro.store"}`;
}

/** Opens one order without signing in. Works until a month after the event. */
export function ticketToken(companyId: string, checkoutReference: string, eventStart: Date | string) {
  const untilEvent = Math.max(0, (new Date(eventStart).getTime() - Date.now()) / 1000);
  return buildSignedTrackingToken(companyId, checkoutReference, Math.ceil(untilEvent) + 30 * 86400);
}

export function ticketUrl(company: { id: string; slug?: string | null } | null, checkoutReference: string | null | undefined, eventStart: Date | string) {
  if (!company?.slug || !checkoutReference) return null;
  return `${siteUrl(company.slug)}/events/trackorder?token=${encodeURIComponent(ticketToken(company.id, checkoutReference, eventStart))}`;
}

/** Sends whatever is outstanding on one purchase and records the true result. */
export async function sendTicketUpdates(purchaseId: string): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  // Claim first, so the request that queued it and the cron sweep never both send it.
  const claimed = await prisma.eventTicketPurchase.updateMany({
    where: { id: purchaseId, customerUpdateDueAt: { lte: new Date() } },
    data: { customerUpdateDueAt: new Date(Date.now() + 2 * 60_000) },
  });
  if (claimed.count === 0) return result;
  const purchase = await prisma.eventTicketPurchase.findUnique({
    where: { id: purchaseId },
    include: { event: { select: { title: true, startDateTime: true, company: { select: { id: true, name: true, slug: true } } } } },
  });
  const company = purchase?.event?.company;
  if (!purchase || !company) return result;

  const done = new Map<string, TicketUpdate>();
  for (const update of list(purchase.customerUpdates)) {
    if ((update.status !== "PENDING" && update.status !== "FAILED") || update.attempts >= MAX_ATTEMPTS) continue;
    const message = {
      companyId: company.id,
      name: purchase.buyerName,
      subject: `${purchase.event.title}: ${purchase.checkoutReference || "your tickets"}`,
      text: `${update.message}\n\nRef: ${purchase.checkoutReference || purchase.id.slice(-8).toUpperCase()} - ${company.name}`,
      actionUrl: ticketUrl(company, purchase.checkoutReference, purchase.event.startDateTime),
      idempotencyKey: `ticket-update-${purchase.id}-${update.id}-${update.attempts}`,
    };
    // Email first: WhatsApp accepts a message to someone who has not written lately, but does not deliver it.
    let delivery = await deliverToCustomer({ ...message, email: purchase.buyerEmail });
    if (delivery.status !== "SENT" && purchase.buyerPhone) {
      const byPhone = await deliverToCustomer({ ...message, phone: purchase.buyerPhone });
      if (byPhone.status !== "NO_CHANNEL") delivery = byPhone;
    }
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

  // The purchase may have changed while messages were going out, so merge into the latest copy.
  for (let tries = 0; tries < 5; tries++) {
    const latest = await prisma.eventTicketPurchase.findUnique({ where: { id: purchaseId }, select: { customerUpdates: true, updatedAt: true } });
    if (!latest) return result;
    const merged = list(latest.customerUpdates).map((u) => done.get(u.id) || u);
    const open = merged.filter((u) => u.status === "PENDING" || (u.status === "FAILED" && u.attempts < MAX_ATTEMPTS));
    const wait = open.some((u) => u.status === "PENDING")
      ? 0
      : RETRY_MINUTES[Math.min(RETRY_MINUTES.length, Math.max(1, ...open.map((u) => u.attempts))) - 1];
    const saved = await prisma.eventTicketPurchase.updateMany({
      where: { id: purchaseId, updatedAt: latest.updatedAt },
      data: { customerUpdates: merged as any, customerUpdateDueAt: open.length ? new Date(Date.now() + wait * 60_000) : null },
    });
    if (saved.count > 0) break;
  }
  return result;
}

/** Sends without holding up the request. What does not go out is retried by the cron worker. */
export function sendSoon(purchaseId: string) {
  void sendTicketUpdates(purchaseId).catch((err) => console.warn("[ticketNotifier]", err?.message || err));
}

/** Cron: sends messages that never went out and retries the ones a gateway refused. */
export async function retryTicketUpdates(limit = 100) {
  const due = await prisma.eventTicketPurchase.findMany({
    where: { customerUpdateDueAt: { lte: new Date() } },
    select: { id: true },
    orderBy: { customerUpdateDueAt: "asc" },
    take: limit,
  });
  const report = { scanned: due.length, sent: 0, failed: 0 };
  for (const { id } of due) {
    const r = await sendTicketUpdates(id).catch(() => ({ sent: 0, failed: 1 }));
    report.sent += r.sent;
    report.failed += r.failed;
  }
  return report;
}

/** Queues one message to every buyer with a paid order for an event. */
export async function queueForPaidBuyers(eventId: string, event: TicketUpdateEvent, extra?: string | null): Promise<number> {
  const about = await prisma.event.findUnique({ where: { id: eventId }, select: { title: true, startDateTime: true, location: true } });
  if (!about) return 0;
  const purchases = await prisma.eventTicketPurchase.findMany({
    where: { eventId, paymentStatus: "PAID" },
    select: { id: true, checkoutReference: true, buyerName: true, customerUpdates: true },
  });
  const orders = new Map<string, typeof purchases>();
  for (const p of purchases) {
    const key = p.checkoutReference || p.id;
    orders.set(key, [...(orders.get(key) || []), p]);
  }
  let queued = 0;
  for (const order of orders.values()) {
    const lead = leadPurchase(order);
    const data = queueTicketUpdate(lead, event, about, extra);
    if (Object.keys(data).length === 0) continue;
    await prisma.eventTicketPurchase.update({ where: { id: lead.id }, data });
    queued++;
  }
  return queued;
}

/** Cron: reminds buyers a day before the event. */
export async function queueEventReminders(now = new Date()) {
  const events = await prisma.event.findMany({
    where: { eventStatus: "SCHEDULED", startDateTime: { gt: now, lte: new Date(now.getTime() + REMINDER_HOURS * 3600_000) }, tickets: { some: {} } },
    select: { id: true },
    take: 200,
  });
  let queued = 0;
  for (const { id } of events) queued += await queueForPaidBuyers(id, "REMINDER");
  return { events: events.length, queued };
}

type AdminPage = "manage-events" | "manage-tickets" | "manage-event-orders" | "manage-check-in" | "manage-attendees";

async function publish(input: {
  companyId: string;
  eventType: NotificationEventType;
  title: string;
  message: string;
  page: AdminPage;
  query?: string;
  resourceId: string;
  key: string;
  severity?: NotificationSeverity;
  /** Sales are shown in the app only. A phone alert for every ticket would drown the ones that matter. */
  quiet?: boolean;
  userIds?: string[];
  excludeUserId?: string;
}) {
  await NotificationService.publishEvent({
    companyId: input.companyId,
    eventType: input.eventType,
    severity: input.severity || "INFO",
    title: input.title,
    message: input.message,
    actionUrl: `/admin/${input.page}${input.query ? `?${input.query}` : ""}`,
    resourceType: "event",
    resourceId: input.resourceId,
    recipientPolicy: {
      ...(input.userIds ? { type: "SPECIFIC_USERS", userIds: input.userIds } : { type: "COMPANY_ADMINS" }),
      ...(input.excludeUserId ? { excludeUserIds: [input.excludeUserId] } : {}),
    },
    channels: input.quiet ? ["IN_APP"] : ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
    idempotencyKey: input.key,
  }).catch((err) => console.warn("[ticketNotifier]", err?.message || err));
}

export const notifyEventAdmins = (input: Omit<Parameters<typeof publish>[0], "userIds">) => publish(input);

/** People with open work at the event. */
export async function notifyEventStaff(
  eventId: string,
  input: Omit<Parameters<typeof publish>[0], "userIds" | "resourceId" | "page" | "query">,
) {
  const tasks = await prisma.task.findMany({
    where: { eventId, companyId: input.companyId, kind: "ASSIGNMENT", status: { in: ["PENDING", "IN_PROGRESS"] }, assignedToId: { not: null } },
    select: { assignedToId: true },
  });
  const userIds = [...new Set(tasks.map((t) => t.assignedToId!))];
  if (userIds.length === 0) return 0;
  await publish({ ...input, page: "manage-check-in", query: `eventId=${eventId}`, resourceId: eventId, userIds });
  return userIds.length;
}

/** Tells the store when an event is nearly full, and again when it is. */
export async function notifyIfNearlyFull(eventId: string, companyId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { title: true, maxCapacity: true, tickets: { select: { quantityTotal: true, quantitySold: true } } },
  });
  if (!event) return;
  const tiers = event.tickets.reduce((sum, t) => sum + t.quantityTotal, 0);
  const total = event.maxCapacity ? Math.min(event.maxCapacity, tiers) : tiers;
  const sold = event.tickets.reduce((sum, t) => sum + t.quantitySold, 0);
  if (total <= 0 || sold / total < 0.9) return;
  const full = sold >= total;
  await publish({
    companyId,
    eventType: "EVENT_CAPACITY_WARNING",
    title: full ? `Sold out: ${event.title}` : `Nearly full: ${event.title}`,
    message: `${sold} of ${total} tickets are taken.`,
    page: "manage-tickets",
    resourceId: eventId,
    key: `event-capacity-${eventId}-${full ? "full" : "90"}-${total}`,
  });
}
