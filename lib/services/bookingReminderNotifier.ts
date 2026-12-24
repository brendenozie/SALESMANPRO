/**
 * lib/services/bookingReminderNotifier.ts
 *
 * Automated Pre-Appointment Reminder Engine for ServiceBooking records.
 * Queries upcoming CONFIRMED / RESCHEDULED bookings within the requested window
 * (e.g. 24h or 2h) and dispatches WhatsApp reminders via the company's active
 * Meta WhatsApp account or platform fallback, deduplicated via ServiceBooking.auditHistory.
 */

import prisma from "@/server/db/prismadb";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { sendWhatsApp } from "@/lib/whatsapp";
// Links are signed with buildSignedTrackingToken inside bookingTrackingUrl.
import { bookingTrackingUrl, deliverToCustomer } from "@/lib/services/bookingNotifier";
import { SERVICE_BASE_SELECT, serviceBaseForCompany } from "@/lib/services/storefrontBase";
import { appointmentInstant, normalizeBookingPolicies } from "@/lib/services/bookingPolicies";

export interface BookingReminderReport {
  scanned: number;
  sent: number;
  skippedAlreadySent: number;
  skippedNoPhone: number;
  failed: number;
  hoursAhead: number;
}

export async function scanAndSendUpcomingBookingReminders(
  hoursAhead = 24,
  companyId?: string
): Promise<BookingReminderReport> {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + hoursAhead * 60 * 60 * 1000);
  const queryStart = new Date(now);
  // A day either side covers every timezone. The exact time is checked per booking.
  queryStart.setUTCDate(queryStart.getUTCDate() - 1);
  queryStart.setUTCHours(0, 0, 0, 0);
  const queryEnd = new Date(windowEnd);
  queryEnd.setUTCDate(queryEnd.getUTCDate() + 1);
  queryEnd.setUTCHours(23, 59, 59, 999);

  const reminderTag = `REMINDER_SENT_${hoursAhead}H`;
  const appDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || "salesmanpro.co.ke";

  const bookings = await prisma.serviceBooking.findMany({
    where: {
      ...(companyId && /^[0-9a-fA-F]{24}$/.test(companyId) ? { companyId } : {}),
      status: "CONFIRMED",
      bookingDate: { gte: queryStart, lte: queryEnd },
    },
    include: {
      company: { select: { id: true, name: true, slug: true, serviceBookingPolicies: true, ...SERVICE_BASE_SELECT } },
      marketplaceListing: { select: { name: true } },
    },
    orderBy: { bookingDate: "asc" },
    take: 2000,
  });

  const report: BookingReminderReport = {
    scanned: 0,
    sent: 0,
    skippedAlreadySent: 0,
    skippedNoPhone: 0,
    failed: 0,
    hoursAhead,
  };

  for (const booking of bookings) {
    const startDt = appointmentInstant(
      booking.bookingDate,
      booking.startTime,
      normalizeBookingPolicies(booking.company?.serviceBookingPolicies)
    );
    if (startDt <= now || startDt > windowEnd) {
      continue;
    }

    report.scanned += 1;

    const auditHistory = Array.isArray(booking.auditHistory)
      ? (booking.auditHistory as Array<Record<string, any>>)
      : [];
    // A booking that moved after its reminder gets one for the new time.
    const slotKey = `${booking.bookingDate.toISOString().slice(0, 10)} ${booking.startTime}`;
    const alreadySent = auditHistory.some(
      (entry) => typeof entry?.reason === "string" && entry.reason.startsWith(reminderTag) && (!entry.slot || entry.slot === slotKey)
    );

    if (alreadySent) {
      report.skippedAlreadySent += 1;
      continue;
    }

    const normalizedPhone = normalizePhoneNumber(booking.customerPhone);
    if (!normalizedPhone && !booking.customerEmail) {
      report.skippedNoPhone += 1;
      continue;
    }

    const serviceName =
      booking.marketplaceListing?.name ||
      booking.notes ||
      "Service Appointment";
    const companyName = booking.company?.name || "Service Provider";
    const dateStr = booking.bookingDate.toISOString().split("T")[0];
    const manageUrl = bookingTrackingUrl({ ...booking.company, id: booking.companyId }, booking.bookingReference);

    const message =
      `Hello ${booking.customerName}! Reminder from *${companyName}*:\n\n` +
      `Your *${serviceName}* appointment (${booking.bookingReference}) is scheduled for *${dateStr}* at *${booking.startTime}*.\n\n` +
      `Need to reschedule or view details? Open your booking.`;

    try {
      const delivery = await deliverToCustomer({
        companyId: booking.companyId,
        phone: booking.customerPhone,
        email: booking.customerEmail,
        name: booking.customerName,
        subject: `Reminder: ${serviceName} on ${dateStr} at ${booking.startTime}`,
        text: message,
        actionUrl: manageUrl,
        idempotencyKey: `booking-reminder-${booking.id}-${dateStr}-${booking.startTime}-${hoursAhead}`,
      });
      if (delivery.status !== "SENT") throw new Error(delivery.error || "No messaging channel is set up for this business");

      await prisma.serviceBooking.update({
        where: { id: booking.id },
        data: {
          auditHistory: [
            ...auditHistory,
            {
              actorName: "System Reminder Cron",
              actorRole: "SYSTEM",
              fromStatus: booking.status,
              toStatus: booking.status,
              reason: `${reminderTag}: Sent by ${delivery.channel}`,
              slot: slotKey,
              timestamp: new Date().toISOString(),
            },
          ],
        },
      });

      report.sent += 1;
    } catch (err: any) {
      console.warn(`[BOOKING_REMINDER_FAILED] booking=${booking.bookingReference}:`, err?.message);
      report.failed += 1;
    }
  }

  return report;
}

