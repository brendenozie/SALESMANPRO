/**
 * lib/benefits/listingEnrichment.ts
 *
 * Server-side batch enrichment of marketplace listings with active BenefitProgramme
 * badges (hasGrant, isSponsored, activeBenefitLabel, activeBenefitType).
 * Uses a single lightweight query per page/feed request to avoid N+1 overhead.
 */

import prisma from "@/server/db/prismadb";
import { computeRemainingProgrammeFunding, isSponsorFundedMode } from "./fundingService";
import { inferListingResourceType } from "./types";

export interface ListingBenefitAnnotation {
  hasGrant: boolean;
  isSponsored: boolean;
  activeBenefitLabel: string | null;
  activeBenefitType: string | null;
  activeProgrammeId: string | null;
}

export async function enrichListingsWithBenefits<T extends Record<string, any>>(
  listings: T[],
  benefitFilter?: string | null
): Promise<Array<T & Partial<ListingBenefitAnnotation>>> {
  if (!Array.isArray(listings) || listings.length === 0) return listings;

  const now = new Date();
  const programmes = await prisma.benefitProgramme.findMany({
    where: {
      status: { in: ["ACTIVE", "PUBLISHED", "APPLICATIONS_OPEN"] },
      OR: [{ expiresAt: { isSet: false } }, { expiresAt: null }, { expiresAt: { gt: now } }],
    },
    select: {
      id: true,
      companyId: true,
      name: true,
      benefitType: true,
      mechanism: true,
      fundingMode: true,
      resourceScope: true,
      eligibleListingIds: true,
      eligibleCategoryIds: true,
      eligibleStoreIds: true,
      discountPercentage: true,
      discountAmount: true,
      perBeneficiaryAllocation: true,
      totalFundingAllocated: true,
      fundingReserved: true,
      fundingCommitted: true,
      fundingUtilized: true,
      priority: true,
    },
    orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
    take: 80,
  });

  // Filter out exhausted sponsor-funded programmes
  const liveProgrammes = programmes.filter((p) => {
    if (!isSponsorFundedMode(p.fundingMode)) return true;
    return computeRemainingProgrammeFunding(p) > 0;
  });

  const enriched = listings.map((listing) => {
    const resourceType = inferListingResourceType({
      itemType: listing.itemType,
      category: listing.category,
      listingTransactionType: listing.listingTransactionType,
    });

    // Non-transactional property listings do not receive automatic financial badges
    if (resourceType === "PROPERTY") {
      return {
        ...listing,
        hasGrant: false,
        isSponsored: false,
        activeBenefitLabel: null,
        activeBenefitType: null,
        activeProgrammeId: null,
      };
    }

    const listingId = String(listing.id || listing._id || "");
    const companyId = listing.companyId ? String(listing.companyId) : null;
    const categoryId = listing.productCategoryId ? String(listing.productCategoryId) : null;

    let hasGrant = false;
    let isSponsored = false;
    let activeBenefitLabel: string | null = null;
    let activeBenefitType: string | null = null;
    let activeProgrammeId: string | null = null;

    for (const p of liveProgrammes) {
      if (p.companyId && companyId && p.companyId !== companyId) continue;
      if (p.eligibleStoreIds.length > 0 && (!companyId || !p.eligibleStoreIds.includes(companyId))) continue;
      if (p.eligibleListingIds.length > 0 && !p.eligibleListingIds.includes(listingId)) continue;
      if (p.eligibleCategoryIds.length > 0 && (!categoryId || !p.eligibleCategoryIds.includes(categoryId))) continue;
      if (p.resourceScope === "COURSE" || p.resourceScope === "CLASS") continue;

      if (p.benefitType === "GRANT") hasGrant = true;
      if (p.benefitType === "SPONSORED_ACCESS" || isSponsorFundedMode(p.fundingMode)) isSponsored = true;

      if (!activeBenefitLabel) {
        activeProgrammeId = p.id;
        activeBenefitType = p.benefitType;
        if (p.benefitType === "GRANT") activeBenefitLabel = "Grant Available";
        else if (p.benefitType === "SPONSORED_ACCESS") activeBenefitLabel = "Sponsored Access";
        else if (p.benefitType === "FREE_ACCESS" || p.mechanism === "FULL_FUNDING") activeBenefitLabel = "Free Access";
        else if (p.discountPercentage) activeBenefitLabel = `${p.discountPercentage}% Off`;
        else activeBenefitLabel = "Special Offer";
      }
    }

    return {
      ...listing,
      hasGrant,
      isSponsored,
      activeBenefitLabel,
      activeBenefitType,
      activeProgrammeId,
    };
  });

  const filterKey = String(benefitFilter || "").toUpperCase();
  if (!filterKey || filterKey === "ALL") return enriched;

  return enriched.filter((item) => {
    if (filterKey === "GRANTS") return Boolean(item.hasGrant);
    if (filterKey === "SPONSORED") return Boolean(item.isSponsored);
    if (filterKey === "FREE_OFFERS") return Number(item.finalPrice ?? item.sellingPrice ?? 1) <= 0 || item.activeBenefitType === "FREE_ACCESS";
    if (filterKey === "DISCOUNTED") return Number(item.discount || 0) > 0 || Boolean(item.isDiscounted || item.isOnOffer || item.isFlashDeal || item.activeBenefitType === "PROMOTION");
    return true;
  });
}
