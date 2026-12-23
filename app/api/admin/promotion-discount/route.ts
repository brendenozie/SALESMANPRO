import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/[adminSlug]/promotions/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper to format discount for frontend
const formatDiscount = (value: number, type: string) => {
  if (type === "PERCENTAGE") {
    return `${value}% Off`;
  } else if (type === "FIXED_AMOUNT") {
    return `$${value} Off`;
  }
  return String(value); // Fallback
};

// GET /api/admin/[adminSlug]/promotions
export const GET = withApiHandler(async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const scope = await resolveAuthorizedCompany(context.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status || 403);
  }
  const companyId = scope.companyId;

  const cacheKey = buildTenantCacheKey(companyId, "promotion-discount", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true },
  });

  if (!company) {
    return formatResponse(false, null, "Company not found for the given slug.", 404);
  }

  const promotions = await prisma.promotionDiscount.findMany({
    where: { companyId: company.id },
    take: 200,
    orderBy: { createdAt: "desc" },
  });

  const formattedPromotions = promotions.map((promo) => ({
    id: promo.id,
    name: promo.name,
    code: promo.code,
    discount: formatDiscount(promo.discountValue, promo.discountType),
    discountValue: promo.discountValue,
    discountType: promo.discountType,
    startDate: promo.startDate.toISOString().split("T")[0],
    endDate: promo.endDate.toISOString().split("T")[0],
    status: promo.status,
    description: promo.description || "",
    imageUrl: promo.imageUrl || "",
    maxRedemptions: (promo as any).maxRedemptions ?? null,
    redemptionCount: (promo as any).redemptionCount ?? 0,
    perUserLimit: (promo as any).perUserLimit ?? 1,
    applicableTargetType: (promo as any).applicableTargetType || "ALL",
    applicableTargetIds: (promo as any).applicableTargetIds || [],
  }));

  try {
    if (promotions) {
      await cacheSet(cacheKey, formattedPromotions, 60);
    }
  } catch (e) {}
  
  return formatResponse(true, formattedPromotions, "Promotions fetched successfully.");
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["marketing.view", "marketing.manage", "services.view", "products.view"] });

// POST /api/admin/[adminSlug]/promotions
export const POST = withApiHandler(async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);
  const requestedCompanyId = context.companyId || searchParams.get("companyId");
  const scope = await resolveAuthorizedCompany(context.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status || 403);
  }
  const companyId = scope.companyId;

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    name,
    code,
    discountValue,
    discountType,
    startDate,
    endDate,
    status,
    description,
    imageUrl,
    maxRedemptions,
    perUserLimit,
    applicableTargetType,
    applicableTargetIds,
  } = body;

  if (
    !name ||
    !code ||
    discountValue === undefined ||
    !discountType ||
    !startDate ||
    !endDate ||
    !status
  ) {
    return formatResponse(false, null, "Missing required fields for promotion creation.", 400);
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true },
  });

  if (!company) {
    return formatResponse(false, null, "Company not found for the given slug.", 404);
  }

  const existingPromo = await prisma.promotionDiscount.findUnique({
    where: { code },
  });
  if (existingPromo) {
    return formatResponse(false, null, "A promotion with this code already exists.", 409);
  }

  const newPromotion = await prisma.promotionDiscount.create({
    data: {
      name,
      code,
      discountValue: parseFloat(discountValue),
      discountType,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      status,
      description: description || null,
      imageUrl: imageUrl || null,
      maxRedemptions:
        maxRedemptions !== undefined && maxRedemptions !== null && maxRedemptions !== ""
          ? Math.max(1, parseInt(String(maxRedemptions), 10) || 1)
          : null,
      perUserLimit:
        perUserLimit !== undefined && perUserLimit !== null && perUserLimit !== ""
          ? Math.max(0, parseInt(String(perUserLimit), 10) || 0)
          : 1,
      applicableTargetType: applicableTargetType ? String(applicableTargetType).toUpperCase() : "ALL",
      applicableTargetIds: Array.isArray(applicableTargetIds)
        ? applicableTargetIds.filter(Boolean)
        : [],
      company: { connect: { id: companyId } },
    } as any,
  });

  const formattedNewPromotion = {
    id: newPromotion.id,
    name: newPromotion.name,
    code: newPromotion.code,
    discount: formatDiscount(newPromotion.discountValue, newPromotion.discountType),
    discountValue: newPromotion.discountValue,
    discountType: newPromotion.discountType,
    startDate: newPromotion.startDate.toISOString().split("T")[0],
    endDate: newPromotion.endDate.toISOString().split("T")[0],
    status: newPromotion.status,
    description: newPromotion.description || "",
    imageUrl: newPromotion.imageUrl || "",
  };

  
    try {
      await cacheDel(`tenant:${companyId}:promotion-discount:*`);
      await cacheDel(`admin:promotion-discount:*`);
    } catch (e) {}
    return formatResponse(true, formattedNewPromotion, "Promotion created successfully.", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["marketing.manage"] });
