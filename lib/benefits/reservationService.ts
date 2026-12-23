/**
 * lib/benefits/reservationService.ts
 *
 * Atomic benefit reservation → commit → release / refund lifecycle.
 *
 *   reserve  : re-evaluates pricing on the server, then atomically locks
 *              (a) one coupon redemption slot (conditional increment),
 *              (b) the award balance (optimistic concurrency guard),
 *              (c) every sponsor-funded programme allocation (verified pool guard).
 *              Any failure rolls back all locks acquired so far.
 *   commit   : on verified payment (or verified zero-payment). Idempotent.
 *   release  : payment failed / cancelled / reservation TTL expired.
 *   refund   : committed benefit reversed after a refund.
 */

import prisma from "@/server/db/prismadb";
import { recordPromoCodeRedemption } from "@/lib/digital-products/offers-service";
import { recordBenefitAudit } from "./auditService";
import { lockProgrammeFunding, releaseProgrammeFunding, utilizeProgrammeFunding, isSponsorFundedMode } from "./fundingService";
import { notifyBenefitEvent } from "./notificationBridge";
import { CartBenefitsRequest, evaluateCartBenefits, EvaluateBenefitsRequest, toCartRequest } from "./pricingEngine";
import { BenefitPricingBreakdown, isObjectId, normalizeEmail, ProgrammeAllocation, roundMoney } from "./types";
import { isUnset } from "@/lib/isUnset";

const DEFAULT_RESERVATION_TTL_MINUTES = 30;

export type ReserveBenefitInput = (EvaluateBenefitsRequest | CartBenefitsRequest) & {
  idempotencyKey: string;
  orderId?: string | null;
  ttlMinutes?: number;
};

export interface ReserveBenefitResult {
  reservation: any | null;
  breakdown: BenefitPricingBreakdown;
  reusedExisting: boolean;
}

interface ReservationMeta {
  breakdown?: BenefitPricingBreakdown;
  programmeAllocations?: ProgrammeAllocation[];
  awardAmount?: number;
  legacyPromoId?: string | null;
}

function readMeta(reservation: any): ReservationMeta {
  return (reservation?.metadata || {}) as ReservationMeta;
}

