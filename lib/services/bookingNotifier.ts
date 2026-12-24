/**
 * lib/services/bookingNotifier.ts
 *
 * Tells the customer and the assigned staff member what happened to a booking.
 *
 * Customer updates are written on the booking in the same transaction as the change (`queueUpdate`),
 * then sent. A crash or a gateway failure therefore leaves a record that the cron worker retries, and
 * an update is only marked SENT once a channel has accepted it.
 */
import { randomBytes } from "crypto";
import prisma from "../../server/db/prismadb";
import { NotificationService } from "../notifications/notificationService";
import { buildSignedTrackingToken } from "./trackingToken";
import { SERVICE_BASE_SELECT, serviceBaseForCompany } from "./storefrontBase";

export type BookingEvent =
  | "RECEIVED"
  | "CONFIRMED"
  | "RESCHEDULED"
  | "RESCHEDULE_RECEIVED"
  | "CANCELLED"
  | "REJECTED"
  | "COMPLETED"
  | "PAYMENT_RECEIVED"
  | "PAID_NEEDS_NEW_TIME"
  | "MESSAGE";

export interface CustomerUpdate {
  id: string;
  event: BookingEvent;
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

function describe(event: BookingEvent, b: any, businessName: string, extra?: string): string {
  const day = new Date(b.bookingDate).toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
  const what = b.marketplaceListing?.name || "your appointment";
  const when = `${day} at ${b.startTime}`;
  const lines: Record<BookingEvent, string> = {
    RECEIVED: `we have received your request for ${what} on ${when}. We will let you know as soon as it is approved.`,
    CONFIRMED: `your booking for ${what} on ${when} is confirmed.`,
    RESCHEDULED: `your booking for ${what} has moved to ${when}.`,
    RESCHEDULE_RECEIVED: `we have received your request to move ${what} to ${when}. We will confirm the new time shortly.`,
    CANCELLED: `your booking for ${what} on ${when} has been cancelled.`,
    REJECTED: `we are unable to take your booking for ${what} on ${when}.`,
    COMPLETED: `thank you for visiting us. ${what} is complete. We would love to hear how it went: open your booking to leave a review.`,
    PAYMENT_RECEIVED: `we have received your payment for ${what}.`,
    PAID_NEEDS_NEW_TIME: `we have received your payment for ${what}, but ${when} was taken before it arrived. We will contact you to agree a new time or refund you.`,
    MESSAGE: `you have a new message about ${what}:`,
  };
  return `Hello ${b.customerName}, ${lines[event]}${extra ? `\n${extra}` : ""}\n\nRef: ${b.bookingReference} - ${businessName}`;
}

/** The fields to merge into a booking write so its customer is told about the change. */
export function queueUpdate(booking: any, event: BookingEvent, businessName: string, extra?: string) {
  const previous: CustomerUpdate[] = Array.isArray(booking.customerUpdates) ? booking.customerUpdates : [];
  const update: CustomerUpdate = {
    id: randomBytes(8).toString("hex"),
    event,
    message: describe(event, booking, businessName, extra),
    status: "PENDING",
    attempts: 0,
    at: new Date().toISOString(),
  };
  return { customerUpdates: [...previous, update].slice(-30) as any, customerUpdateDueAt: new Date() };
}

export function bookingTrackingUrl(company: { id: string; slug?: string | null } & NonNullable<Parameters<typeof serviceBaseForCompany>[0]>, reference?: string | null): string | null {
  if (!company.slug || !reference) return null;
  const base = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  const site = base
    ? `${base.replace(/\/+$/, "")}/site/${company.slug}`
    : `https://${company.slug}.${process.env.PLATFORM_BASE_DOMAIN || "salesmanpro.store"}`;
  return `${site}${serviceBaseForCompany(company)}/trackorder?token=${encodeURIComponent(buildSignedTrackingToken(company.id, reference))}`;
}

interface Delivery {
  status: "SENT" | "FAILED" | "NO_CHANNEL";
  channel?: string;
  error?: string;
}

/** Tries WhatsApp, then email, then SMS. SENT only when a channel accepted the message. */
export async function deliverToCustomer(input: {
  companyId: string;
  phone?: string | null;
  email?: string | null;
  name?: string | null;
  subject: string;
  text: string;
  actionUrl?: string | null;
  idempotencyKey?: string;
}): Promise<Delivery> {
  const errors: string[] = [];
  let tried = false;
  const attempt = async (channel: string, send: () => Promise<boolean>): Promise<boolean> => {
    try {
      const sent = await send();
      if (sent) return true;
      // false means the channel is not set up for this customer, which is not a failure.
      return false;
    } catch (error: any) {
      tried = true;
      errors.push(`${channel}: ${String(error?.message || error).slice(0, 160)}`);
      return false;
    }
  };
  const body = input.actionUrl ? `${input.text}\n${input.actionUrl}` : input.text;
  const { normalizePhoneNumber } = await import("../whatsapp/normalizePhone");
  const phone = normalizePhoneNumber(input.phone);

  if (phone && phone.replace(/\D/g, "").length >= 9 && !/^0+$/.test(phone.replace(/\D/g, ""))) {
    const refused = await prisma.whatsAppContact
      .findFirst({
        where: { companyId: input.companyId, phoneNumber: { endsWith: phone.slice(-9) }, OR: [{ blocked: true }, { optedOutAt: { not: null } }] } as any,
        select: { id: true },
      })
      .catch(() => null);
    if (!refused) {
      const viaWhatsApp = await attempt("WHATSAPP", async () => {
        const { sendTenantWhatsAppNotification } = await import("../whatsapp/outbound");
        const res = await sendTenantWhatsAppNotification({ companyId: input.companyId, to: phone, text: body });
        if (res.sent) return true;
        if (res.reason === "dispatch_failed") throw new Error("WhatsApp did not accept the message");
        if (!process.env.WHATSAPP_API_URL) return false;
        const { sendWhatsApp } = await import("../whatsapp");
        await sendWhatsApp(phone, body);
        return true;
      });
      if (viaWhatsApp) return { status: "SENT", channel: "WHATSAPP" };
    }
  }

  if (input.email && /^\S+@\S+\.\S+$/.test(input.email) && !/@pos\.local$/i.test(input.email)) {
    const viaEmail = await attempt("EMAIL", async () => {
      const { EmailService } = await import("../email/emailService");
      const res = await EmailService.sendEmail({
        tenantType: "STORE",
        companyId: input.companyId,
        template: "DIRECT_MESSAGE",
        recipient: input.email!,
        data: { recipientName: input.name, subject: input.subject, message: input.text, actionUrl: input.actionUrl },
        idempotencyKey: input.idempotencyKey,
      } as any);
      if (!res?.success) throw new Error(res?.error || "Email was not accepted");
      return true;
    });
    if (viaEmail) return { status: "SENT", channel: "EMAIL" };
  }

  if (phone && process.env.SMS_API_KEY && process.env.SMS_PARTNER_ID && process.env.SMS_SENDER_ID) {
    const viaSms = await attempt("SMS", async () => {
      const { sendSms } = await import("../sms");
      const res = await sendSms({ mobile: phone, message: body });
      if (!res.ok) throw new Error("SMS gateway refused the message");
      return true;
    });
    if (viaSms) return { status: "SENT", channel: "SMS" };
  }

  return tried ? { status: "FAILED", error: errors.join("; ") } : { status: "NO_CHANNEL" };
}

const BOOKING_FOR_UPDATE = {
  id: true, companyId: true, customerName: true, customerPhone: true, customerEmail: true,
  bookingReference: true, customerUpdates: true, updatedAt: true,
  company: { select: { id: true, name: true, slug: true, ...SERVICE_BASE_SELECT } },
};

/** Sends whatever is outstanding on one booking and records the true result. */
export async function sendCustomerUpdates(bookingId: string): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  // Claim the work first, so the request that queued it and the cron sweep never both send it.
  const claimUntil = new Date(Date.now() + 2 * 60_000);
  const claimed = await prisma.serviceBooking.updateMany({
    where: { id: bookingId, customerUpdateDueAt: { lte: new Date() } },
    data: { customerUpdateDueAt: claimUntil },
  });
  if (claimed.count === 0) return result;

