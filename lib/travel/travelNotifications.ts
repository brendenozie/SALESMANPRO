import prisma from "@/server/db/prismadb";
import { EmailService } from "@/lib/email/emailService";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";

export type TravelNotificationEvent =
  | "BOOKING_REQUESTED"
  | "BOOKING_CONFIRMED"
  | "PAYMENT_RECEIVED"
  | "BOOKING_CANCELLED";

interface NotifyParams {
  companyId: string;
  event: TravelNotificationEvent;
  booking: {
    id: string;
    bookingRef?: string | null;
    title?: string | null;
    contactName?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
    totalPrice?: number | null;
    amountPaid?: number | null;
    balanceDue?: number | null;
    currency?: string | null;
    startDate?: Date | string | null;
    cancellationReason?: string | null;
  };
}

export async function sendTravelBookingNotification({
  companyId,
  event,
  booking,
}: NotifyParams): Promise<void> {
  const ref = booking.bookingRef || booking.id.slice(-6).toUpperCase();
  const currency = booking.currency || "KES";
  const total = Number(booking.totalPrice || 0).toLocaleString();
  const paid = Number(booking.amountPaid || 0).toLocaleString();
  const balance = Number(booking.balanceDue ?? Math.max(0, Number(booking.totalPrice || 0) - Number(booking.amountPaid || 0))).toLocaleString();
  const tripName = booking.title || "Travel Experience";
  const customerName = booking.contactName || "Traveler";
  const dateStr = booking.startDate
    ? new Date(booking.startDate).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
    : "Scheduled Date";

  const subjectMap: Record<TravelNotificationEvent, string> = {
    BOOKING_REQUESTED: `Booking Request Received (${ref}) - ${tripName}`,
    BOOKING_CONFIRMED: `Booking Confirmed (${ref}) - ${tripName}`,
    PAYMENT_RECEIVED: `Payment Receipt (${ref}) - ${tripName}`,
    BOOKING_CANCELLED: `Booking Cancelled (${ref}) - ${tripName}`,
  };

  const messageMap: Record<TravelNotificationEvent, string> = {
    BOOKING_REQUESTED: `Hi ${customerName}, your booking request (${ref}) for ${tripName} on ${dateStr} has been received. Total: ${currency} ${total}.`,
    BOOKING_CONFIRMED: `Hi ${customerName}, your booking (${ref}) for ${tripName} on ${dateStr} is CONFIRMED! Total: ${currency} ${total}, Paid: ${currency} ${paid}, Balance: ${currency} ${balance}.`,
    PAYMENT_RECEIVED: `Hi ${customerName}, we received your payment for booking ${ref} (${tripName}). Total Paid: ${currency} ${paid}, Remaining Balance: ${currency} ${balance}.`,
    BOOKING_CANCELLED: `Hi ${customerName}, your booking (${ref}) for ${tripName} has been cancelled. ${booking.cancellationReason ? `Reason: ${booking.cancellationReason}` : ""}`,
  };

  // 1. Email notification (non-blocking)
  if (booking.contactEmail && booking.contactEmail.includes("@")) {
    try {
      await EmailService.sendEmail({
        tenantType: "STORE",
        companyId,
        template: event === "BOOKING_CONFIRMED" ? "ORDER_CONFIRMED" : "ORDER_STATUS_UPDATE",
        recipient: booking.contactEmail,
        data: {
          customerName,
          orderNumber: ref,
          trackingNumber: ref,
          status: event.replace("BOOKING_", ""),
          subject: subjectMap[event],
          message: messageMap[event],
          totalAmount: `${currency} ${total}`,
          amountPaid: `${currency} ${paid}`,
          balanceDue: `${currency} ${balance}`,
          itemName: tripName,
          date: dateStr,
        },
        idempotencyKey: `travel:${event}:${booking.id}:${Date.now()}`,
      });
    } catch (err) {
      console.warn("[TravelNotification] Email send skipped/failed:", err);
    }
  }

  // 2. WhatsApp notification (if store has connected WhatsAppAccount)
  if (booking.contactPhone) {
    try {
      const normalized = normalizePhoneNumber(booking.contactPhone);
      if (!normalized) return;

      const waAccount = await prisma.whatsAppAccount.findFirst({
        where: { companyId, phoneNumberId: { not: null } },
      });
      if (!waAccount || !waAccount.phoneNumberId) return;

      const accessToken = decryptWhatsAppAccessToken(waAccount);
      if (!accessToken) return;

      const client = new MetaWhatsAppClient({
        accessToken,
        phoneNumberId: waAccount.phoneNumberId,
      });

      await client.sendTextMessage({
        to: normalized,
        body: messageMap[event],
      });
    } catch (err) {
      console.warn("[TravelNotification] WhatsApp send skipped/failed:", err);
    }
  }
}
