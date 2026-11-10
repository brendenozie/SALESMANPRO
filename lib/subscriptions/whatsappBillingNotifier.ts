/**
 * lib/subscriptions/whatsappBillingNotifier.ts
 *
 * Automated SaaS Subscription Renewal WhatsApp Reminder Engine.
 * Identifies subscriptions approaching their renewalDate (default: 3 days ahead)
 * and dispatches personalized WhatsApp renewal notices with direct M-Pesa / Card renewal links.
 */

import prisma from "@/server/db/prismadb";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { sendWhatsApp } from "@/lib/whatsapp";

export interface ReminderResult {
  subscriptionId: string;
  companyName: string;
  phone: string;
  renewalDate: string;
  status: "SENT" | "SKIPPED_ALREADY_SENT" | "SKIPPED_NO_PHONE" | "FAILED";
  error?: string;
}

/**
 * Sends a single subscription renewal reminder via WhatsApp
 */
export async function sendSubscriptionRenewalReminder(
  subscriptionId: string
): Promise<ReminderResult> {
  const sub = await prisma.subscriptionCompany.findUnique({
    where: { id: subscriptionId },
    include: {
      company: { select: { id: true, name: true, slug: true, phone: true } },
      plan: { select: { id: true, name: true, priceMonthly: true, priceAnnually: true } },
      user: { select: { id: true, name: true, phone: true, email: true } },
    },
  });

  if (!sub) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }

  const rawPhone =
    (sub.meta as any)?.phone || sub.company?.phone || sub.user?.phone || "";
  const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone) : "";

  const storeName = sub.company?.name || "Merchant";
  const storeSlug = sub.company?.slug || "store";
  const planName = sub.plan?.name || "SaaS Plan";
  const formattedRenewal = sub.renewalDate
    ? new Date(sub.renewalDate).toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "soon";

  if (!normalizedPhone) {
    return {
      subscriptionId: sub.id,
      companyName: storeName,
      phone: "",
      renewalDate: formattedRenewal,
      status: "SKIPPED_NO_PHONE",
      error: "No valid contact phone number associated with store or user",
    };
  }

  // Rate-limiting / Idempotency check: don't send multiple reminders in 24 hours
  const metaObj = (sub.meta as Record<string, any>) || {};
  const lastSent = metaObj.lastRenewalReminderSentAt
    ? new Date(metaObj.lastRenewalReminderSentAt).getTime()
    : 0;
  const hoursSinceLastReminder = (Date.now() - lastSent) / (1000 * 60 * 60);

  if (hoursSinceLastReminder < 24) {
    return {
      subscriptionId: sub.id,
      companyName: storeName,
      phone: normalizedPhone,
      renewalDate: formattedRenewal,
      status: "SKIPPED_ALREADY_SENT",
      error: `Reminder already sent ${Math.round(hoursSinceLastReminder)} hours ago`,
    };
  }

  const priceDue =
    sub.amountPaid ||
    (sub.billingCycle === "ANNUALLY"
      ? sub.plan?.priceAnnually
      : sub.plan?.priceMonthly) ||
    2999;

  const renewalUrl = `https://salesmanpro.store/admin/${storeSlug}/settings?tab=subscription`;

  const reminderMessage =
    `🔔 *SalesmanPro SaaS Subscription Renewal Reminder*\n\n` +
    `Hello *${storeName}* team!\n\n` +
    `Your *${planName}* subscription is due for renewal on *${formattedRenewal}*.\n\n` +
    `💰 *Amount Due*: KES ${Number(priceDue).toLocaleString()}\n` +
    `🔄 *Billing Cycle*: ${sub.billingCycle || "MONTHLY"}\n\n` +
    `To ensure uninterrupted point-of-sale registers, automated inventory sync, and live store catalog access, please renew today:\n` +
    `👉 *Renew Online*: ${renewalUrl}\n\n` +
    `You can pay via M-Pesa Express STK push or Card in under 30 seconds.\n\n` +
    `Need help or an invoice? Reply directly to this WhatsApp message.\n` +
    `— The SalesmanPro Team`;

  try {
    await sendWhatsApp(normalizedPhone, reminderMessage);

    // Update metadata with timestamp
    await prisma.subscriptionCompany.update({
      where: { id: sub.id },
      data: {
        meta: {
          ...metaObj,
          lastRenewalReminderSentAt: new Date().toISOString(),
          lastRenewalReminderPhone: normalizedPhone,
        },
      },
    });

    return {
      subscriptionId: sub.id,
      companyName: storeName,
      phone: normalizedPhone,
      renewalDate: formattedRenewal,
      status: "SENT",
    };
  } catch (err: any) {
    console.error(`[WHATSAPP_RENEWAL_REMINDER_FAIL] ${sub.id}:`, err);
    return {
      subscriptionId: sub.id,
      companyName: storeName,
      phone: normalizedPhone,
      renewalDate: formattedRenewal,
      status: "FAILED",
      error: err.message,
    };
  }
}

/**
 * Scans for all active subscriptions due within `daysAhead` (default: 3 days)
 * and sends WhatsApp reminders.
 */
export async function scanAndSendUpcomingRenewalReminders(daysAhead: number = 3) {
  const now = new Date();
  const futureThreshold = new Date();
  futureThreshold.setDate(futureThreshold.getDate() + daysAhead);

  // Find active subscriptions expiring within [now, now + daysAhead]
  const dueSubscriptions = await prisma.subscriptionCompany.findMany({
    where: {
      status: "ACTIVE",
      renewalDate: {
        gte: now,
        lte: futureThreshold,
      },
    },
    select: { id: true },
  });

  const results: ReminderResult[] = [];
  for (const sub of dueSubscriptions) {
    const res = await sendSubscriptionRenewalReminder(sub.id);
    results.push(res);
  }

  const sentCount = results.filter((r) => r.status === "SENT").length;
  const skippedCount = results.filter(
    (r) => r.status === "SKIPPED_ALREADY_SENT" || r.status === "SKIPPED_NO_PHONE"
  ).length;
  const failedCount = results.filter((r) => r.status === "FAILED").length;

  return {
    scanned: dueSubscriptions.length,
    sent: sentCount,
    skipped: skippedCount,
    failed: failedCount,
    results,
  };
}

