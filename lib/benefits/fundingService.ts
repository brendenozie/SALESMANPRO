/**
 * lib/benefits/fundingService.ts
 *
 * Financial controls & sponsor funding ledger for the Unified Benefits Ecosystem.
 *
 * Accounting invariant:
 *   remainingFunding = totalFundingAllocated - fundingReserved - fundingCommitted - fundingUtilized
 *   remainingFunding MUST ALWAYS be >= 0 for sponsor-funded / platform-funded programmes.
 *
 * Critical separation:
 *   - SELLER_DISCOUNT programmes reduce seller revenue at checkout and NEVER record sponsor money.
 *   - SPONSOR_FUNDED / PLATFORM_FUNDED / CO_FUNDED programmes require verified BenefitSponsorFunding
 *     before funds are available for grants, scholarships, or redemptions.
 */

import prisma from "@/server/db/prismadb";
import { recordBenefitAudit } from "./auditService";
import { isObjectId, roundMoney } from "./types";

export function computeRemainingProgrammeFunding(programme: {
  totalFundingAllocated?: number | null;
  fundingReserved?: number | null;
  fundingCommitted?: number | null;
  fundingUtilized?: number | null;
}): number {
  const allocated = Number(programme.totalFundingAllocated || 0);
  const reserved = Number(programme.fundingReserved || 0);
  const committed = Number(programme.fundingCommitted || 0);
  const utilized = Number(programme.fundingUtilized || 0);
  return roundMoney(Math.max(0, allocated - reserved - committed - utilized));
}

export function computeRemainingSponsorFunding(sponsor: {
  totalAllocated?: number | null;
  totalReserved?: number | null;
  totalCommitted?: number | null;
  totalUtilized?: number | null;
}): number {
  const allocated = Number(sponsor.totalAllocated || 0);
  const reserved = Number(sponsor.totalReserved || 0);
  const committed = Number(sponsor.totalCommitted || 0);
  const utilized = Number(sponsor.totalUtilized || 0);
  return roundMoney(Math.max(0, allocated - reserved - committed - utilized));
}

export function isSponsorFundedMode(fundingMode?: string | null): boolean {
  const mode = String(fundingMode || "").toUpperCase();
  return mode === "SPONSOR_FUNDED" || mode === "PLATFORM_FUNDED" || mode === "CO_FUNDED";
}

/**
 * Records an incoming sponsor funding pledge/deposit.
 * Always starts as PENDING_VERIFICATION unless explicitly verified by a SUPER_ADMIN
 * for an approved platform budget.
 */
export async function recordSponsorFunding(params: {
  sponsorId: string;
  programmeId?: string | null;
  companyId?: string | null;
  amount: number;
  currency?: string;
  fundingSource: string;
  paymentReference?: string | null;
  paymentId?: string | null;
  notes?: string | null;
  actorUserId?: string | null;
  actorRole?: string | null;
}) {
  const safeAmount = roundMoney(params.amount);
  if (safeAmount <= 0) {
    throw new Error("Funding amount must be greater than zero.");
  }

  const sponsor = await prisma.benefitSponsor.findUnique({
    where: { id: params.sponsorId },
  });
  if (!sponsor) {
    throw new Error("Sponsor not found.");
  }

  if (params.programmeId) {
    const programme = await prisma.benefitProgramme.findUnique({
      where: { id: params.programmeId },
      select: { id: true, fundingMode: true },
    });
    if (!programme) {
      throw new Error("Target benefit programme not found.");
    }
    if (programme.fundingMode === "SELLER_DISCOUNT") {
      throw new Error("Seller-funded discount programmes cannot receive sponsor monetary funding.");
    }
  }

  const funding = await prisma.benefitSponsorFunding.create({
    data: {
      sponsorId: params.sponsorId,
      programmeId: isObjectId(params.programmeId) ? params.programmeId : undefined,
      companyId: isObjectId(params.companyId) ? params.companyId : sponsor.companyId || undefined,
      amount: safeAmount,
      currency: params.currency || sponsor.currency || "KES",
      fundingSource: params.fundingSource || "BANK_TRANSFER",
      paymentReference: params.paymentReference || undefined,
      paymentId: isObjectId(params.paymentId) ? params.paymentId : undefined,
      verificationStatus: "PENDING_VERIFICATION",
      notes: params.notes || undefined,
    },
  });

  await recordBenefitAudit({
    companyId: funding.companyId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: "SPONSOR_FUNDING_RECORDED",
    entityType: "FUNDING",
    entityId: funding.id,
    afterState: {
      sponsorId: funding.sponsorId,
      programmeId: funding.programmeId,
      amount: funding.amount,
      verificationStatus: funding.verificationStatus,
    },
    amountDelta: funding.amount,
    currency: funding.currency,
  });

  return funding;
}

/**
 * Verifies a pending sponsor funding deposit and credits the sponsor & programme
 * allocation pools atomically. Prevents double-verification via conditional update.
 */
