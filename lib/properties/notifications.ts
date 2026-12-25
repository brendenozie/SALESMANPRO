import { deliverToCustomer } from "@/lib/services/bookingNotifier";

export interface PropertyNotificationPayload {
  companyId: string;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  recipientName?: string | null;
  subject: string;
  message: string;
  /** The same key is delivered once. */
  key?: string;
}

/** Messages a tenant on the first channel that accepts it (WhatsApp, email, then SMS) and says what really happened. */
export async function dispatchPropertyNotification(payload: PropertyNotificationPayload) {
  const result = await deliverToCustomer({
    companyId: payload.companyId, name: payload.recipientName, email: payload.recipientEmail, phone: payload.recipientPhone,
    subject: payload.subject, text: payload.message, ...(payload.key ? { idempotencyKey: payload.key } : {}),
  });
  const sent = result.status === "SENT";
  return {
    sent, channel: result.channel || null, emailSent: sent && result.channel === "EMAIL", smsSent: sent && result.channel !== "EMAIL",
    errors: result.error ? [result.error] : [],
  };
}
