/**
 * app/api/benefits/sponsors/[id]/report/route.ts
 *
 * Sponsor impact & financial summary report.
 * Privacy-preserving: exposes programme metrics, aggregate beneficiary counts,
 * redemptions, and funding statements WITHOUT exposing unrelated user PII.
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { computeRemainingProgrammeFunding, computeRemainingSponsorFunding } from "@/lib/benefits/fundingService";
import { isObjectId } from "@/lib/benefits/types";

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const GET = withApiHandler(
  async (_request: Request, context: any) => {
    const sponsorId = context?.params?.id;
    if (!isObjectId(sponsorId)) {
      return formatResponse(false, null, "Invalid sponsor ID", 400);
    }

    const sponsor = await prisma.benefitSponsor.findUnique({ where: { id: sponsorId } });
    if (!sponsor) return formatResponse(false, null, "Sponsor not found", 404);

    if (!isGlobalAdmin(context.user.role) && sponsor.ownerUserId !== context.user.id) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const programmes = await prisma.benefitProgramme.findMany({
      where: { sponsorId },
      include: {
        _count: { select: { applications: true, awards: true, entitlements: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const programmeIds = programmes.map((p) => p.id);

    const [pendingApplications, approvedAwards, redemptions, courseEntitlements, marketplaceEntitlements, fundings] =
      await Promise.all([
        prisma.benefitApplication.count({
          where: { programmeId: { in: programmeIds }, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
        }),
        prisma.benefitAward.count({
          where: { sponsorId, status: { in: ["ISSUED", "RESERVED", "PARTIALLY_REDEEMED", "REDEEMED"] } },
        }),
        prisma.benefitEntitlement.findMany({
          where: { programmeId: { in: programmeIds } },
          select: {
            id: true,
            resourceType: true,
            grantSource: true,
            status: true,
            originalPrice: true,
            sponsoredAmount: true,
            paidAmount: true,
            currency: true,
            activatedAt: true,
            programme: { select: { id: true, name: true, benefitType: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        prisma.benefitEntitlement.count({
          where: { programmeId: { in: programmeIds }, resourceType: { in: ["COURSE", "CLASS"] }, status: { in: ["ACTIVE", "COMPLETED"] } },
        }),
        prisma.benefitEntitlement.count({
          where: {
            programmeId: { in: programmeIds },
            resourceType: { in: ["PRODUCT", "MARKETPLACE_LISTING", "SERVICE", "DIGITAL_PRODUCT", "EVENT_TICKET", "RENTAL"] },
            status: { in: ["ACTIVE", "COMPLETED"] },
          },
        }),
        prisma.benefitSponsorFunding.findMany({
          where: { sponsorId },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
      ]);

    return formatResponse(
      true,
      {
        sponsor: {
          ...sponsor,
          remainingFunding: computeRemainingSponsorFunding(sponsor),
        },
        kpis: {
          totalAllocated: sponsor.totalAllocated,
          totalReserved: sponsor.totalReserved,
          totalCommitted: sponsor.totalCommitted,
          totalUtilized: sponsor.totalUtilized,
          totalRefunded: sponsor.totalRefunded,
          remainingFunding: computeRemainingSponsorFunding(sponsor),
          activeProgrammes: programmes.filter((p) => ["ACTIVE", "PUBLISHED", "APPLICATIONS_OPEN"].includes(p.status)).length,
          totalProgrammes: programmes.length,
          pendingApplications,
          approvedAwards,
          sponsoredCourseEnrollments: courseEntitlements,
          marketplaceFulfillments: marketplaceEntitlements,
        },
        programmes: programmes.map((p) => ({
          ...p,
          remainingFunding: computeRemainingProgrammeFunding(p),
        })),
        redemptions,
        fundings,
      },
      "Sponsor impact report generated",
      200
    );
  },
  { requireAuth: true, requireTenant: false }
);
