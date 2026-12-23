import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

const formatDiscount = (value: number, type: string) => {
  if (type === "PERCENTAGE") {
    return `${value}% Off`;
  } else if (type === "FIXED_AMOUNT") {
    return `$${value} Off`;
  }
  return String(value);
};

// PUT /api/admin/promotion-discount/[promotionId]
export const PUT = withApiHandler(async (request, context: any) => {
  const companyId = context.companyId;
  const resolvedParams = await Promise.resolve(context.params || {});
  const promotionId = resolvedParams.promotionId;
  if (!isValidObjectId(promotionId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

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

  const existingPromotion = await prisma.promotionDiscount.findUnique({
    where: { id: promotionId },
    select: { companyId: true, code: true },
  });

  if (!existingPromotion || (companyId && existingPromotion.companyId !== companyId)) {
    return formatResponse(
      false,
      null,
      "Promotion not found or does not belong to this company.",
      404
    );
  }

  if (code && code !== existingPromotion.code) {
    const conflictPromo = await prisma.promotionDiscount.findFirst({
      where: { code },
    });
    if (conflictPromo) {
      return formatResponse(
        false,
        null,
        "Another promotion with this code already exists.",
        409
      );
    }
  }

  const updatedPromotion = await prisma.promotionDiscount.update({
    where: { id: promotionId },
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
      ...(maxRedemptions !== undefined
        ? {
            maxRedemptions:
              maxRedemptions !== null && maxRedemptions !== ""
                ? Math.max(1, parseInt(String(maxRedemptions), 10) || 1)
                : null,
          }
        : {}),
      ...(perUserLimit !== undefined
        ? {
            perUserLimit:
              perUserLimit !== null && perUserLimit !== ""
                ? Math.max(0, parseInt(String(perUserLimit), 10) || 0)
                : 1,
          }
        : {}),
      ...(applicableTargetType !== undefined
        ? { applicableTargetType: String(applicableTargetType || "ALL").toUpperCase() }
        : {}),
      ...(Array.isArray(applicableTargetIds)
        ? { applicableTargetIds: applicableTargetIds.filter(Boolean) }
        : {}),
    } as any,
  });

  const formattedUpdatedPromotion = {
    id: updatedPromotion.id,
    name: updatedPromotion.name,
    code: updatedPromotion.code,
    discount: formatDiscount(
      updatedPromotion.discountValue,
      updatedPromotion.discountType
    ),
    discountValue: updatedPromotion.discountValue,
    discountType: updatedPromotion.discountType,
    startDate: updatedPromotion.startDate.toISOString().split("T")[0],
    endDate: updatedPromotion.endDate.toISOString().split("T")[0],
    status: updatedPromotion.status,
    description: updatedPromotion.description || "",
    imageUrl: updatedPromotion.imageUrl || "",
    maxRedemptions: (updatedPromotion as any).maxRedemptions ?? null,
    redemptionCount: (updatedPromotion as any).redemptionCount ?? 0,
    perUserLimit: (updatedPromotion as any).perUserLimit ?? 1,
    applicableTargetType: (updatedPromotion as any).applicableTargetType || "ALL",
  };

  try {
    await cacheDel(`tenant:${existingPromotion.companyId}:promotion-discount:*`);
    await cacheDel(`admin:promotion-discount:*`);
  } catch (e) {}
  return formatResponse(true, formattedUpdatedPromotion, "Promotion updated.");
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["marketing.manage"], companyRecords: { promotionId: "promotionDiscount" } });

// DELETE /api/admin/promotion-discount/[promotionId]
export const DELETE = withApiHandler(async (_request, context: any) => {
  const companyId = context.companyId;
  const resolvedParams = await Promise.resolve(context.params || {});
  const promotionId = resolvedParams.promotionId;
  if (!isValidObjectId(promotionId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const promoToDelete = await prisma.promotionDiscount.findUnique({
    where: { id: promotionId },
    select: { companyId: true },
  });

  if (!promoToDelete || (companyId && promoToDelete.companyId !== companyId)) {
    return formatResponse(
      false,
      null,
      "Promotion not found or does not belong to this company.",
      404
    );
  }

  await prisma.promotionDiscount.delete({
    where: { id: promotionId },
  });

  try {
    await cacheDel(`tenant:${promoToDelete.companyId}:promotion-discount:*`);
    await cacheDel(`admin:promotion-discount:*`);
  } catch (e) {}
  return formatResponse(true, null, "Promotion deleted successfully.");
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["marketing.manage"], companyRecords: { promotionId: "promotionDiscount" } });
