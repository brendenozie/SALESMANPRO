/**
 * app/api/benefits/opportunities/route.ts
 *
 * Public discovery API for Grants, Scholarships, Promotional Offers,
 * Sponsored Access, and Free Access programmes across Ghuba & SalesmanPro.
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { computeRemainingProgrammeFunding, isSponsorFundedMode } from "@/lib/benefits/fundingService";
import { isObjectId } from "@/lib/benefits/types";

export const GET = withApiHandler(
  async (request: Request) => {
    const url = new URL(request.url);
    const benefitType = url.searchParams.get("benefitType")?.toUpperCase() || "";
    const resourceScope = url.searchParams.get("resourceScope")?.toUpperCase() || "";
    const category = url.searchParams.get("category")?.toUpperCase() || "";
    const companyId = url.searchParams.get("companyId") || "";
    const featured = url.searchParams.get("featured") === "true";
    const search = (url.searchParams.get("search") || "").trim();
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") || "20", 10) || 20));
    const now = new Date();

    const where: any = {
      isPublicDirectory: true,
      status: { in: ["ACTIVE", "PUBLISHED", "APPLICATIONS_OPEN"] },
      OR: [{ expiresAt: { isSet: false } }, { expiresAt: null }, { expiresAt: { gt: now } }],
    };

    if (benefitType && benefitType !== "ALL") where.benefitType = benefitType;
    if (resourceScope && resourceScope !== "ALL") where.resourceScope = resourceScope;
    if (category && category !== "ALL") where.category = category;
    if (isObjectId(companyId)) where.companyId = companyId;
    if (featured) where.featuredOnGhuba = true;
    if (search) {
      where.AND = [
        {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
            { category: { contains: search, mode: "insensitive" } },
          ],
        },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.benefitProgramme.findMany({
        where,
        include: {
          sponsor: {
            select: {
              id: true,
              name: true,
              sponsorType: true,
              logoUrl: true,
              isVerified: true,
            },
          },
        },
        orderBy: [{ featuredOnGhuba: "desc" }, { priority: "asc" }, { createdAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.benefitProgramme.count({ where }),
    ]);

    const enriched = items
      .map((prog) => {
        const remainingFunding = isSponsorFundedMode(prog.fundingMode)
          ? computeRemainingProgrammeFunding(prog)
          : null;
        const seatsRemaining =
          typeof prog.seatCapacity === "number"
            ? Math.max(0, prog.seatCapacity - prog.seatsFilled)
            : null;
        const slotsRemaining =
          typeof prog.maxBeneficiaries === "number"
            ? Math.max(0, prog.maxBeneficiaries - prog.currentBeneficiaries)
            : null;

        return {
          id: prog.id,
          slug: prog.slug,
          companyId: prog.companyId,
          name: prog.name,
          description: prog.description,
          category: prog.category,
          benefitType: prog.benefitType,
          mechanism: prog.mechanism,
          fundingMode: prog.fundingMode,
          grantMode: prog.grantMode,
          status: prog.status,
          resourceScope: prog.resourceScope,
          currency: prog.currency,
          discountPercentage: prog.discountPercentage,
          discountAmount: prog.discountAmount,
          perBeneficiaryAllocation: prog.perBeneficiaryAllocation,
          totalFundingAllocated: prog.totalFundingAllocated,
          remainingFunding,
          seatsRemaining,
          slotsRemaining,
          requiresDocuments: prog.requiresDocuments,
          featuredOnGhuba: prog.featuredOnGhuba,
          bannerUrl: prog.bannerUrl,
          applicationDeadline: prog.applicationDeadline,
          startsAt: prog.startsAt,
          endsAt: prog.endsAt,
          expiresAt: prog.expiresAt,
          sponsor: prog.sponsor,
          eligibleListingIds: prog.eligibleListingIds,
          eligibleCourseIds: prog.eligibleCourseIds,
        };
      })
      .filter((p) => {
        // Hide exhausted sponsor-funded grants from public discovery
        if (p.remainingFunding !== null && p.remainingFunding <= 0 && p.totalFundingAllocated > 0) {
          return false;
        }
        if (p.seatsRemaining !== null && p.seatsRemaining <= 0) return false;
        if (p.slotsRemaining !== null && p.slotsRemaining <= 0) return false;
        return true;
      });

    return formatResponse(
      true,
      {
        opportunities: enriched,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
      "Public benefit opportunities retrieved",
      200
    );
  },
  { requireAuth: false, requireTenant: false }
);
