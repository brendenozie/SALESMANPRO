import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { EmailService } from "@/lib/email/emailService";
import { sendOutboundProspectWhatsApp } from "@/lib/whatsapp/outbound";

export interface NonprofitLifecycleNotification {
  companyId: string;
  userId?: string | null;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  recipientName?: string | null;
  eventType: "PAYMENT_COMPLETED" | "STORE_ANNOUNCEMENT";
  title: string;
  subject: string;
  message: string;
  idempotencyKey?: string;
  actionUrl?: string;
}

/**
 * Dispatches multi-channel nonprofit lifecycle notifications (In-App, Email, WhatsApp)
 * using SalesmanPro's existing NotificationService, EmailService (EmailConfiguration),
 * and WhatsAppAccount outbound pipeline. Never throws to avoid rolling back settled transactions.
 */
export async function dispatchNonprofitNotification(
  input: NonprofitLifecycleNotification
): Promise<{ inApp: boolean; email: boolean; whatsapp: boolean }> {
  const results = { inApp: false, email: false, whatsapp: false };

  // 1. In-App / Push Notification via NotificationService
  try {
    await NotificationService.publishEvent({
      title: input.title,
      message: input.message,
      companyId: input.companyId,
      storeId: input.companyId,
      eventType: input.eventType,
      severity: "INFO",
      channels: ["IN_APP"],
      recipientPolicy: input.userId
        ? { userIds: [input.userId] }
        : { roles: ["ADMIN", "MANAGER"] },
      actionUrl: input.actionUrl,
      idempotencyKey: input.idempotencyKey,
    });
    results.inApp = true;
  } catch (err) {
    console.warn("[NonprofitNotify] In-app notification failed:", err);
  }

  // 2. Email via EmailService (uses tenant EmailConfiguration or platform fallback + EmailDeliveryLog)
  if (input.recipientEmail && input.recipientEmail.includes("@")) {
    try {
      await EmailService.sendEmail({
        tenantType: "STORE",
        companyId: input.companyId,
        template: "SYSTEM_COMMUNICATION",
        recipient: input.recipientEmail,
        idempotencyKey: input.idempotencyKey ? `email_${input.idempotencyKey}` : undefined,
        data: {
          subject: input.subject,
          title: input.title,
          recipientName: input.recipientName || "Supporter",
          message: input.message,
          actionUrl: input.actionUrl,
        },
      });
      results.email = true;
    } catch (err) {
      console.warn("[NonprofitNotify] Email delivery failed:", err);
    }
  }

  // 3. WhatsApp via connected tenant WhatsAppAccount
  if (input.recipientPhone && input.recipientPhone.replace(/\D/g, "").length >= 9) {
    try {
      const account = await prisma.whatsAppAccount.findFirst({
        where: { companyId: input.companyId, isActive: true },
        select: { id: true },
      });
      if (account) {
        await sendOutboundProspectWhatsApp({
          companyId: input.companyId,
          phoneNumber: input.recipientPhone,
          text: `*${input.title}*\n\n${input.message}`,
          leadName: input.recipientName || undefined,
        });
        results.whatsapp = true;
      }
    } catch (err) {
      console.warn("[NonprofitNotify] WhatsApp delivery failed:", err);
    }
  }

  return results;
}
