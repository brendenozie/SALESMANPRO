/**
 * app/api/super-admin/benefits/overview/route.ts
 *
 * Global governance & analytics overview for /super-admin/benefits.
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { roundMoney } from "@/lib/benefits/types";

export const GET = withApiHandler(
  async () => {
    const now = new Date();
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [
      programmes,
      activeCoupons,
      totalAwards,
      totalRedemptions,
      sponsoredEnrollments,
      marketplaceEntitlements,
      pendingApplications,
      pendingFundings,
      sponsors,
      recentAudits,
    ] = await Promise.all([
      prisma.benefitProgramme.findMany({
        select: {
          id: true,
          name: true,
          benefitType: true,
          status: true,
          fundingMode: true,
          totalFundingAllocated: true,
          fundingReserved: true,
          fundingCommitted: true,
          fundingUtilized: true,
          expiresAt: true,
        },
      }),
      prisma.benefitCoupon.count({ where: { status: "ACTIVE" } }),
      prisma.benefitAward.count(),
      prisma.benefitReservation.count({ where: { status: "COMMITTED" } }),
      prisma.benefitEntitlement.count({
        where: { resourceType: { in: ["COURSE", "CLASS"] }, status: { in: ["ACTIVE", "COMPLETED"] } },
      }),
      prisma.benefitEntitlement.count({
        where: {
          resourceType: { in: ["PRODUCT", "MARKETPLACE_LISTING", "SERVICE", "DIGITAL_PRODUCT", "EVENT_TICKET", "RENTAL"] },
          status: { in: ["ACTIVE", "COMPLETED"] },
        },
      }),
      prisma.benefitApplication.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      prisma.benefitSponsorFunding.findMany({
        where: { verificationStatus: "PENDING_VERIFICATION" },
        include: {
          sponsor: { select: { id: true, name: true, sponsorType: true } },
          programme: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.benefitSponsor.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.benefitAuditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    const activeProgrammes = programmes.filter((p) =>
      ["ACTIVE", "PUBLISHED", "APPLICATIONS_OPEN"].includes(p.status)
    ).length;
    const expiringProgrammes = programmes.filter(
      (p) =>
        p.expiresAt &&
        new Date(p.expiresAt) > now &&
        new Date(p.expiresAt) <= soon &&
        ["ACTIVE", "PUBLISHED", "APPLICATIONS_OPEN"].includes(p.status)
    ).length;

    const totalFundingAllocated = roundMoney(programmes.reduce((s, p) => s + (p.totalFundingAllocated || 0), 0));
    const totalFundingCommitted = roundMoney(programmes.reduce((s, p) => s + (p.fundingCommitted || 0), 0));
    const totalFundingUtilized = roundMoney(programmes.reduce((s, p) => s + (p.fundingUtilized || 0), 0));

    return formatResponse(
      true,
      {
        kpis: {
          activeProgrammes,
          totalProgrammes: programmes.length,
          totalAwardsIssued: totalAwards,
          totalFundingAllocated,
          totalFundingCommitted,
          totalFundingUtilized,
          activeCoupons,
          totalRedemptions,
          sponsoredEnrollments,
          marketplaceEntitlements,
          pendingApplications,
          pendingFundingCount: pendingFundings.length,
          expiringProgrammes,
        },
        pendingFundings,
        sponsors,
        recentAudits,
      },
      "Super Admin benefits overview retrieved",
      200
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"],
  }
);