export async function reserveCheckoutBenefits(input: ReserveBenefitInput): Promise<ReserveBenefitResult> {
  const cleanKey = String(input.idempotencyKey || "").trim();
  if (!cleanKey) throw new Error("idempotencyKey is required for benefit reservation.");

  const existing = await prisma.benefitReservation.findUnique({ where: { idempotencyKey: cleanKey } });
  if (existing && (existing.status === "RESERVED" || existing.status === "COMMITTED")) {
    const meta = readMeta(existing);
    if (meta.breakdown) {
      return { reservation: existing, breakdown: meta.breakdown, reusedExisting: true };
    }
  }

  const cart = toCartRequest(input);
  const breakdown = await evaluateCartBenefits(cart);
  if (breakdown.appliedBenefits.length === 0) {
    return { reservation: null, breakdown, reusedExisting: false };
  }

  const primaryLine = cart.lines.find((l) => isObjectId(l.resourceId));
  if (!primaryLine?.resourceId) {
    throw new Error("A valid resource identifier is required to reserve a benefit.");
  }

  const appliedCoupon = breakdown.appliedBenefits.find((b) => b.source === "COUPON");
  const appliedLegacy = breakdown.appliedBenefits.find((b) => b.source === "LEGACY_PROMO");
  const appliedAward = breakdown.appliedBenefits.find((b) => b.source === "AWARD");
  const rollbacks: Array<() => Promise<void>> = [];

  try {
    // (a) coupon slot — conditional increment guarantees the cap under concurrency
    if (appliedCoupon) {
      const coupon = await prisma.benefitCoupon.findUnique({ where: { id: appliedCoupon.id } });
      if (!coupon || coupon.status !== "ACTIVE") throw new Error("This coupon is no longer active.");

      const guardWhere: any = { id: coupon.id, status: "ACTIVE" };
      if (coupon.maxTotalRedemptions && coupon.maxTotalRedemptions > 0) {
        guardWhere.currentRedemptions = { lt: coupon.maxTotalRedemptions };
      }
      const updated = await prisma.benefitCoupon.updateMany({
        where: guardWhere,
        data: { currentRedemptions: { increment: 1 } },
      });
      if (updated.count === 0) throw new Error("This coupon has reached its redemption limit.");

      rollbacks.push(async () => {
        await prisma.benefitCoupon.updateMany({
          where: { id: coupon.id, currentRedemptions: { gt: 0 } },
          data: { currentRedemptions: { decrement: 1 } },
        });
      });

      if (coupon.maxTotalRedemptions && coupon.currentRedemptions + 1 >= coupon.maxTotalRedemptions) {
        await prisma.benefitCoupon.updateMany({ where: { id: coupon.id, status: "ACTIVE" }, data: { status: "EXHAUSTED" } });
      }
    }

    // (b) award balance — optimistic guard on current balances
    if (appliedAward && breakdown.awardAmount > 0) {
      const award = await prisma.benefitAward.findUnique({ where: { id: appliedAward.id } });
      if (!award || !["ISSUED", "PARTIALLY_REDEEMED"].includes(award.status)) {
        throw new Error("This grant or scholarship award is no longer available.");
      }
      const available = roundMoney(award.awardedAmount - award.reservedAmount - award.utilizedAmount);
      if (available < breakdown.awardAmount) throw new Error("Insufficient remaining balance on this award.");

      const guard = await prisma.benefitAward.updateMany({
        where: { id: award.id, reservedAmount: award.reservedAmount, utilizedAmount: award.utilizedAmount },
        data: { reservedAmount: { increment: breakdown.awardAmount }, status: "RESERVED" },
      });
      if (guard.count === 0) throw new Error("Award balance changed concurrently. Please retry.");

      rollbacks.push(async () => {
        await prisma.benefitAward.update({
          where: { id: award.id },
          data: {
            reservedAmount: { decrement: breakdown.awardAmount },
            status: award.utilizedAmount > 0 ? "PARTIALLY_REDEEMED" : "ISSUED",
          },
        });
      });
    }

    // (c) sponsor-funded programme pools
    for (const alloc of breakdown.programmeAllocations) {
      if (!isSponsorFundedMode(alloc.fundingMode) || alloc.amount <= 0) continue;
      const lock = await lockProgrammeFunding({ programmeId: alloc.programmeId, amount: alloc.amount, bucket: "RESERVED" });
      if (!lock.ok) throw new Error((lock as { ok: false; message: string }).message);
      rollbacks.push(async () => {
        await releaseProgrammeFunding({ programmeId: alloc.programmeId, amount: alloc.amount, fromBucket: "RESERVED" });
      });
    }

    const ttlMs = (input.ttlMinutes || DEFAULT_RESERVATION_TTL_MINUTES) * 60_000;
    const meta: ReservationMeta = {
      breakdown,
      programmeAllocations: breakdown.programmeAllocations,
      awardAmount: breakdown.awardAmount,
      legacyPromoId: appliedLegacy?.id || null,
    };

    const data = {
      companyId: isObjectId(cart.companyId) ? cart.companyId : undefined,
      programmeId: breakdown.programmeAllocations[0]?.programmeId || appliedAward?.programmeId || appliedCoupon?.programmeId || undefined,
      couponId: appliedCoupon?.id || undefined,
      awardId: appliedAward?.id || undefined,
      userId: isObjectId(cart.userId) ? cart.userId : undefined,
      beneficiaryEmail: normalizeEmail(cart.beneficiaryEmail) || "guest@ghuba.local",
      resourceType: primaryLine.resourceType,
      resourceId: primaryLine.resourceId,
      orderId: isObjectId(input.orderId) ? input.orderId : undefined,
      originalPrice: breakdown.originalPrice,
      promotionalDiscount: breakdown.promotionalDiscount,
      couponDiscount: breakdown.couponDiscount,
      grantContribution: breakdown.grantContribution,
      finalPayableAmount: breakdown.finalPayableAmount,
      currency: breakdown.currency,
      status: "RESERVED" as const,
      expiresAt: new Date(Date.now() + ttlMs),
      committedAt: null,
      releasedAt: null,
      releaseReason: null,
      metadata: meta as any,
    };

    // A previously released/expired reservation with the same key is re-armed rather than duplicated
    const reservation = existing
      ? await prisma.benefitReservation.update({ where: { id: existing.id }, data })
      : await prisma.benefitReservation.create({ data: { idempotencyKey: cleanKey, ...data } });

    await recordBenefitAudit({
      companyId: reservation.companyId,
      actorUserId: reservation.userId,
      action: "BENEFIT_RESERVATION_CREATED",
      entityType: "RESERVATION",
      entityId: reservation.id,
      afterState: {
        status: reservation.status,
        originalPrice: reservation.originalPrice,
        promotionalDiscount: reservation.promotionalDiscount,
        couponDiscount: reservation.couponDiscount,
        grantContribution: reservation.grantContribution,
        finalPayableAmount: reservation.finalPayableAmount,
      },
      amountDelta: -breakdown.totalBenefitValue,
      currency: reservation.currency,
    });

    return { reservation, breakdown, reusedExisting: false };
  } catch (error) {
    for (const rollback of rollbacks.reverse()) {
      try {
        await rollback();
      } catch (rbErr) {
        console.error("[BenefitReservation] Rollback failed:", rbErr);
      }
    }
    throw error;
  }
}

