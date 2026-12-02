/**
 * app/api/benefits/coupons/route.ts
 *
 * Tenant-isolated Coupon & Voucher management (manual or auto-generated codes,
 * scoped uniqueness per company or PLATFORM, strict RBAC).
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { recordBenefitAudit } from "@/lib/benefits/auditService";
import {
  generateCouponCode,
  isObjectId,
  normalizeCode,
  normalizeEmail,
} from "@/lib/benefits/types";

const createCouponSchema = z.object({
  companyId: z.string().optional().nullable(),
  programmeId: z.string().optional().nullable(),
  sponsorId: z.string().optional().nullable(),
  code: z.string().max(40).optional().nullable(),
  autoGeneratePrefix: z.string().max(10).optional().default("GHB"),
  name: z.string().min(2).max(140),
  description: z.string().max(1000).optional().nullable(),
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
  value: z.number().min(0).default(0),
  maxDiscountAmount: z.number().min(0).optional().nullable(),
  minPurchaseAmount: z.number().min(0).optional().nullable(),
  currency: z.string().optional().default("KES"),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED"]).optional().default("ACTIVE"),
  maxTotalRedemptions: z.number().int().min(1).optional().nullable(),
  maxRedemptionsPerUser: z.number().int().min(0).optional().default(1),
  isSingleUse: z.boolean().optional().default(false),
  firstTimeCustomerOnly: z.boolean().optional().default(false),
  stackable: z.boolean().optional().default(false),
  requiresApproval: z.boolean().optional().default(false),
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
  eligibleRegions: z.array(z.string()).optional().default([]),
  assignedBeneficiaryUserIds: z.array(z.string()).optional().default([]),
  assignedBeneficiaryEmails: z.array(z.string().email()).optional().default([]),
  groupCode: z.string().max(40).optional().nullable(),
  startsAt: z.string().optional().nullable(),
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
    const status = url.searchParams.get("status");
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "25", 10) || 25));

    const where: any = {};
    if (isGlobalAdmin(user.role)) {
      if (isObjectId(requestedCompanyId)) where.companyId = requestedCompanyId;
    } else {
      const resolved = await resolveAuthorizedCompany(user, requestedCompanyId);
      if (!resolved.authorized || !resolved.companyId) {
        return formatResponse(false, null, resolved.error || "Unauthorized tenant access", 403);
      }
      where.companyId = resolved.companyId;
    }

    if (status && status !== "ALL") where.status = status.toUpperCase();

    const [coupons, total] = await Promise.all([
      prisma.benefitCoupon.findMany({
        where,
        include: {
          programme: { select: { id: true, name: true, benefitType: true } },
          _count: { select: { reservations: true, entitlements: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.benefitCoupon.count({ where }),
    ]);

    return formatResponse(
      true,
      { coupons, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
      "Coupons retrieved",
      200
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "EDUCATOR", "HEADTEACHER", "STAFF"],
  }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const parsed = await parseJsonBody(request, createCouponSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    const globalAdmin = isGlobalAdmin(user.role);
    let targetCompanyId: string | null = null;

    if (globalAdmin) {
      targetCompanyId = isObjectId(data.companyId) ? data.companyId : null;
    } else {
      const resolved = await resolveAuthorizedCompany(user, data.companyId);
      if (!resolved.authorized || !resolved.companyId) {
        return formatResponse(false, null, resolved.error || "Unauthorized tenant access", 403);
      }
      targetCompanyId = resolved.companyId;
    }

    const companyScopeKey = targetCompanyId || "PLATFORM";
    const code = data.code
      ? normalizeCode(data.code)
      : generateCouponCode(data.autoGeneratePrefix || "GHB");

    if (code.length < 3) {
      return formatResponse(false, null, "Coupon code must be at least 3 characters", 400);
    }

    const existing = await prisma.benefitCoupon.findUnique({
      where: { companyScopeKey_code: { companyScopeKey, code } },
    });
    if (existing) {
      return formatResponse(false, null, `Coupon code ${code} already exists in this scope`, 409);
    }

    const coupon = await prisma.benefitCoupon.create({
      data: {
        companyId: targetCompanyId || undefined,
        companyScopeKey,
        programmeId: isObjectId(data.programmeId) ? data.programmeId : undefined,
        sponsorId: isObjectId(data.sponsorId) ? data.sponsorId : undefined,
        createdByUserId: user.id,
        code,
        name: data.name,
        description: data.description || undefined,
        mechanism: data.mechanism,
        fundingMode:
          !globalAdmin && data.fundingMode === "PLATFORM_FUNDED" ? "SELLER_DISCOUNT" : data.fundingMode,
        value: data.value,
        maxDiscountAmount: data.maxDiscountAmount ?? undefined,
        minPurchaseAmount: data.minPurchaseAmount ?? undefined,
        currency: data.currency,
        status: data.status,
        maxTotalRedemptions: data.isSingleUse ? 1 : data.maxTotalRedemptions ?? undefined,
        maxRedemptionsPerUser: data.isSingleUse ? 1 : data.maxRedemptionsPerUser,
        isSingleUse: data.isSingleUse,
        firstTimeCustomerOnly: data.firstTimeCustomerOnly,
        stackable: data.stackable,
        requiresApproval: data.requiresApproval,
        resourceScope: data.resourceScope,
        eligibleListingIds: data.eligibleListingIds,
        eligibleCourseIds: data.eligibleCourseIds,
        eligibleCategoryIds: data.eligibleCategoryIds,
        eligibleStoreIds: data.eligibleStoreIds,
        eligibleRegions: data.eligibleRegions,
        assignedBeneficiaryUserIds: data.assignedBeneficiaryUserIds,
        assignedBeneficiaryEmails: data.assignedBeneficiaryEmails.map(normalizeEmail),
        groupCode: data.groupCode ? normalizeCode(data.groupCode) : undefined,
        startsAt: data.startsAt ? new Date(data.startsAt) : undefined,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
      },
    });

    await recordBenefitAudit({
      companyId: targetCompanyId,
      actorUserId: user.id,
      actorRole: user.role,
      action: "BENEFIT_COUPON_CREATED",
      entityType: "COUPON",
      entityId: coupon.id,
      afterState: { code: coupon.code, mechanism: coupon.mechanism, value: coupon.value, status: coupon.status },
      currency: coupon.currency,
    });

    return formatResponse(true, coupon, "Coupon created successfully", 201);
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "EDUCATOR", "HEADTEACHER", "STAFF"],
  }
);
