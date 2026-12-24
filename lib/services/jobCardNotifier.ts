import prisma from "@/server/db/prismadb";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { SERVICE_BASE_SELECT } from "@/lib/services/storefrontBase";
import { bookingTrackingUrl, deliverToCustomer } from "@/lib/services/bookingNotifier";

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
  isReminder?: boolean;
}): Promise<{ status: "SENT" | "FAILED" | "NO_CHANNEL" | "SKIPPED"; channel?: string; error?: string }> {
  const { companyId, jobCard, isReminder = false } = params;
  const stage = jobCard.stage;
  if (!isReminder && !["AWAITING_APPROVAL", "READY_FOR_COLLECTION", "COMPLETED"].includes(stage)) {
    return { status: "SKIPPED" };
  }

  const normalizedPhone = normalizePhoneNumber(jobCard.customerPhone);
  if (!normalizedPhone || normalizedPhone.length < 9) return { status: "NO_CHANNEL" };

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { name: true, slug: true, ...SERVICE_BASE_SELECT },
  });
  const companyName = company?.name || "Our Service Team";
  const trackUrl = bookingTrackingUrl({ ...company, id: companyId }, jobCard.jobNumber);

  let message = "";
  if (isReminder) {
    message =
      `Hello ${jobCard.customerName}, friendly reminder: your items (${jobCard.jobNumber}) at ${companyName} are ready for collection.` +
      "";
  } else if (stage === "AWAITING_APPROVAL") {
    const amountText = Number(jobCard.finalAmount || 0) > 0
      ? ` for KES ${Number(jobCard.finalAmount).toLocaleString()}`
      : "";
    message =
      `Hello ${jobCard.customerName}, your service quote (${jobCard.jobNumber})${amountText} from ${companyName} is ready for your approval.` +
      " Open the link to review and answer it.";
  } else if (stage === "READY_FOR_COLLECTION") {
    message =
      `Hello ${jobCard.customerName}, great news! Your work order ${jobCard.jobNumber} at ${companyName} is ready for collection.` +
      "";
  } else if (stage === "COMPLETED") {
    message =
      `Hello ${jobCard.customerName}, thank you for choosing ${companyName}! Work order ${jobCard.jobNumber} is now completed.`;
  }

  const booking = await prisma.serviceJobCard.findUnique({
    where: { id: jobCard.id },
    select: { booking: { select: { customerEmail: true } } },
  });
  const delivery = await deliverToCustomer({
    companyId,
    phone: normalizedPhone,
    email: booking?.booking?.customerEmail,
    name: jobCard.customerName,
    subject: `${companyName}: ${jobCard.jobNumber}`,
    text: message,
    actionUrl: trackUrl,
  });
  if (delivery.status !== "SENT") console.warn("[JOB_CARD_CUSTOMER_NOTIFY]", jobCard.jobNumber, delivery.status, delivery.error || "");
  return delivery;
}

export async function scanAndSendUnclaimedRackReminders(
  daysThreshold = 3,
  companyId?: string
): Promise<{ scanned: number; sent: number }> {
  const cutoff = new Date(Date.now() - Math.max(1, daysThreshold) * 24 * 60 * 60 * 1000);
  const cooldownCutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);

  const candidates = await prisma.serviceJobCard.findMany({
    where: {
      ...(companyId ? { companyId } : {}),
      vertical: "DRYCLEANING_LAUNDRY",
      stage: "READY_FOR_COLLECTION",
      updatedAt: { lt: cutoff },
    },
    take: 100,
    select: {
      id: true,
      companyId: true,
      jobNumber: true,
      customerName: true,
      customerPhone: true,
      stage: true,
      finalAmount: true,
      auditHistory: true,
    },
  });

  let sent = 0;
  for (const jc of candidates) {
    const history = Array.isArray(jc.auditHistory) ? (jc.auditHistory as any[]) : [];
    const recentlyReminded = history.some(
      (entry) =>
        entry?.action === "PICKUP_REMINDER_SENT" &&
        entry?.timestamp &&
        new Date(entry.timestamp) > cooldownCutoff
    );
    if (recentlyReminded) continue;

    const delivery = await notifyCustomerJobCardStage({
      companyId: jc.companyId,
      jobCard: jc,
      isReminder: true,
    });
    if (delivery.status !== "SENT") continue; // Tried again on the next run.

    await prisma.serviceJobCard
      .update({
        where: { id: jc.id },
        data: {
          auditHistory: [
            ...history,
            {
              actorId: "CRON",
              actorRole: "SYSTEM",
              action: "PICKUP_REMINDER_SENT",
              fromStage: jc.stage,
              toStage: jc.stage,
              automated: true,
              timestamp: new Date().toISOString(),
            },
          ],
        },
      })
      .catch(() => {});

    sent++;
  }

  return { scanned: candidates.length, sent };
}