async function findReservation(params: { reservationId?: string | null; orderId?: string | null }) {
  if (isObjectId(params.reservationId)) {
    return prisma.benefitReservation.findUnique({ where: { id: params.reservationId } });
  }
  if (isObjectId(params.orderId)) {
    return prisma.benefitReservation.findFirst({ where: { orderId: params.orderId }, orderBy: { createdAt: "desc" } });
  }
  return null;
}

/** Links a reservation to the order created for it (called right after order creation). */
export async function attachReservationToOrder(reservationId: string, orderId: string) {
  if (!isObjectId(reservationId) || !isObjectId(orderId)) return;
  await prisma.benefitReservation.updateMany({
    where: { id: reservationId, AND: isUnset("orderId") },
    data: { orderId },
  });
}

export async function commitBenefitReservation(params: {
  reservationId?: string | null;
  orderId?: string | null;
  actorUserId?: string | null;
}) {
  const reservation = await findReservation(params);
  if (!reservation) return null;
  if (reservation.status === "COMMITTED") return reservation;
  if (reservation.status !== "RESERVED") {
    // Reservation expired before payment arrived: the payment is still honoured by the
    // order flow, but the benefit is flagged for reconciliation instead of silently re-locked.
    await recordBenefitAudit({
      companyId: reservation.companyId,
      action: "BENEFIT_COMMIT_AFTER_RELEASE",
      entityType: "RESERVATION",
      entityId: reservation.id,
      reason: `Payment verified while reservation was ${reservation.status}; requires reconciliation.`,
    });
    return reservation;
  }

  const guard = await prisma.benefitReservation.updateMany({
    where: { id: reservation.id, status: "RESERVED" },
    data: {
      status: "COMMITTED",
      committedAt: new Date(),
      ...(isObjectId(params.orderId) ? { orderId: params.orderId } : {}),
    },
  });
  if (guard.count === 0) return prisma.benefitReservation.findUnique({ where: { id: reservation.id } });

  const meta = readMeta(reservation);
  const awardAmount = roundMoney(meta.awardAmount || 0);

  if (reservation.awardId && awardAmount > 0) {
    const award = await prisma.benefitAward.findUnique({ where: { id: reservation.awardId } });
    if (award) {
      const decReserved = Math.min(award.reservedAmount, awardAmount);
      const nextUtilized = roundMoney(award.utilizedAmount + awardAmount);
      await prisma.benefitAward.update({
        where: { id: award.id },
        data: {
          reservedAmount: { decrement: decReserved },
          utilizedAmount: { increment: awardAmount },
          status: nextUtilized >= award.awardedAmount ? "REDEEMED" : "PARTIALLY_REDEEMED",
        },
      });
      // Award funds were committed when the application was approved
      await utilizeProgrammeFunding({ programmeId: award.programmeId, amount: awardAmount, fromBucket: "COMMITTED" });
    }
  }

  for (const alloc of meta.programmeAllocations || []) {
    if (isSponsorFundedMode(alloc.fundingMode)) {
      await utilizeProgrammeFunding({ programmeId: alloc.programmeId, amount: alloc.amount, fromBucket: "RESERVED" });
    }
    await prisma.benefitProgramme.update({
      where: { id: alloc.programmeId },
      data: { currentBeneficiaries: { increment: 1 } },
    }).catch(() => undefined);
  }

  if (isObjectId(meta.legacyPromoId)) {
    await recordPromoCodeRedemption({
      promoId: meta.legacyPromoId,
      customerEmail: reservation.beneficiaryEmail,
      customerUserId: reservation.userId,
      orderId: params.orderId || reservation.orderId,
      targetType: reservation.resourceType,
      targetId: reservation.resourceId,
    }).catch((e) => console.warn("[BenefitReservation] Legacy promo redemption record failed:", e));
  }

  await recordBenefitAudit({
    companyId: reservation.companyId,
    actorUserId: params.actorUserId || reservation.userId,
    action: "BENEFIT_RESERVATION_COMMITTED",
    entityType: "RESERVATION",
    entityId: reservation.id,
    beforeState: { status: "RESERVED" },
    afterState: { status: "COMMITTED", orderId: params.orderId || reservation.orderId },
    amountDelta: -roundMoney(reservation.promotionalDiscount + reservation.couponDiscount + reservation.grantContribution),
    currency: reservation.currency,
  });

  if (reservation.userId && reservation.grantContribution > 0) {
    const sponsorProgramme = reservation.programmeId
      ? await prisma.benefitProgramme.findUnique({
          where: { id: reservation.programmeId },
          select: { name: true, createdByUserId: true, sponsor: { select: { ownerUserId: true } } },
        })
      : null;
    await notifyBenefitEvent({
      eventType: "BENEFIT_REDEEMED",
      companyId: reservation.companyId,
      recipientUserId: reservation.userId,
      sponsorOwnerUserId: sponsorProgramme?.sponsor?.ownerUserId || null,
      programmeName: sponsorProgramme?.name || "Sponsored benefit",
      entityId: reservation.id,
      amount: reservation.grantContribution,
      currency: reservation.currency,
    });
  }

  return prisma.benefitReservation.findUnique({ where: { id: reservation.id } });
}

