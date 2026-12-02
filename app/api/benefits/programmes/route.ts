/**
 * app/api/benefits/programmes/route.ts
 *
 * Tenant-isolated CRUD for BenefitProgrammes (Grants, Scholarships, Promotions,
 * Sponsored Access, Free Access, Group Access, Referral Rewards).
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { recordBenefitAudit } from "@/lib/benefits/auditService";
import { computeRemainingProgrammeFunding, isSponsorFundedMode } from "@/lib/benefits/fundingService";
import { generateBenefitSlug, isObjectId } from "@/lib/benefits/types";

const createProgrammeSchema = z.object({
  companyId: z.string().optional().nullable(),
  sponsorId: z.string().optional().nullable(),
  name: z.string().min(2).max(160),
  description: z.string().max(4000).optional().nullable(),
  category: z.string().max(60).optional().default("GENERAL"),
  benefitType: z
    .enum([
      "GRANT",
      "SCHOLARSHIP",
      "PROMOTION",
      "COUPON_CAMPAIGN",
      "SPONSORED_ACCESS",
      "FREE_ACCESS",
      "GROUP_ACCESS",
      "REFERRAL_REWARD",
    ])
    .default("PROMOTION"),
  mechanism: z
    .enum([
      "PERCENTAGE_DISCOUNT",
      "FIXED_DISCOUNT",
      "FIXED_FUNDING",
      "FULL_FUNDING",
      "PARTIAL_FUNDING",
      "FREE_ENROLLMENT",
      "GROUP_ENTITLEMENT",
      "BUNDLE_PRICING",
      "EARLY_BIRD",
    ])
    .default("PERCENTAGE_DISCOUNT"),
  fundingMode: z
    .enum(["SELLER_DISCOUNT", "SPONSOR_FUNDED", "PLATFORM_FUNDED", "CO_FUNDED"])
    .default("SELLER_DISCOUNT"),
  grantMode: z.enum(["AUTOMATIC", "APPLICATION_BASED"]).default("AUTOMATIC"),
  status: z
    .enum([
      "DRAFT",
      "PUBLISHED",
      "APPLICATIONS_OPEN",
      "UNDER_REVIEW",
      "APPROVED",
      "REJECTED",
      "ACTIVE",
      "PAUSED",
      "EXHAUSTED",
      "EXPIRED",
      "CANCELLED",
    ])
    .optional()
    .default("DRAFT"),
  resourceScope: z
    .enum([
      "ALL",
      "MARKETPLACE_LISTING",
      "PRODUCT",
      "SERVICE",
      "DIGITAL_PRODUCT",
      "COURSE",
      "CLASS",
      "CATEGORY",
      "COLLECTION",
      "EVENT_TICKET",
      "RENTAL",
      "PROPERTY",
      "PACKAGE",
    ])
    .default("ALL"),
  eligibleListingIds: z.array(z.string()).optional().default([]),
  eligibleCourseIds: z.array(z.string()).optional().default([]),
  eligibleCategoryIds: z.array(z.string()).optional().default([]),
  eligibleStoreIds: z.array(z.string()).optional().default([]),
  eligibleCountries: z.array(z.string()).optional().default([]),
  eligibleRegions: z.array(z.string()).optional().default([]),
  currency: z.string().optional().default("KES"),
  discountPercentage: z.number().min(0).max(100).optional().nullable(),
  discountAmount: z.number().min(0).optional().nullable(),
  maxDiscountAmount: z.number().min(0).optional().nullable(),
  minPurchaseAmount: z.number().min(0).optional().nullable(),
  perBeneficiaryAllocation: z.number().min(0).optional().nullable(),
  maxBeneficiaries: z.number().int().min(1).optional().nullable(),
  seatCapacity: z.number().int().min(1).optional().nullable(),
  stackable: z.boolean().optional().default(false),
  priority: z.number().int().min(1).max(1000).optional().default(100),
  firstTimeCustomerOnly: z.boolean().optional().default(false),
  requiresApproval: z.boolean().optional().default(false),
  requiresDocuments: z.boolean().optional().default(false),
  isPublicDirectory: z.boolean().optional().default(true),
  featuredOnGhuba: z.boolean().optional().default(false),
  bannerUrl: z.string().optional().nullable(),
  eligibilityRules: z.any().optional(),
  applicationStartsAt: z.string().optional().nullable(),
  applicationDeadline: z.string().optional().nullable(),
  startsAt: z.string().optional().nullable(),
  endsAt: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const GET = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const url = new URL(request.url);
    const requestedCompanyId = url.searchParams.get("companyId");
    const benefitType = url.searchParams.get("benefitType");
    const status = url.searchParams.get("status");
    const sponsorId = url.searchParams.get("sponsorId");
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "25", 10) || 25));

    const where: any = {};

    if (isGlobalAdmin(user.role)) {
      if (isObjectId(requestedCompanyId)) where.companyId = requestedCompanyId;
      if (isObjectId(sponsorId)) where.sponsorId = sponsorId;
    } else if (isObjectId(sponsorId)) {
      const sponsor = await prisma.benefitSponsor.findFirst({
        where: { id: sponsorId, ownerUserId: user.id },
        select: { id: true },
      });
      if (!sponsor) {
        return formatResponse(false, null, "Unauthorized sponsor access", 403);
      }
      where.sponsorId = sponsor.id;
    } else {
      const resolved = await resolveAuthorizedCompany(user, requestedCompanyId);
      if (!resolved.authorized || !resolved.companyId) {
        return formatResponse(false, null, resolved.error || "Unauthorized tenant access", 403);
      }
      where.companyId = resolved.companyId;
    }

    if (benefitType && benefitType !== "ALL") where.benefitType = benefitType.toUpperCase();
    if (status && status !== "ALL") where.status = status.toUpperCase();

    const [items, total] = await Promise.all([
      prisma.benefitProgramme.findMany({
        where,
        include: {
          sponsor: { select: { id: true, name: true, sponsorType: true, isVerified: true } },
          _count: { select: { applications: true, awards: true, coupons: true, entitlements: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.benefitProgramme.count({ where }),
    ]);

    const programmes = items.map((p) => ({
      ...p,
      remainingFunding: isSponsorFundedMode(p.fundingMode) ? computeRemainingProgrammeFunding(p) : null,
    }));

    return formatResponse(
      true,
      { programmes, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
      "Benefit programmes retrieved",
      200
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "EDUCATOR", "HEADTEACHER", "STAFF", "USER"],
  }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const parsed = await parseJsonBody(request, createProgrammeSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    let targetCompanyId: string | null = null;
    const globalAdmin = isGlobalAdmin(user.role);

    if (globalAdmin) {
      targetCompanyId = isObjectId(data.companyId) ? data.companyId : null;
    } else {
      // Allow verified sponsor owner OR authorized company admin/educator
      if (isObjectId(data.sponsorId)) {
        const sponsor = await prisma.benefitSponsor.findFirst({
          where: { id: data.sponsorId, ownerUserId: user.id },
          select: { id: true, companyId: true },
        });
        if (!sponsor) {
          return formatResponse(false, null, "You do not own this sponsor profile", 403);
        }
        targetCompanyId = sponsor.companyId || null;
      } else {
        const resolved = await resolveAuthorizedCompany(user, data.companyId);
        if (!resolved.authorized || !resolved.companyId) {
          return formatResponse(false, null, resolved.error || "Unauthorized tenant access", 403);
        }
        targetCompanyId = resolved.companyId;
      }
    }

    // Only SUPER_ADMIN / GHUBA_ADMIN can feature programmes globally on Ghuba or create PLATFORM_FUNDED
    const featuredOnGhuba = globalAdmin ? Boolean(data.featuredOnGhuba) : false;
    const fundingMode =
      !globalAdmin && data.fundingMode === "PLATFORM_FUNDED" ? "SPONSOR_FUNDED" : data.fundingMode;

    // Never allow unverified funding balance on creation: sponsor-funded starts at 0 until verified funding is recorded
    const programme = await prisma.benefitProgramme.create({
      data: {
        companyId: targetCompanyId || undefined,
        sponsorId: isObjectId(data.sponsorId) ? data.sponsorId : undefined,
        createdByUserId: user.id,
        slug: generateBenefitSlug(data.name),
        name: data.name,
        description: data.description || undefined,
        category: data.category.toUpperCase(),
        benefitType: data.benefitType,
        mechanism: data.mechanism,
        fundingMode,
        grantMode: data.grantMode,
        status: data.status,
        resourceScope: data.resourceScope,
        eligibleListingIds: data.eligibleListingIds,
        eligibleCourseIds: data.eligibleCourseIds,
        eligibleCategoryIds: data.eligibleCategoryIds,
        eligibleStoreIds: data.eligibleStoreIds,
        eligibleCountries: data.eligibleCountries,
        eligibleRegions: data.eligibleRegions,
        currency: data.currency,
        discountPercentage: data.discountPercentage ?? undefined,
        discountAmount: data.discountAmount ?? undefined,
        maxDiscountAmount: data.maxDiscountAmount ?? undefined,
        minPurchaseAmount: data.minPurchaseAmount ?? undefined,
        perBeneficiaryAllocation: data.perBeneficiaryAllocation ?? undefined,
        maxBeneficiaries: data.maxBeneficiaries ?? undefined,
        seatCapacity: data.seatCapacity ?? undefined,
        totalFundingAllocated: 0,
        stackable: data.stackable,
        priority: data.priority,
        firstTimeCustomerOnly: data.firstTimeCustomerOnly,
        requiresApproval: data.requiresApproval,
        requiresDocuments: data.requiresDocuments,
        isPublicDirectory: data.isPublicDirectory,
        featuredOnGhuba,
        bannerUrl: data.bannerUrl || undefined,
        eligibilityRules: data.eligibilityRules ?? undefined,
        applicationStartsAt: data.applicationStartsAt ? new Date(data.applicationStartsAt) : undefined,
        applicationDeadline: data.applicationDeadline ? new Date(data.applicationDeadline) : undefined,
        startsAt: data.startsAt ? new Date(data.startsAt) : undefined,
        endsAt: data.endsAt ? new Date(data.endsAt) : undefined,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
      },
    });

    await recordBenefitAudit({
      companyId: targetCompanyId,
      actorUserId: user.id,
      actorRole: user.role,
      action: "BENEFIT_PROGRAMME_CREATED",
      entityType: "PROGRAMME",
      entityId: programme.id,
      afterState: {
        name: programme.name,
        benefitType: programme.benefitType,
        mechanism: programme.mechanism,
        fundingMode: programme.fundingMode,
        status: programme.status,
      },
      currency: programme.currency,
    });

    return formatResponse(true, programme, "Benefit programme created", 201);
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "EDUCATOR", "HEADTEACHER", "STAFF", "USER"],
  }
);
