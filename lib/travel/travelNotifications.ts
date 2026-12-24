/**
 * lib/travel/travelNotifications.ts
 *
 * Tells customers, the store and its staff what happened to a travel booking.
 *
 * Messages to customers are written on the booking in the same write as the change (`queueTravelUpdate`)
 * and sent afterwards, so a crash or a gateway failure leaves a record that the cron worker retries. A
 * message is marked SENT only once a channel has accepted it.
 */
import { randomBytes } from "crypto";
import prisma from "../../server/db/prismadb";
import { resolveStoreBaseUrl } from "../blog/links";
import { deliverToCustomer } from "../services/bookingNotifier";
import { buildSignedTrackingToken } from "../services/trackingToken";
import { NotificationService } from "../notifications/notificationService";
import type { NotificationEventType, NotificationSeverity } from "../notifications/types";
import { ACCOUNT_ID, withAccounts } from "./accounts";
import { formatDay, moneyOf, referenceOf, refundToSettle, TRAVEL_BOOKING_TYPES } from "./bookingRules";

export type TravelUpdateEvent =
  | "REQUESTED"
  | "CONFIRMED"
  | "PAYMENT_RECEIVED"
  | "CHANGED"
  | "CANCELLED"
  | "HOLD_EXPIRED"
  | "REFUNDED"
  | "PAID_NEEDS_HELP"
  | "TRIP_UPDATED"
  | "STORE_MESSAGE"
  | "BALANCE_REMINDER"
  | "PRE_DEPARTURE"
  | "FEEDBACK";