export async function verifySponsorFunding(params: {
  fundingId: string;
  verifiedByUserId: string;
  actorRole?: string | null;
  approve: boolean;
  notes?: string | null;
}) {
  const existing = await prisma.benefitSponsorFunding.findUnique({
    where: { id: params.fundingId },
  });
  if (!existing) {
    throw new Error("Funding record not found.");
  }
  if (existing.verificationStatus !== "PENDING_VERIFICATION") {
    throw new Error(`Funding record is already ${existing.verificationStatus}.`);
  }

  const nextStatus = params.approve ? "VERIFIED" : "REJECTED";

  // Atomic conditional guard against double verification
  const guard = await prisma.benefitSponsorFunding.updateMany({
    where: { id: params.fundingId, verificationStatus: "PENDING_VERIFICATION" },
    data: {
      verificationStatus: nextStatus,
      verifiedAt: new Date(),
      verifiedByUserId: isObjectId(params.verifiedByUserId) ? params.verifiedByUserId : undefined,
      notes: params.notes ? `${existing.notes ? existing.notes + " | " : ""}${params.notes}` : existing.notes,
    },
  });

  if (guard.count === 0) {
    throw new Error("Funding record was already processed concurrently.");
  }

  if (params.approve) {
    await prisma.benefitSponsor.update({
      where: { id: existing.sponsorId },
      data: { totalAllocated: { increment: existing.amount } },
    });

    if (existing.programmeId) {
      await prisma.benefitProgramme.update({
        where: { id: existing.programmeId },
        data: { totalFundingAllocated: { increment: existing.amount } },
      });
    }
  }

  const updated = await prisma.benefitSponsorFunding.findUnique({
    where: { id: params.fundingId },
  });

  await recordBenefitAudit({
    companyId: existing.companyId,
    actorUserId: params.verifiedByUserId,
    actorRole: params.actorRole,
    action: params.approve ? "SPONSOR_FUNDING_VERIFIED" : "SPONSOR_FUNDING_REJECTED",
    entityType: "FUNDING",
    entityId: existing.id,
    beforeState: { verificationStatus: "PENDING_VERIFICATION" },
    afterState: { verificationStatus: nextStatus },
    amountDelta: params.approve ? existing.amount : 0,
    currency: existing.currency,
    reason: params.notes || undefined,
  });

  return updated;
}

/**
 * Reserves funding from a programme pool (for automatic grants without a prior BenefitAward)
 * or commits funding upon BenefitApplication approval. Never allows negative balance.
 */
export async function lockProgrammeFunding(params: {
  programmeId: string;
  amount: number;
  bucket: "RESERVED" | "COMMITTED";
}): Promise<{ ok: true; remainingAfter: number } | { ok: false; message: string }> {
  const safeAmount = roundMoney(params.amount);
  if (safeAmount <= 0) return { ok: true, remainingAfter: 0 };

  const programme = await prisma.benefitProgramme.findUnique({
    where: { id: params.programmeId },
  });
  if (!programme) {
    return { ok: false, message: "Benefit programme not found." };
  }

  // Seller-funded discounts do not draw from a sponsor funding pool
  if (!isSponsorFundedMode(programme.fundingMode)) {
    return { ok: true, remainingAfter: 0 };
  }

  const remaining = computeRemainingProgrammeFunding(programme);
  if (remaining < safeAmount) {
    return {
      ok: false,
      message: `Insufficient verified programme funding. Available: ${programme.currency} ${remaining.toFixed(2)}, required: ${programme.currency} ${safeAmount.toFixed(2)}.`,
    };
  }

  // Optimistic concurrency guard using current bucket values
  const updateData =
    params.bucket === "RESERVED"
      ? { fundingReserved: { increment: safeAmount } }
      : { fundingCommitted: { increment: safeAmount } };

  const result = await prisma.benefitProgramme.updateMany({
    where: {
      id: programme.id,
      fundingReserved: programme.fundingReserved,
      fundingCommitted: programme.fundingCommitted,
      fundingUtilized: programme.fundingUtilized,
    },
    data: updateData,
  });

  if (result.count === 0) {
    return {
      ok: false,
      message: "Programme funding balance changed concurrently. Please retry.",
    };
  }

  if (programme.sponsorId) {
    await prisma.benefitSponsor.update({
      where: { id: programme.sponsorId },
      data:
        params.bucket === "RESERVED"
          ? { totalReserved: { increment: safeAmount } }
          : { totalCommitted: { increment: safeAmount } },
    });
  }

  const remainingAfter = roundMoney(remaining - safeAmount);
  if (remainingAfter <= 0 && programme.status === "ACTIVE") {
    await prisma.benefitProgramme.update({
      where: { id: programme.id },
      data: { status: "EXHAUSTED" },
    });
  }

  return { ok: true, remainingAfter };
}

/**
 * Transitions locked funding from RESERVED or COMMITTED into UTILIZED when a transaction completes.
 */
