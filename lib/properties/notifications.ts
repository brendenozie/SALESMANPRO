import { EmailService } from "@/lib/email/emailService";
import { sendSms } from "@/lib/sms";

export interface PropertyNotificationPayload {
  companyId: string;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  recipientName?: string | null;
  subject: string;
  message: string;
  template?: string;
  data?: Record<string, any>;
}

export async function dispatchPropertyNotification(payload: PropertyNotificationPayload) {
  const results = { emailSent: false, smsSent: false, errors: [] as string[] };

  if (payload.recipientEmail && payload.recipientEmail.includes("@")) {
    try {
      const res = await EmailService.sendEmail({
        tenantType: "STORE",
        companyId: payload.companyId,
        template: (payload.template || "INQUIRY_REPLY") as any,
        recipient: payload.recipientEmail,
        data: {
          clientName: payload.recipientName || "Valued Client",
          replyMessage: payload.message,
          subject: payload.subject,
          ...(payload.data || {}),
        },
        async: true,
      });
      results.emailSent = Boolean(res?.success);
    } catch (err: any) {
      results.errors.push(`Email: ${err.message}`);
    }
  }

  if (payload.recipientPhone) {
    try {
      await sendSms({
        mobile: payload.recipientPhone,
        message: payload.message,
      });
      results.smsSent = true;
    } catch (err: any) {
      results.errors.push(`SMS: ${err.message}`);
    }
  }

  return results;
}