export interface TravelUpdate {
  id: string;
  event: TravelUpdateEvent;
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
/** Said once per booking. The rest can happen again. */
const ONCE = new Set<TravelUpdateEvent>(["REQUESTED", "BALANCE_REMINDER", "PRE_DEPARTURE", "FEEDBACK"]);

export const updatesOf = (booking: { customerUpdates?: unknown }): TravelUpdate[] =>
  Array.isArray(booking.customerUpdates) ? (booking.customerUpdates as TravelUpdate[]) : [];

interface Told {
  id: string;
  bookingRef?: string | null;
  title?: string | null;
  contactName?: string | null;
  startDate?: Date | string | null;
  currency?: string | null;
  status: string;
  totalPrice?: number | null;
  amountPaid?: number | null;
  refundAmount?: number | null;
  customerUpdates?: unknown;
}

function describe(event: TravelUpdateEvent, b: Told, extra?: string | null): string {
  const trip = b.title || "your trip";
  const when = b.startDate ? ` on ${formatDay(b.startDate)}` : "";
  const amount = (n: number) => `${b.currency || "KES"} ${n.toLocaleString("en-US")}`;
  const { balanceDue, amountPaid } = moneyOf(b);
  const balance = balanceDue > 0 ? ` The balance is ${amount(balanceDue)}.` : amountPaid > 0 ? " It is paid in full." : "";
  const back = refundToSettle(b);
  const lines: Record<TravelUpdateEvent, string> = {
    REQUESTED: `we have received your booking request for ${trip}${when}. We will check it and confirm shortly.`,
    CONFIRMED: `your booking for ${trip}${when} is confirmed.${balance}`,
    PAYMENT_RECEIVED: `we have received your payment for ${trip}.${balance}`,
    CHANGED: `your booking for ${trip} has been changed. It is now${when || " waiting for a date"}.${balance}`,
    CANCELLED: `your booking for ${trip}${when} has been cancelled.${back > 0 ? ` You have paid ${amount(back)}. We will contact you about the refund.` : ""}`,
    HOLD_EXPIRED: `we did not receive a payment for ${trip}${when}, so the places were released. You are welcome to book again.`,
    REFUNDED: `a refund for ${trip} has been recorded.`,
    PAID_NEEDS_HELP: `we have received your payment for ${trip}, but the places are no longer available. We have been told and will contact you.`,
    TRIP_UPDATED: `there is news about ${trip}${when}.`,
    STORE_MESSAGE: `about your booking for ${trip}:`,
    BALANCE_REMINDER: `${trip}${when} is coming up and ${amount(balanceDue)} is still to be paid.`,
    PRE_DEPARTURE: `${trip} departs${when}.`,
    FEEDBACK: `thank you for travelling with us on ${trip}. We would love to hear how it went. Open the link to leave a review.`,
  };
  return `Hello ${String(b.contactName || "there").trim().split(/\s+/)[0]}, ${lines[event]}${extra ? `\n${extra}` : ""}`;
}

/** The fields to merge into a booking write so its customer is told. Pass the booking as it will be after the change. */
export function queueTravelUpdate(after: Told, event: TravelUpdateEvent, extra?: string | null): Record<string, any> {
  const previous = updatesOf(after);
  if (ONCE.has(event) && previous.some((u) => u.event === event)) return {};
  const update: TravelUpdate = {
    id: randomBytes(8).toString("hex"),
    event,
    message: describe(event, after, extra),
    status: "PENDING",
    attempts: 0,
    at: new Date().toISOString(),
  };
  return { customerUpdates: [...previous, update].slice(-40), customerUpdateDueAt: new Date() };
}

/** Opens one booking without signing in. Works until three months after the trip. */
export function travelToken(companyId: string, booking: { id: string; startDate?: Date | string | null; endDate?: Date | string | null }) {
  const end = booking.endDate || booking.startDate;
  const untilTrip = end ? Math.max(0, (new Date(end).getTime() - Date.now()) / 1000) : 0;
  // The id, not the reference: references of older bookings are short enough to repeat.
  return buildSignedTrackingToken(companyId, `TRAVEL.${booking.id}`, Math.ceil(untilTrip) + 90 * 86400);
}

type Company = { id: string; slug?: string | null; domain?: string | null; name?: string | null };
export const travelManageUrl = (company: Company, booking: Parameters<typeof travelToken>[1]) =>
  `${resolveStoreBaseUrl(company)}/travel/trackorder?token=${encodeURIComponent(travelToken(company.id, booking))}`;

/** Sends whatever is outstanding on one booking and records the true result. */
export async function sendTravelUpdates(bookingId: string): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  // Claim first, so the request that queued it and the cron sweep never both send it.
  const claimed = await prisma.booking.updateMany({
    where: { id: bookingId, customerUpdateDueAt: { lte: new Date() } },
    data: { customerUpdateDueAt: new Date(Date.now() + 2 * 60_000) },
  });
  if (claimed.count === 0) return result;
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      company: { select: { id: true, name: true, slug: true, domain: true } },
      client: ACCOUNT_ID,
      consumer: ACCOUNT_ID,
    },
  });
  if (!booking?.company) return result;
  const [{ account }] = await withAccounts([booking]);
  const email = booking.contactEmail || account?.email;
  const phone = booking.contactPhone || account?.phone;

  const done = new Map<string, TravelUpdate>();
  for (const update of updatesOf(booking)) {
    if ((update.status !== "PENDING" && update.status !== "FAILED") || update.attempts >= MAX_ATTEMPTS) continue;
    const message = {
      companyId: booking.companyId,
      name: booking.contactName || account?.name,
      subject: `${booking.title || "Your trip"}: ${referenceOf(booking)}`,
      text: `${update.message}\n\nRef: ${referenceOf(booking)} - ${booking.company.name}`,
      actionUrl: travelManageUrl(booking.company, booking),
      idempotencyKey: `travel-update-${booking.id}-${update.id}-${update.attempts}`,
    };
    // Email first: WhatsApp accepts a message to someone who has not written lately, but does not deliver it.
    let delivery = await deliverToCustomer({ ...message, email });
    if (delivery.status !== "SENT" && phone) {
      const byPhone = await deliverToCustomer({ ...message, phone });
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

  // The booking may have changed while messages were going out, so merge into the latest copy.
  for (let tries = 0; tries < 5; tries++) {
    const latest = await prisma.booking.findUnique({ where: { id: bookingId }, select: { customerUpdates: true, updatedAt: true } });
    if (!latest) return result;
    const merged = updatesOf(latest).map((u) => done.get(u.id) || u);
    const open = merged.filter((u) => u.status === "PENDING" || (u.status === "FAILED" && u.attempts < MAX_ATTEMPTS));
    const wait = open.some((u) => u.status === "PENDING")
      ? 0
      : RETRY_MINUTES[Math.min(RETRY_MINUTES.length, Math.max(1, ...open.map((u) => u.attempts))) - 1];
    const saved = await prisma.booking.updateMany({
      where: { id: bookingId, updatedAt: latest.updatedAt },
      data: { customerUpdates: merged as any, customerUpdateDueAt: open.length ? new Date(Date.now() + wait * 60_000) : null },
    });
    if (saved.count > 0) break;
  }
  return result;
}

/** Sends without holding up the request. What does not go out is retried by the cron worker. */
export function sendSoon(bookingId: string) {
  void sendTravelUpdates(bookingId).catch((err) => console.warn("[travelNotifications]", err?.message || err));
}

/** Cron: sends messages that never went out and retries the ones a gateway refused. */
export async function retryTravelUpdates(limit = 100) {
  const due = await prisma.booking.findMany({
    // Gym bookings keep their messages in the same field: lib/fitness/notifications.ts.
    where: { customerUpdateDueAt: { lte: new Date() }, bookingType: { in: [...TRAVEL_BOOKING_TYPES] } },
    select: { id: true },
    orderBy: { customerUpdateDueAt: "asc" },
    take: limit,
  });
  const report = { scanned: due.length, sent: 0, failed: 0 };
  for (const { id } of due) {
    const r = await sendTravelUpdates(id).catch(() => ({ sent: 0, failed: 1 }));
    report.sent += r.sent;
    report.failed += r.failed;
  }
  return report;
}

/** Tells the owner and admins, and the people named. `only` leaves the admins out. */
export async function notifyTravelTeam(input: {
  companyId: string;
  title: string;
  message: string;
  /** A booking or a departure, opened from the notification. */
  bookingId?: string;
  departureId?: string;
  key: string;
  eventType?: NotificationEventType;
  severity?: NotificationSeverity;
  userIds?: Array<string | null | undefined>;
  only?: boolean;
  excludeUserId?: string | null;
}) {
  const userIds = (input.userIds || []).filter((id): id is string => Boolean(id));
  if (input.only && userIds.length === 0) return;
  const id = input.bookingId || input.departureId || "";
  await NotificationService.publishEvent({
    companyId: input.companyId,
    eventType: input.eventType || "ORDER_UPDATED",
    severity: input.severity || "INFO",
    title: input.title,
    message: input.message.slice(0, 300),
    actionUrl: `/admin/travel-bookings?${input.bookingId ? "bookingId" : "departureId"}=${id}`,
    resourceType: "order",
    resourceId: id,
    recipientPolicy: {
      type: input.only ? "SPECIFIC_USERS" : "COMPANY_ADMINS",
      userIds,
      ...(input.excludeUserId ? { excludeUserIds: [input.excludeUserId] } : {}),
    },
    channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
    idempotencyKey: input.key,
  }).catch((err) => console.warn("[travelNotifications]", err?.message || err));
}
