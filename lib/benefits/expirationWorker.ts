/**
 * lib/benefits/expirationWorker.ts
 *
 * Automated background sweep for:
 *   1. Releasing expired BenefitReservations (restoring coupon slots & programme/award funds)
 *   2. Marking expired BenefitProgrammes, BenefitCoupons, and BenefitAwards as EXPIRED
 *
 * Designed to be called from workers/cron-worker.ts or a secured cron route.
 */

import prisma from "@/server/db/prismadb";
import { releaseOrRefundBenefitReservation } from "./reservationService";

export interface BenefitExpirationSweepResult {
  releasedReservations: number;
  expiredProgrammes: number;
  expiredCoupons: number;
  expiredAwards: number;
}

export async function runBenefitExpirationSweep(now = new Date()): Promise<BenefitExpirationSweepResult> {
  let releasedReservations = 0;

  // 1. Release expired RESERVED reservations
  const expiredRes = await prisma.benefitReservation.findMany({
    where: {
      status: "RESERVED",
      expiresAt: { lt: now },
    },
    select: { id: true },
    take: 100,
  });

  for (const res of expiredRes) {
    try {
      const released = await releaseOrRefundBenefitReservation({
        reservationId: res.id,
        mode: "EXPIRE",
        reason: "Reservation TTL expired before payment completion",
      });
      if (released) releasedReservations++;
    } catch (err) {
      console.error(`[BenefitExpirationSweep] Failed to release reservation ${res.id}:`, err);
    }
  }

  // 2. Expire programmes past expiresAt or endsAt
  const expProgs = await prisma.benefitProgramme.updateMany({
    where: {
      status: { in: ["ACTIVE", "PUBLISHED", "APPLICATIONS_OPEN"] },
      expiresAt: { lt: now },
    },
    data: { status: "EXPIRED" },
  });

  // 3. Expire coupons past expiresAt
  const expCoupons = await prisma.benefitCoupon.updateMany({
    where: {
      status: { in: ["ACTIVE", "PAUSED"] },
      expiresAt: { lt: now },
    },
    data: { status: "EXPIRED" },
  });

  // 4. Expire unused/partially redeemed awards past expiresAt
  const expAwards = await prisma.benefitAward.updateMany({
    where: {
      status: { in: ["ISSUED", "PARTIALLY_REDEEMED"] },
      expiresAt: { lt: now },
    },
    data: { status: "EXPIRED" },
  });

  return {
    releasedReservations,
    expiredProgrammes: expProgs.count,
    expiredCoupons: expCoupons.count,
    expiredAwards: expAwards.count,
  };
}
