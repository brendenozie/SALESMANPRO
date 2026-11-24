/**
 * app/api/benefits/coupons/[id]/route.ts
 *
 * Update coupon status (ACTIVE / PAUSED / REVOKED) or limits with strict tenant isolation.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { recordBenefitAudit } from "@/lib/benefits/auditService";
import { isObjectId } from "@/lib/benefits/types";

const patchCouponSchema = z.object({
  name: z.string().min(2).max(140).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "EXHAUSTED", "EXPIRED", "REVOKED"]).optional(),
  maxTotalRedemptions: z.number().int().min(1).optional().nullable(),
  maxRedemptionsPerUser: z.number().int().min(0).optional(),
  expiresAt: z.string().optional().nullable(),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const PATCH = withApiHandler(
  async (request: Request, context: any) => {
    const id = context?.params?.id;
    if (!isObjectId(id)) {
      return formatResponse(false, null, "Invalid coupon ID", 400);
    }

    const coupon = await prisma.benefitCoupon.findUnique({ where: { id } });
    if (!coupon) {
      return formatResponse(false, null, "Coupon not found", 404);
    }

    if (!isGlobalAdmin(context.user.role)) {
      if (!coupon.companyId) {
        return formatResponse(false, null, "Only platform admins can modify platform coupons", 403);
      }
      const res = await resolveAuthorizedCompany(context.user, coupon.companyId);
      if (!res.authorized) {
        return formatResponse(false, null, "Forbidden: cross-tenant coupon modification denied", 403);
      }
    }

    const parsed = await parseJsonBody(request, patchCouponSchema);
    if (!parsed.success) return parsed.response;

    const updateData: any = { ...parsed.data };
    if (parsed.data.expiresAt !== undefined) {
      updateData.expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;
    }

    const updated = await prisma.benefitCoupon.update({
      where: { id },
      data: updateData,
    });

    await recordBenefitAudit({
      companyId: coupon.companyId,
      actorUserId: context.user.id,
      actorRole: context.user.role,
      action: "BENEFIT_COUPON_UPDATED",
      entityType: "COUPON",
      entityId: id,
      beforeState: { status: coupon.status },
      afterState: { status: updated.status },
    });

    return formatResponse(true, updated, "Coupon updated", 200);
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "EDUCATOR", "HEADTEACHER", "STAFF"],
  }
);

export const DELETE = withApiHandler(
  async (_request: Request, context: any) => {
    const id = context?.params?.id;
    if (!isObjectId(id)) {
      return formatResponse(false, null, "Invalid coupon ID", 400);
    }

    const coupon = await prisma.benefitCoupon.findUnique({ where: { id } });
    if (!coupon) {
      return formatResponse(false, null, "Coupon not found", 404);
    }

    if (!isGlobalAdmin(context.user.role)) {
      if (!coupon.companyId) {
        return formatResponse(false, null, "Forbidden", 403);
      }
      const res = await resolveAuthorizedCompany(context.user, coupon.companyId);
      if (!res.authorized) {
        return formatResponse(false, null, "Forbidden", 403);
      }
    }

    const revoked = await prisma.benefitCoupon.update({
      where: { id },
      data: { status: "REVOKED" },
    });

    await recordBenefitAudit({
      companyId: coupon.companyId,
      actorUserId: context.user.id,
      actorRole: context.user.role,
      action: "BENEFIT_COUPON_REVOKED",
      entityType: "COUPON",
      entityId: id,
      beforeState: { status: coupon.status },
      afterState: { status: "REVOKED" },
    });

    return formatResponse(true, revoked, "Coupon revoked", 200);
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "EDUCATOR", "HEADTEACHER", "STAFF"],
  }
);