export interface OverdueRebookReport {
  scanned: number;
  sent: number;
  skipped: number;
  failed: number;
}

export async function scanAndSendOverdueRebookingNudges(
  daysSinceMin = 28,
  daysSinceMax = 45,
): Promise<OverdueRebookReport> {
  const now = new Date();
  const maxDate = new Date(now.getTime() - daysSinceMin * 86_400_000);
  const minDate = new Date(now.getTime() - daysSinceMax * 86_400_000);
  const appDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || "salesmanpro.co.ke";

  const pastCompleted = await prisma.serviceBooking.findMany({
    where: {
      status: "COMPLETED",
      vertical: { in: ["SALON_BEAUTY", "BARBERSHOP", "SPA_MASSAGE"] as any },
      bookingDate: { gte: minDate, lte: maxDate },
    },
    include: {
      company: { select: { id: true, name: true, slug: true, ...SERVICE_BASE_SELECT } },
      marketplaceListing: { select: { id: true, name: true } },
      assignedStaff: { select: { jobTitle: true, user: { select: { name: true } } } },
    },
    orderBy: { bookingDate: "desc" },
    take: 200,
  });

  const report: OverdueRebookReport = { scanned: 0, sent: 0, skipped: 0, failed: 0 };
  const seenPhones = new Set<string>();

  for (const booking of pastCompleted) {
    const phoneKey = `${booking.companyId}:${booking.customerPhone}`;
    if (!booking.customerPhone || seenPhones.has(phoneKey)) continue;
    seenPhones.add(phoneKey);
    report.scanned += 1;

    const auditHistory = Array.isArray(booking.auditHistory)
      ? (booking.auditHistory as Array<Record<string, any>>)
      : [];
    if (auditHistory.some((e) => typeof e?.reason === "string" && e.reason.startsWith("REBOOK_NUDGE"))) {
      report.skipped += 1;
      continue;
    }

    // Skip if customer already has a newer or upcoming booking
    const newerBooking = await prisma.serviceBooking.findFirst({
      where: {
        companyId: booking.companyId,
        customerPhone: booking.customerPhone,
        bookingDate: { gt: booking.bookingDate },
        status: { notIn: ["CANCELLED", "REJECTED", "EXPIRED"] },
      },
      select: { id: true },
    });
    if (newerBooking) {
      report.skipped += 1;
      continue;
    }

    const normalizedPhone = normalizePhoneNumber(booking.customerPhone);
    if (!normalizedPhone) {
      report.skipped += 1;
      continue;
    }

    const companyName = booking.company?.name || "Our Salon";
    const companySlug = booking.company?.slug || booking.companyId;
    const serviceName = booking.marketplaceListing?.name || booking.notes || "your favorite treatment";
    const stylistName = booking.assignedStaff?.user?.name || booking.assignedStaff?.jobTitle;
    const bookUrl = `https://${appDomain}/site/${companySlug}${serviceBaseForCompany(booking.company)}/services`;

    const message =
      `Hi ${booking.customerName}! It's been ~4 weeks since your last *${serviceName}* at *${companyName}*` +
      `${stylistName ? ` with ${stylistName}` : ""}.\n\n` +
      `Ready for a refresh? Tap below to grab your preferred slot:\n${bookUrl}`;

    try {
      const waAccount = await prisma.whatsAppAccount.findFirst({
        where: { companyId: booking.companyId, isActive: true },
        orderBy: { createdAt: "desc" },
      });
      const token = waAccount ? decryptWhatsAppAccessToken(waAccount) : null;
      if (waAccount?.phoneNumberId && token) {
        const client = new MetaWhatsAppClient({ accessToken: token, phoneNumberId: waAccount.phoneNumberId });
        await client.sendTextMessage({ to: normalizedPhone, body: message });
      } else if (process.env.WHATSAPP_API_URL) {
        await sendWhatsApp(normalizedPhone, message);
      } else {
        report.skipped += 1;
        continue;
      }

      await prisma.serviceBooking.update({
        where: { id: booking.id },
        data: {
          auditHistory: [
            ...auditHistory,
            {
              actorName: "System Rebook Cron",
              actorRole: "SYSTEM",
              fromStatus: booking.status,
              toStatus: booking.status,
              reason: `REBOOK_NUDGE: Sent overdue rebooking invite to ${normalizedPhone}`,
              timestamp: new Date().toISOString(),
            },
          ],
        },
      });
      report.sent += 1;
    } catch {
      report.failed += 1;
    }
  }

  return report;
}

