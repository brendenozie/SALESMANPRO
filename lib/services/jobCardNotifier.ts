import prisma from "@/server/db/prismadb";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { sendWhatsApp } from "@/lib/whatsapp";
import { sendSms } from "@/lib/sms";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";

export async function notifyCustomerJobCardStage(params: {
  companyId: string;
  jobCard: {
    id: string;
    jobNumber: string;
    customerName: string;
    customerPhone: string;
    stage: string;
    finalAmount?: number | null;
  };
}) {
  const { companyId, jobCard } = params;
  const stage = jobCard.stage;
  if (!["AWAITING_APPROVAL", "READY_FOR_COLLECTION", "COMPLETED"].includes(stage)) {
    return;
  }

  const normalizedPhone = normalizePhoneNumber(jobCard.customerPhone);
  if (!normalizedPhone || normalizedPhone.length < 9) return;

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { name: true, slug: true },
  });
  const companyName = company?.name || "Our Service Team";
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || "https://salesmanpro.store";
  const token = buildSignedTrackingToken(companyId, jobCard.jobNumber);
  const trackUrl = company?.slug
    ? `${baseUrl}/site/${company.slug}/service-provider/trackorder?token=${encodeURIComponent(token)}`
    : null;

  let message = "";
  if (stage === "AWAITING_APPROVAL") {
    const amountText = Number(jobCard.finalAmount || 0) > 0
      ? ` for KES ${Number(jobCard.finalAmount).toLocaleString()}`
      : "";
    message =
      `Hello ${jobCard.customerName}, your service quote (${jobCard.jobNumber})${amountText} from ${companyName} is ready for your approval.` +
      (trackUrl ? `\nReview & approve here: ${trackUrl}` : "");
  } else if (stage === "READY_FOR_COLLECTION") {
    message =
      `Hello ${jobCard.customerName}, great news! Your work order ${jobCard.jobNumber} at ${companyName} is ready for collection.` +
      (trackUrl ? `\nView status & balance: ${trackUrl}` : "");
  } else if (stage === "COMPLETED") {
    message =
      `Hello ${jobCard.customerName}, thank you for choosing ${companyName}! Work order ${jobCard.jobNumber} is now completed.`;
  }

  try {
    const waAccount = await prisma.whatsAppAccount.findFirst({
      where: { companyId, isActive: true },
      orderBy: { createdAt: "desc" },
    });
    const waToken = waAccount ? decryptWhatsAppAccessToken(waAccount) : null;

    if (waAccount?.phoneNumberId && waToken) {
      const client = new MetaWhatsAppClient({
        accessToken: waToken,
        phoneNumberId: waAccount.phoneNumberId,
      });
      await client.sendTextMessage({ to: normalizedPhone, body: message });
      return;
    }

    if (process.env.WHATSAPP_API_URL) {
      await sendWhatsApp(normalizedPhone, message);
      return;
    }

    // Fallback to SMS if configured
    await sendSms({ mobile: normalizedPhone, message }).catch(() => { });
  } catch (err) {
    console.warn("[JOB_CARD_CUSTOMER_NOTIFY]", (err as any)?.message || err);
  }
}