export async function releaseOrRefundBenefitReservation(params: {
  reservationId?: string | null;
  orderId?: string | null;
  mode: "RELEASE" | "EXPIRE" | "REFUND";
  reason?: string | null;
  actorUserId?: string | null;
}) {
  const reservation = await findReservation(params);
  if (!reservation) return null;

  const expectedCurrent = params.mode === "REFUND" ? "COMMITTED" : "RESERVED";
  const nextStatus = params.mode === "REFUND" ? "REFUNDED" : params.mode === "EXPIRE" ? "EXPIRED" : "RELEASED";
  if (reservation.status !== expectedCurrent) return reservation;

  const guard = await prisma.benefitReservation.updateMany({
    where: { id: reservation.id, status: expectedCurrent },
    data: { status: nextStatus, releasedAt: new Date(), releaseReason: params.reason || params.mode },
  });
  if (guard.count === 0) return null;

  const meta = readMeta(reservation);

  if (reservation.couponId) {
    const coupon = await prisma.benefitCoupon.findUnique({ where: { id: reservation.couponId } });
    if (coupon && coupon.currentRedemptions > 0) {
      const stillValid = !coupon.expiresAt || new Date() <= new Date(coupon.expiresAt);
      await prisma.benefitCoupon.update({
        where: { id: coupon.id },
        data: {
          currentRedemptions: { decrement: 1 },
          ...(coupon.status === "EXHAUSTED" && stillValid ? { status: "ACTIVE" } : {}),
        },
      });
    }
  }

  const awardAmount = roundMoney(meta.awardAmount || 0);
  if (reservation.awardId && awardAmount > 0) {
    const award = await prisma.benefitAward.findUnique({ where: { id: reservation.awardId } });
    if (award) {
      if (params.mode === "REFUND") {
        const dec = Math.min(award.utilizedAmount, awardAmount);
        await prisma.benefitAward.update({
          where: { id: award.id },
          data: { utilizedAmount: { decrement: dec }, status: award.utilizedAmount - dec > 0 ? "PARTIALLY_REDEEMED" : "ISSUED" },
        });
        // Money returns from UTILIZED back to the award's COMMITTED earmark (award stays usable)
        await prisma.benefitProgramme.update({
          where: { id: award.programmeId },
          data: { fundingUtilized: { decrement: dec }, fundingCommitted: { increment: dec } },
        }).catch(() => undefined);
      } else {
        const dec = Math.min(award.reservedAmount, awardAmount);
        await prisma.benefitAward.update({
          where: { id: award.id },
          data: { reservedAmount: { decrement: dec }, status: award.utilizedAmount > 0 ? "PARTIALLY_REDEEMED" : "ISSUED" },
        });
      }
    }
  }

  for (const alloc of meta.programmeAllocations || []) {
    if (isSponsorFundedMode(alloc.fundingMode)) {
      await releaseProgrammeFunding({
        programmeId: alloc.programmeId,
        amount: alloc.amount,
        fromBucket: params.mode === "REFUND" ? "UTILIZED" : "RESERVED",
      });
    }
    if (params.mode === "REFUND") {
      await prisma.benefitProgramme.updateMany({
        where: { id: alloc.programmeId, currentBeneficiaries: { gt: 0 } },
        data: { currentBeneficiaries: { decrement: 1 } },
      });
    }
  }

  await recordBenefitAudit({
    companyId: reservation.companyId,
    actorUserId: params.actorUserId,
    action: `BENEFIT_RESERVATION_${nextStatus}`,
    entityType: "RESERVATION",
    entityId: reservation.id,
    beforeState: { status: expectedCurrent },
    afterState: { status: nextStatus },
    reason: params.reason || undefined,
    amountDelta: roundMoney(reservation.promotionalDiscount + reservation.couponDiscount + reservation.grantContribution),
    currency: reservation.currency,
  });

  return prisma.benefitReservation.findUnique({ where: { id: reservation.id } });
}
