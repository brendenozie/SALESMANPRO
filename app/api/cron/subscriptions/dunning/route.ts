import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { applyLicenseStatusSync } from "@/lib/saas/licenseSync";
import { recheckPendingMpesaPayments } from "@/lib/subscriptions/settleMpesaPayment";
import { recheckOpenMpesaPrompts } from "@/lib/whatsapp/payments/mpesaCallbackHandler";

/**
 * Automated Dunning & Grace-Period Enforcement Cron
 * Evaluates PAST_DUE / FAILED / expired-trial subscriptions:
 * - Day 1, Day 3, Day 7 dunning schedule tracked in meta.dunningHistory
 * - Automatic downgrade to EXPIRED when gracePeriodEndsAt < now
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  let dunningQueued = 0;
  let expiredCount = 0;

  try {
    // 0. A payment Safaricom could not confirm at the time may be confirmed now, before anything expires
    const recheck = await recheckPendingMpesaPayments();
    const prompts = await recheckOpenMpesaPrompts();

    // 1. Enforce expired grace periods
    const expiredGraceSubs = await prisma.subscriptionCompany.findMany({
      where: {
        status: { in: ["PAST_DUE", "TRIALING"] },
        gracePeriodEndsAt: { lt: now },
      },
      take: 200,
    });

    for (const sub of expiredGraceSubs) {
      const syncedMeta = applyLicenseStatusSync(sub.meta, "SUSPEND_EXPIRED");
      await prisma.subscriptionCompany.update({
        where: { id: sub.id },
        data: {
          status: "EXPIRED",
          endedAt: now,
          meta: {
            ...syncedMeta,
            autoExpiredAt: now.toISOString(),
            autoExpireReason: "Grace period elapsed without successful payment",
          },
        },
      });
      expiredCount++;
    }

    // 2. Schedule Day 1 / Day 3 / Day 7 dunning reminders for PAST_DUE subscriptions
    const pastDueSubs = await prisma.subscriptionCompany.findMany({
      where: { status: "PAST_DUE" },
      take: 200,
    });

    for (const sub of pastDueSubs) {
      const meta = { ...((sub.meta as Record<string, any>) || {}) };
      const history = Array.isArray(meta.dunningHistory) ? [...meta.dunningHistory] : [];
      if (history.length >= 3) continue;

      const lastSent = history.length > 0 ? new Date(history[history.length - 1].sentAt) : sub.updatedAt;
      const daysSinceLast = (now.getTime() - lastSent.getTime()) / (24 * 60 * 60 * 1000);
      const requiredGapDays = history.length === 0 ? 1 : history.length === 1 ? 2 : 4; // Day 1, Day 3, Day 7

      if (daysSinceLast >= requiredGapDays) {
        history.push({
          attempt: history.length + 1,
          sentAt: now.toISOString(),
          channel: "AUTOMATED_DUNNING",
          note: `Day ${history.length === 0 ? 1 : history.length === 1 ? 3 : 7} automated payment recovery notice`,
        });

        await prisma.subscriptionCompany.update({
          where: { id: sub.id },
          data: {
            gracePeriodEndsAt: sub.gracePeriodEndsAt || new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            meta: { ...meta, dunningHistory: history },
          },
        });
        dunningQueued++;
      }
    }

    return NextResponse.json({
      success: true,
      dunningQueued,
      expiredCount,
      paymentsRechecked: recheck.checked + prompts.checked,
      paymentsConfirmed: recheck.paid + prompts.settled,
      processedAt: now.toISOString(),
    });
  } catch (error: any) {
    console.error("[DUNNING_CRON_ERROR]", error);
    return NextResponse.json({ success: false, error: "Dunning run failed" }, { status: 500 });
  }
}