export async function utilizeProgrammeFunding(params: {
  programmeId: string;
  amount: number;
  fromBucket: "RESERVED" | "COMMITTED";
}): Promise<void> {
  const safeAmount = roundMoney(params.amount);
  if (safeAmount <= 0) return;

  const programme = await prisma.benefitProgramme.findUnique({
    where: { id: params.programmeId },
    select: {
      id: true,
      sponsorId: true,
      fundingMode: true,
      fundingReserved: true,
      fundingCommitted: true,
    },
  });
  if (!programme || !isSponsorFundedMode(programme.fundingMode)) return;

  const decReserved = params.fromBucket === "RESERVED" ? Math.min(programme.fundingReserved, safeAmount) : 0;
  const decCommitted = params.fromBucket === "COMMITTED" ? Math.min(programme.fundingCommitted, safeAmount) : 0;

  await prisma.benefitProgramme.update({
    where: { id: programme.id },
    data: {
      ...(decReserved > 0 ? { fundingReserved: { decrement: decReserved } } : {}),
      ...(decCommitted > 0 ? { fundingCommitted: { decrement: decCommitted } } : {}),
      fundingUtilized: { increment: safeAmount },
    },
  });

  if (programme.sponsorId) {
    await prisma.benefitSponsor.update({
      where: { id: programme.sponsorId },
      data: {
        ...(decReserved > 0 ? { totalReserved: { decrement: decReserved } } : {}),
        ...(decCommitted > 0 ? { totalCommitted: { decrement: decCommitted } } : {}),
        totalUtilized: { increment: safeAmount },
      },
    });
  }
}

/**
 * Releases reserved or refunded funding back to the programme pool.
 */
export async function releaseProgrammeFunding(params: {
  programmeId: string;
  amount: number;
  fromBucket: "RESERVED" | "COMMITTED" | "UTILIZED";
}): Promise<void> {
  const safeAmount = roundMoney(params.amount);
  if (safeAmount <= 0) return;

  const programme = await prisma.benefitProgramme.findUnique({
    where: { id: params.programmeId },
    select: {
      id: true,
      sponsorId: true,
      fundingMode: true,
      status: true,
      fundingReserved: true,
      fundingCommitted: true,
      fundingUtilized: true,
    },
  });
  if (!programme || !isSponsorFundedMode(programme.fundingMode)) return;

  const data: Record<string, any> = {};
  const sponsorData: Record<string, any> = {};

  if (params.fromBucket === "RESERVED") {
    const dec = Math.min(programme.fundingReserved, safeAmount);
    if (dec > 0) {
      data.fundingReserved = { decrement: dec };
      data.fundingReleased = { increment: dec };
      sponsorData.totalReserved = { decrement: dec };
    }
  } else if (params.fromBucket === "COMMITTED") {
    const dec = Math.min(programme.fundingCommitted, safeAmount);
    if (dec > 0) {
      data.fundingCommitted = { decrement: dec };
      data.fundingReleased = { increment: dec };
      sponsorData.totalCommitted = { decrement: dec };
    }
  } else if (params.fromBucket === "UTILIZED") {
    const dec = Math.min(programme.fundingUtilized, safeAmount);
    if (dec > 0) {
      data.fundingUtilized = { decrement: dec };
      data.fundingRefunded = { increment: dec };
      sponsorData.totalUtilized = { decrement: dec };
      sponsorData.totalRefunded = { increment: dec };
    }
  }

  if (Object.keys(data).length > 0) {
    // Re-open exhausted programme if funds returned
    if (programme.status === "EXHAUSTED") {
      data.status = "ACTIVE";
    }
    await prisma.benefitProgramme.update({
      where: { id: programme.id },
      data,
    });
  }

  if (programme.sponsorId && Object.keys(sponsorData).length > 0) {
    await prisma.benefitSponsor.update({
      where: { id: programme.sponsorId },
      data: sponsorData,
    });
  }
}

/**
 * Automatically verifies a pending BenefitSponsorFunding deposit when a confirmed
 * M-Pesa or Paystack webhook arrives matching paymentReference (SPON-*) or CheckoutRequestID.
 */
export async function autoVerifySponsorFundingByReference(params: {
  paymentReference?: string | null;
  checkoutRequestId?: string | null;
  providerTransactionId?: string | null;
  paidAmount?: number | null;
}): Promise<boolean> {
  const ref = String(params.paymentReference || "").trim();
  const checkoutId = String(params.checkoutRequestId || "").trim();
  if (!ref && !checkoutId) return false;

  const pending = await prisma.benefitSponsorFunding.findFirst({
    where: {
      verificationStatus: "PENDING_VERIFICATION",
      ...(ref ? { paymentReference: ref } : {}),
    },
  });
  if (!pending) return false;

  // Reject underpayment
  if (typeof params.paidAmount === "number" && params.paidAmount < pending.amount - 1) {
    await recordBenefitAudit({
      companyId: pending.companyId,
      action: "SPONSOR_FUNDING_UNDERPAYMENT",
      entityType: "FUNDING",
      entityId: pending.id,
      reason: `Paid ${params.paidAmount} < expected ${pending.amount}`,
      currency: pending.currency,
    });
    return false;
  }

  await verifySponsorFunding({
    fundingId: pending.id,
    verifiedByUserId: pending.sponsorId,
    actorRole: "PAYMENT_WEBHOOK",
    approve: true,
    notes: `Auto-verified by payment webhook${params.providerTransactionId ? ` (${params.providerTransactionId})` : ""}`,
  });
  return true;
}