  const booking = await prisma.serviceBooking.findUnique({ where: { id: bookingId }, select: BOOKING_FOR_UPDATE });
  if (!booking) return result;
  const done = new Map<string, CustomerUpdate>();
  for (const update of (booking.customerUpdates || []) as CustomerUpdate[]) {
    if (update.status !== "PENDING" && update.status !== "FAILED") continue;
    if (update.attempts >= MAX_ATTEMPTS) continue;
    const delivery = await deliverToCustomer({
      companyId: booking.companyId,
      phone: booking.customerPhone,
      email: booking.customerEmail,
      name: booking.customerName,
      subject: `${booking.company?.name || "Your booking"}: ${booking.bookingReference}`,
      text: update.message,
      actionUrl: bookingTrackingUrl(booking.company, booking.bookingReference),
      idempotencyKey: `booking-update-${booking.id}-${update.id}-${update.attempts}`,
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

  // The booking may have changed while messages were going out, so merge into the latest copy.
  for (let tries = 0; tries < 5; tries++) {
    const latest = await prisma.serviceBooking.findUnique({
      where: { id: bookingId },
      select: { customerUpdates: true, updatedAt: true },
    });
    if (!latest) return result;
    const merged = ((latest.customerUpdates || []) as CustomerUpdate[]).map((u) => done.get(u.id) || u);
    const open = merged.filter(
      (u) => u.status === "PENDING" || (u.status === "FAILED" && u.attempts < MAX_ATTEMPTS)
    );
    const wait = open.some((u) => u.status === "PENDING")
      ? 0
      : RETRY_MINUTES[Math.min(RETRY_MINUTES.length, Math.max(1, ...open.map((u) => u.attempts))) - 1];
    const saved = await prisma.serviceBooking.updateMany({
      where: { id: bookingId, updatedAt: latest.updatedAt },
      data: {
        customerUpdates: merged as any,
        customerUpdateDueAt: open.length ? new Date(Date.now() + wait * 60_000) : null,
      },
    });
    if (saved.count > 0) break;
  }
  return result;
}

/** Cron: sends updates that never went out and retries the ones a gateway refused. */
export async function retryCustomerUpdates(limit = 100) {
  const due = await prisma.serviceBooking.findMany({
    where: { customerUpdateDueAt: { lte: new Date() } },
    select: { id: true },
    orderBy: { customerUpdateDueAt: "asc" },
    take: limit,
  });
  const report = { scanned: due.length, sent: 0, failed: 0 };
  for (const { id } of due) {
    const r = await sendCustomerUpdates(id).catch(() => ({ sent: 0, failed: 1 }));
    report.sent += r.sent;
    report.failed += r.failed;
  }
  return report;
}

/** In-app and push notice to the person doing the work. */
export async function notifyAssignedStaff(booking: any, title: string, message: string, key: string): Promise<void> {
  if (!booking.assignedStaffId) return;
  const staff = await prisma.staffProfile.findFirst({
    where: { id: booking.assignedStaffId, companyId: booking.companyId },
    select: { userId: true },
  });
  if (!staff?.userId) return;
  await NotificationService.publishEvent({
    companyId: booking.companyId,
    eventType: "ORDER_UPDATED",
    scope: "STORE",
    severity: "INFO",
    title,
    message,
    resourceType: "order",
    resourceId: booking.id,
    actionUrl: `/admin/appointments?bookingId=${booking.id}`,
    channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
    recipientPolicy: { type: "SPECIFIC_USERS", userIds: [staff.userId] },
    idempotencyKey: `staff-booking-${booking.id}-${key}`,
    metadata: { bookingId: booking.id, bookingReference: booking.bookingReference },
  } as any);
}
