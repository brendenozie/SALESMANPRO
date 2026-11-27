"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.reserveCheckoutBenefits = reserveCheckoutBenefits;
exports.attachReservationToOrder = attachReservationToOrder;
exports.commitBenefitReservation = commitBenefitReservation;
exports.releaseOrRefundBenefitReservation = releaseOrRefundBenefitReservation;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const offers_service_1 = require("@/lib/digital-products/offers-service");
const auditService_1 = require("./auditService");
const fundingService_1 = require("./fundingService");
const notificationBridge_1 = require("./notificationBridge");
const pricingEngine_1 = require("./pricingEngine");
const types_1 = require("./types");
const DEFAULT_RESERVATION_TTL_MINUTES = 30;
function readMeta(reservation) {
    return (reservation?.metadata || {});
}
async function reserveCheckoutBenefits(input) {
    const cleanKey = String(input.idempotencyKey || "").trim();
    if (!cleanKey)
        throw new Error("idempotencyKey is required for benefit reservation.");
    const existing = await prismadb_1.default.benefitReservation.findUnique({ where: { idempotencyKey: cleanKey } });
    if (existing && (existing.status === "RESERVED" || existing.status === "COMMITTED")) {
        const meta = readMeta(existing);
        if (meta.breakdown) {
            return { reservation: existing, breakdown: meta.breakdown, reusedExisting: true };
        }
    }
    const cart = (0, pricingEngine_1.toCartRequest)(input);
    const breakdown = await (0, pricingEngine_1.evaluateCartBenefits)(cart);
    if (breakdown.appliedBenefits.length === 0) {
        return { reservation: null, breakdown, reusedExisting: false };
    }
    const primaryLine = cart.lines.find((l) => (0, types_1.isObjectId)(l.resourceId));
    if (!primaryLine?.resourceId) {
        throw new Error("A valid resource identifier is required to reserve a benefit.");
    }
    const appliedCoupon = breakdown.appliedBenefits.find((b) => b.source === "COUPON");
    const appliedLegacy = breakdown.appliedBenefits.find((b) => b.source === "LEGACY_PROMO");
    const appliedAward = breakdown.appliedBenefits.find((b) => b.source === "AWARD");
    const rollbacks = [];
    try {
        // (a) coupon slot — conditional increment guarantees the cap under concurrency
        if (appliedCoupon) {
            const coupon = await prismadb_1.default.benefitCoupon.findUnique({ where: { id: appliedCoupon.id } });
            if (!coupon || coupon.status !== "ACTIVE")
                throw new Error("This coupon is no longer active.");
            const guardWhere = { id: coupon.id, status: "ACTIVE" };
            if (coupon.maxTotalRedemptions && coupon.maxTotalRedemptions > 0) {
                guardWhere.currentRedemptions = { lt: coupon.maxTotalRedemptions };
            }
            const updated = await prismadb_1.default.benefitCoupon.updateMany({
                where: guardWhere,
                data: { currentRedemptions: { increment: 1 } },
            });
            if (updated.count === 0)
                throw new Error("This coupon has reached its redemption limit.");
            rollbacks.push(async () => {
                await prismadb_1.default.benefitCoupon.updateMany({
                    where: { id: coupon.id, currentRedemptions: { gt: 0 } },
                    data: { currentRedemptions: { decrement: 1 } },
                });
            });
            if (coupon.maxTotalRedemptions && coupon.currentRedemptions + 1 >= coupon.maxTotalRedemptions) {
                await prismadb_1.default.benefitCoupon.updateMany({ where: { id: coupon.id, status: "ACTIVE" }, data: { status: "EXHAUSTED" } });
            }
        }
        // (b) award balance — optimistic guard on current balances
        if (appliedAward && breakdown.awardAmount > 0) {
            const award = await prismadb_1.default.benefitAward.findUnique({ where: { id: appliedAward.id } });
            if (!award || !["ISSUED", "PARTIALLY_REDEEMED"].includes(award.status)) {
                throw new Error("This grant or scholarship award is no longer available.");
            }
            const available = (0, types_1.roundMoney)(award.awardedAmount - award.reservedAmount - award.utilizedAmount);
            if (available < breakdown.awardAmount)
                throw new Error("Insufficient remaining balance on this award.");
            const guard = await prismadb_1.default.benefitAward.updateMany({
                where: { id: award.id, reservedAmount: award.reservedAmount, utilizedAmount: award.utilizedAmount },
                data: { reservedAmount: { increment: breakdown.awardAmount }, status: "RESERVED" },
            });
            if (guard.count === 0)
                throw new Error("Award balance changed concurrently. Please retry.");
            rollbacks.push(async () => {
                await prismadb_1.default.benefitAward.update({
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
            if (!(0, fundingService_1.isSponsorFundedMode)(alloc.fundingMode) || alloc.amount <= 0)
                continue;
            const lock = await (0, fundingService_1.lockProgrammeFunding)({ programmeId: alloc.programmeId, amount: alloc.amount, bucket: "RESERVED" });
            if (!lock.ok)
                throw new Error(lock.message);
            rollbacks.push(async () => {
                await (0, fundingService_1.releaseProgrammeFunding)({ programmeId: alloc.programmeId, amount: alloc.amount, fromBucket: "RESERVED" });
            });
        }
        const ttlMs = (input.ttlMinutes || DEFAULT_RESERVATION_TTL_MINUTES) * 60_000;
        const meta = {
            breakdown,
            programmeAllocations: breakdown.programmeAllocations,
            awardAmount: breakdown.awardAmount,
            legacyPromoId: appliedLegacy?.id || null,
        };
        const data = {
            companyId: (0, types_1.isObjectId)(cart.companyId) ? cart.companyId : undefined,
            programmeId: breakdown.programmeAllocations[0]?.programmeId || appliedAward?.programmeId || appliedCoupon?.programmeId || undefined,
            couponId: appliedCoupon?.id || undefined,
            awardId: appliedAward?.id || undefined,
            userId: (0, types_1.isObjectId)(cart.userId) ? cart.userId : undefined,
            beneficiaryEmail: (0, types_1.normalizeEmail)(cart.beneficiaryEmail) || "guest@ghuba.local",
            resourceType: primaryLine.resourceType,
            resourceId: primaryLine.resourceId,
            orderId: (0, types_1.isObjectId)(input.orderId) ? input.orderId : undefined,
            originalPrice: breakdown.originalPrice,
            promotionalDiscount: breakdown.promotionalDiscount,
            couponDiscount: breakdown.couponDiscount,
            grantContribution: breakdown.grantContribution,
            finalPayableAmount: breakdown.finalPayableAmount,
            currency: breakdown.currency,
            status: "RESERVED",
            expiresAt: new Date(Date.now() + ttlMs),
            committedAt: null,
            releasedAt: null,
            releaseReason: null,
            metadata: meta,
        };
        // A previously released/expired reservation with the same key is re-armed rather than duplicated
        const reservation = existing
            ? await prismadb_1.default.benefitReservation.update({ where: { id: existing.id }, data })
            : await prismadb_1.default.benefitReservation.create({ data: { idempotencyKey: cleanKey, ...data } });
        await (0, auditService_1.recordBenefitAudit)({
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
    }
    catch (error) {
        for (const rollback of rollbacks.reverse()) {
            try {
                await rollback();
            }
            catch (rbErr) {
                console.error("[BenefitReservation] Rollback failed:", rbErr);
            }
        }
        throw error;
    }
}
async function findReservation(params) {
    if ((0, types_1.isObjectId)(params.reservationId)) {
        return prismadb_1.default.benefitReservation.findUnique({ where: { id: params.reservationId } });
    }
    if ((0, types_1.isObjectId)(params.orderId)) {
        return prismadb_1.default.benefitReservation.findFirst({ where: { orderId: params.orderId }, orderBy: { createdAt: "desc" } });
    }
    return null;
}
/** Links a reservation to the order created for it (called right after order creation). */
async function attachReservationToOrder(reservationId, orderId) {
    if (!(0, types_1.isObjectId)(reservationId) || !(0, types_1.isObjectId)(orderId))
        return;
    await prismadb_1.default.benefitReservation.updateMany({
        where: { id: reservationId, orderId: null },
        data: { orderId },
    });
}
async function commitBenefitReservation(params) {
    const reservation = await findReservation(params);
    if (!reservation)
        return null;
    if (reservation.status === "COMMITTED")
        return reservation;
    if (reservation.status !== "RESERVED") {
        // Reservation expired before payment arrived: the payment is still honoured by the
        // order flow, but the benefit is flagged for reconciliation instead of silently re-locked.
        await (0, auditService_1.recordBenefitAudit)({
            companyId: reservation.companyId,
            action: "BENEFIT_COMMIT_AFTER_RELEASE",
            entityType: "RESERVATION",
            entityId: reservation.id,
            reason: `Payment verified while reservation was ${reservation.status}; requires reconciliation.`,
        });
        return reservation;
    }
    const guard = await prismadb_1.default.benefitReservation.updateMany({
        where: { id: reservation.id, status: "RESERVED" },
        data: {
            status: "COMMITTED",
            committedAt: new Date(),
            ...((0, types_1.isObjectId)(params.orderId) ? { orderId: params.orderId } : {}),
        },
    });
    if (guard.count === 0)
        return prismadb_1.default.benefitReservation.findUnique({ where: { id: reservation.id } });
    const meta = readMeta(reservation);
    const awardAmount = (0, types_1.roundMoney)(meta.awardAmount || 0);
    if (reservation.awardId && awardAmount > 0) {
        const award = await prismadb_1.default.benefitAward.findUnique({ where: { id: reservation.awardId } });
        if (award) {
            const decReserved = Math.min(award.reservedAmount, awardAmount);
            const nextUtilized = (0, types_1.roundMoney)(award.utilizedAmount + awardAmount);
            await prismadb_1.default.benefitAward.update({
                where: { id: award.id },
                data: {
                    reservedAmount: { decrement: decReserved },
                    utilizedAmount: { increment: awardAmount },
                    status: nextUtilized >= award.awardedAmount ? "REDEEMED" : "PARTIALLY_REDEEMED",
                },
            });
            // Award funds were committed when the application was approved
            await (0, fundingService_1.utilizeProgrammeFunding)({ programmeId: award.programmeId, amount: awardAmount, fromBucket: "COMMITTED" });
        }
    }
    for (const alloc of meta.programmeAllocations || []) {
        if ((0, fundingService_1.isSponsorFundedMode)(alloc.fundingMode)) {
            await (0, fundingService_1.utilizeProgrammeFunding)({ programmeId: alloc.programmeId, amount: alloc.amount, fromBucket: "RESERVED" });
        }
        await prismadb_1.default.benefitProgramme.update({
            where: { id: alloc.programmeId },
            data: { currentBeneficiaries: { increment: 1 } },
        }).catch(() => undefined);
    }
    if ((0, types_1.isObjectId)(meta.legacyPromoId)) {
        await (0, offers_service_1.recordPromoCodeRedemption)({
            promoId: meta.legacyPromoId,
            customerEmail: reservation.beneficiaryEmail,
            customerUserId: reservation.userId,
            orderId: params.orderId || reservation.orderId,
            targetType: reservation.resourceType,
            targetId: reservation.resourceId,
        }).catch((e) => console.warn("[BenefitReservation] Legacy promo redemption record failed:", e));
    }
    await (0, auditService_1.recordBenefitAudit)({
        companyId: reservation.companyId,
        actorUserId: params.actorUserId || reservation.userId,
        action: "BENEFIT_RESERVATION_COMMITTED",
        entityType: "RESERVATION",
        entityId: reservation.id,
        beforeState: { status: "RESERVED" },
        afterState: { status: "COMMITTED", orderId: params.orderId || reservation.orderId },
        amountDelta: -(0, types_1.roundMoney)(reservation.promotionalDiscount + reservation.couponDiscount + reservation.grantContribution),
        currency: reservation.currency,
    });
    if (reservation.userId && reservation.grantContribution > 0) {
        const sponsorProgramme = reservation.programmeId
            ? await prismadb_1.default.benefitProgramme.findUnique({
                where: { id: reservation.programmeId },
                select: { name: true, createdByUserId: true, sponsor: { select: { ownerUserId: true } } },
            })
            : null;
        await (0, notificationBridge_1.notifyBenefitEvent)({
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
    return prismadb_1.default.benefitReservation.findUnique({ where: { id: reservation.id } });
}
async function releaseOrRefundBenefitReservation(params) {
    const reservation = await findReservation(params);
    if (!reservation)
        return null;
    const expectedCurrent = params.mode === "REFUND" ? "COMMITTED" : "RESERVED";
    const nextStatus = params.mode === "REFUND" ? "REFUNDED" : params.mode === "EXPIRE" ? "EXPIRED" : "RELEASED";
    if (reservation.status !== expectedCurrent)
        return reservation;
    const guard = await prismadb_1.default.benefitReservation.updateMany({
        where: { id: reservation.id, status: expectedCurrent },
        data: { status: nextStatus, releasedAt: new Date(), releaseReason: params.reason || params.mode },
    });
    if (guard.count === 0)
        return null;
    const meta = readMeta(reservation);
    if (reservation.couponId) {
        const coupon = await prismadb_1.default.benefitCoupon.findUnique({ where: { id: reservation.couponId } });
        if (coupon && coupon.currentRedemptions > 0) {
            const stillValid = !coupon.expiresAt || new Date() <= new Date(coupon.expiresAt);
            await prismadb_1.default.benefitCoupon.update({
                where: { id: coupon.id },
                data: {
                    currentRedemptions: { decrement: 1 },
                    ...(coupon.status === "EXHAUSTED" && stillValid ? { status: "ACTIVE" } : {}),
                },
            });
        }
    }
    const awardAmount = (0, types_1.roundMoney)(meta.awardAmount || 0);
    if (reservation.awardId && awardAmount > 0) {
        const award = await prismadb_1.default.benefitAward.findUnique({ where: { id: reservation.awardId } });
        if (award) {
            if (params.mode === "REFUND") {
                const dec = Math.min(award.utilizedAmount, awardAmount);
                await prismadb_1.default.benefitAward.update({
                    where: { id: award.id },
                    data: { utilizedAmount: { decrement: dec }, status: award.utilizedAmount - dec > 0 ? "PARTIALLY_REDEEMED" : "ISSUED" },
                });
                // Money returns from UTILIZED back to the award's COMMITTED earmark (award stays usable)
                await prismadb_1.default.benefitProgramme.update({
                    where: { id: award.programmeId },
                    data: { fundingUtilized: { decrement: dec }, fundingCommitted: { increment: dec } },
                }).catch(() => undefined);
            }
            else {
                const dec = Math.min(award.reservedAmount, awardAmount);
                await prismadb_1.default.benefitAward.update({
                    where: { id: award.id },
                    data: { reservedAmount: { decrement: dec }, status: award.utilizedAmount > 0 ? "PARTIALLY_REDEEMED" : "ISSUED" },
                });
            }
        }
    }
    for (const alloc of meta.programmeAllocations || []) {
        if ((0, fundingService_1.isSponsorFundedMode)(alloc.fundingMode)) {
            await (0, fundingService_1.releaseProgrammeFunding)({
                programmeId: alloc.programmeId,
                amount: alloc.amount,
                fromBucket: params.mode === "REFUND" ? "UTILIZED" : "RESERVED",
            });
        }
        if (params.mode === "REFUND") {
            await prismadb_1.default.benefitProgramme.updateMany({
                where: { id: alloc.programmeId, currentBeneficiaries: { gt: 0 } },
                data: { currentBeneficiaries: { decrement: 1 } },
            });
        }
    }
    await (0, auditService_1.recordBenefitAudit)({
        companyId: reservation.companyId,
        actorUserId: params.actorUserId,
        action: `BENEFIT_RESERVATION_${nextStatus}`,
        entityType: "RESERVATION",
        entityId: reservation.id,
        beforeState: { status: expectedCurrent },
        afterState: { status: nextStatus },
        reason: params.reason || undefined,
        amountDelta: (0, types_1.roundMoney)(reservation.promotionalDiscount + reservation.couponDiscount + reservation.grantContribution),
        currency: reservation.currency,
    });
    return prismadb_1.default.benefitReservation.findUnique({ where: { id: reservation.id } });
}
