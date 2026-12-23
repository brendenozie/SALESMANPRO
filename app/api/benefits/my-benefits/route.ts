/**
 * app/api/benefits/my-benefits/route.ts
 *
 * Consumer "My Benefits & Access" hub API.
 * Returns:
 *   - User's approved BenefitAwards (with remaining balances & award codes)
 *   - User's BenefitApplications (pending, approved, rejected)
 *   - User's active BenefitEntitlements (marketplace, digital, courses, classes)
 *   - User's CourseEnrollments
 *   - Available public Grants, Scholarships & Offers they can discover
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { computeRemainingProgrammeFunding, isSponsorFundedMode } from "@/lib/benefits/fundingService";
import { normalizeEmail, roundMoney } from "@/lib/benefits/types";

export const GET = withApiHandler(
  async (_request: Request, context: any) => {
    const user = context.user;
    const userId = user.id;
    const email = normalizeEmail(user.email);
    const now = new Date();

    const [awards, applications, entitlements, enrollments, availableProgrammes] = await Promise.all([
      prisma.benefitAward.findMany({
        where: {
          OR: [{ beneficiaryUserId: userId }, ...(email ? [{ beneficiaryEmail: email }] : [])],
        },
        include: {
          programme: {
            select: {
              id: true,
              name: true,
              benefitType: true,
              mechanism: true,
              category: true,
              sponsor: { select: { id: true, name: true, logoUrl: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.benefitApplication.findMany({
        where: { applicantUserId: userId },
        include: {
          programme: {
            select: {
              id: true,
              name: true,
              benefitType: true,
              category: true,
              currency: true,
              sponsor: { select: { id: true, name: true } },
            },
          },
          awards: { select: { id: true, awardCode: true, awardedAmount: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.benefitEntitlement.findMany({
        where: {
          OR: [{ userId }, ...(email ? [{ beneficiaryEmail: email }] : [])],
        },
        include: {
          programme: { select: { id: true, name: true, benefitType: true } },
          coupon: { select: { id: true, code: true, name: true } },
          award: { select: { id: true, awardCode: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.courseEnrollment.findMany({
        where: { userId },
        include: {
          course: {
            select: {
              id: true,
              title: true,
              imageUrl: true,
              price: true,
              companyId: true,
              company: { select: { slug: true, name: true } },
            },
          },
        },
        orderBy: { enrolledAt: "desc" },
        take: 30,
      }),
      prisma.benefitProgramme.findMany({
        where: {
          isPublicDirectory: true,
          status: { in: ["ACTIVE", "PUBLISHED", "APPLICATIONS_OPEN"] },
          OR: [{ expiresAt: { isSet: false } }, { expiresAt: null }, { expiresAt: { gt: now } }],
        },
        include: {
          sponsor: { select: { id: true, name: true, sponsorType: true, isVerified: true } },
        },
        orderBy: [{ featuredOnGhuba: "desc" }, { createdAt: "desc" }],
        take: 20,
      }),
    ]);

    const enrichedAwards = awards.map((a) => ({
      ...a,
      remainingBalance: roundMoney(Math.max(0, a.awardedAmount - a.reservedAmount - a.utilizedAmount)),
    }));

    const totalRemainingGrantBalance = roundMoney(
      enrichedAwards
        .filter((a) => ["ISSUED", "PARTIALLY_REDEEMED"].includes(a.status) && (!a.expiresAt || new Date(a.expiresAt) > now))
        .reduce((sum, a) => sum + a.remainingBalance, 0)
    );

    const expiringSoon = enrichedAwards.filter((a) => {
      if (!a.expiresAt || !["ISSUED", "PARTIALLY_REDEEMED"].includes(a.status)) return false;
      const ms = new Date(a.expiresAt).getTime() - now.getTime();
      return ms > 0 && ms <= 7 * 24 * 60 * 60 * 1000;
    });

    const enrichedOpportunities = availableProgrammes.map((p) => ({
      ...p,
      remainingFunding: isSponsorFundedMode(p.fundingMode) ? computeRemainingProgrammeFunding(p) : null,
    }));

    return formatResponse(
      true,
      {
        summary: {
          totalRemainingGrantBalance,
          activeAwardsCount: enrichedAwards.filter((a) => ["ISSUED", "PARTIALLY_REDEEMED"].includes(a.status)).length,
          pendingApplicationsCount: applications.filter((a) => ["SUBMITTED", "UNDER_REVIEW"].includes(a.status)).length,
          activeEntitlementsCount: entitlements.filter((e) => ["ACTIVE", "COMPLETED"].includes(e.status)).length,
          enrolledCoursesCount: enrollments.length,
          expiringSoonCount: expiringSoon.length,
        },
        awards: enrichedAwards,
        applications,
        entitlements,
        enrollments,
        expiringSoon,
        opportunities: enrichedOpportunities,
      },
      "Beneficiary benefits and access retrieved",
      200
    );
  },
  { requireAuth: true, requireTenant: false }
);
