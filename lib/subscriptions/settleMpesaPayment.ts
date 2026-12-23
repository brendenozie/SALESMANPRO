/**
 * lib/subscriptions/settleMpesaPayment.ts
 *
 * Settles a subscription M-Pesa prompt on Safaricom's own answer. A callback is only a hint to
 * go and ask: anyone can send one, so nothing in it decides whether a store was paid for.
 */
import prisma from "@/server/db/prismadb";
import { queryMpesaStkStatus } from "@/lib/payments/mpesa";
import { computeRenewalDate } from "@/lib/subscriptions/subscription-plans";
import { purchasedPlan } from "@/lib/subscriptions/platformPurchase";
import { applyLicenseStatusSync } from "@/lib/saas/licenseSync";
import { revalidateCompanyCache } from "@/lib/company-fetcher";

export type SettleOutcome = "PAID" | "ALREADY_PAID" | "FAILED" | "PENDING";

/** Not final answers: still processing, or no result yet. */
const UNDECIDED_CODES = new Set(["", "4999"]);

async function askSafaricom(checkoutRequestId: string, attempts: number) {
  for (let i = 1; ; i++) {
    try {
      const answer = await queryMpesaStkStatus(checkoutRequestId);
      const undecided = answer.status === "PENDING" || UNDECIDED_CODES.has(answer.resultCode ?? "");
      if (!undecided) return { status: answer.status, reason: answer.resultDesc };
    } catch (err: any) {
      console.warn("[SUBSCRIPTION_MPESA_CHECK_WARN]", err?.message);
    }
    if (i >= attempts) return { status: "PENDING" as const, reason: undefined };
    await new Promise((r) => setTimeout(r, 1500));
  }
}

/**
 * Leaves the payment pending when Safaricom cannot confirm it yet; `recheckPendingMpesaPayments`
 * and the payment status route ask again.
 */
export async function settleMpesaPayment(
  paymentId: string,
  { receipt, attempts = 1 }: { receipt?: string; attempts?: number } = {},
): Promise<SettleOutcome> {
  const payment = await prisma.subscriptionPayment.findUnique({
    where: { id: paymentId },
    include: { subscription: true },
  });
  if (!payment) return "PENDING";
  if (payment.status === "SUCCESS") return "ALREADY_PAID";
  // Only prompts this platform sent: other gateways let the payer type the reference.
  if (payment.gateway !== "MPESA" || !payment.gatewayRef) return "PENDING";

  const answer = await askSafaricom(payment.gatewayRef, attempts);
  if (answer.status === "PENDING") return "PENDING";

  if (answer.status === "FAILED") {
    await prisma.subscriptionPayment.updateMany({
      where: { id: payment.id, status: { not: "SUCCESS" } },
      data: { status: "FAILED", gatewayMessage: `M-Pesa failed: ${answer.reason || "Transaction cancelled by user"}` },
    });
    return "FAILED";
  }

  const sub = payment.subscription;
  const purchase = purchasedPlan(payment);
  const settled = await prisma.$transaction(async (tx) => {
    const claim = await tx.subscriptionPayment.updateMany({
      where: { id: payment.id, status: { not: "SUCCESS" } },
      data: {
        status: "SUCCESS",
        paidAt: new Date(),
        ...(receipt ? { gatewayRef: receipt } : {}),
        gatewayMessage: `Confirmed with Safaricom.${receipt ? ` Receipt: ${receipt}` : ""}`,
        meta: { ...((payment.meta as Record<string, any>) || {}), checkoutRequestId: payment.gatewayRef },
      },
    });
    if (claim.count === 0) return false;

    await tx.subscriptionCompany.update({
      where: { id: sub.id },
      data: {
        ...purchase,
        status: "ACTIVE",
        gateway: "MPESA",
        // The prompt fixes the amount, so what was asked for is what was paid.
        amountPaid: payment.amount,
        renewalDate: computeRenewalDate(purchase.billingCycle || sub.billingCycle || "MONTHLY"),
        gracePeriodEndsAt: null,
        meta: applyLicenseStatusSync(sub.meta, "RESTORE_ACTIVE"),
      },
    });
    await tx.company.update({ where: { id: sub.companyId }, data: { hasWebsite: true } });
    return true;
  });
  if (!settled) return "ALREADY_PAID";

  try {
    await revalidateCompanyCache(sub.companyId);
  } catch (e) {
    console.error("[MPESA_CACHE_REVALIDATE_WARN]", e);
  }
  return "PAID";
}

/** Asks again about recent prompts whose answer never came. */
export async function recheckPendingMpesaPayments(limit = 50) {
  const pending = await prisma.subscriptionPayment.findMany({
    where: {
      status: "PENDING",
      gateway: "MPESA",
      gatewayRef: { not: null },
      createdAt: { gte: new Date(Date.now() - 48 * 3600_000), lte: new Date(Date.now() - 60_000) },
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let paid = 0;
  for (const { id } of pending) {
    if ((await settleMpesaPayment(id).catch(() => "PENDING")) === "PAID") paid++;
  }
  return { checked: pending.length, paid };
}
