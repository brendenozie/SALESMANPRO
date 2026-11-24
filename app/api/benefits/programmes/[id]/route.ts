/**
 * app/api/benefits/programmes/[id]/route.ts
 *
 * Read, update status/config, or cancel a BenefitProgramme with strict tenant & sponsor authorization.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { recordBenefitAudit } from "@/lib/benefits/auditService";
import { computeRemainingProgrammeFunding, isSponsorFundedMode } from "@/lib/benefits/fundingService";
import { isObjectId } from "@/lib/benefits/types";

const patchProgrammeSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  description: z.string().max(4000).optional().nullable(),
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
    .optional(),
  discountPercentage: z.number().min(0).max(100).optional().nullable(),
  discountAmount: z.number().min(0).optional().nullable(),
  maxDiscountAmount: z.number().min(0).optional().nullable(),
  minPurchaseAmount: z.number().min(0).optional().nullable(),
  perBeneficiaryAllocation: z.number().min(0).optional().nullable(),
  maxBeneficiaries: z.number().int().min(1).optional().nullable(),
  seatCapacity: z.number().int().min(1).optional().nullable(),
  stackable: z.boolean().optional(),
  priority: z.number().int().min(1).max(1000).optional(),
  isPublicDirectory: z.boolean().optional(),
  featuredOnGhuba: z.boolean().optional(),
  eligibleListingIds: z.array(z.string()).optional(),
  eligibleCourseIds: z.array(z.string()).optional(),
  eligibleCategoryIds: z.array(z.string()).optional(),
  applicationDeadline: z.string().optional().nullable(),
  endsAt: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

async function authorizeProgrammeAccess(user: any, programme: any): Promise<boolean> {
  if (isGlobalAdmin(user.role)) return true;
  if (programme.sponsor?.ownerUserId === user.id) return true;
  if (programme.companyId) {
    const res = await resolveAuthorizedCompany(user, programme.companyId);
    if (res.authorized) return true;
  }
  return false;
}

export const GET = withApiHandler(
  async (_request: Request, context: any) => {
    const id = context?.params?.id;
    if (!isObjectId(id)) {
      return formatResponse(false, null, "Invalid programme ID", 400);
    }

    const programme = await prisma.benefitProgramme.findUnique({
      where: { id },
      include: {
        sponsor: { select: { id: true, name: true, sponsorType: true, ownerUserId: true, isVerified: true } },
        _count: { select: { applications: true, awards: true, coupons: true, entitlements: true } },
      },
    });
    if (!programme) {
      return formatResponse(false, null, "Programme not found", 404);
    }

    const allowed = await authorizeProgrammeAccess(context.user, programme);
    if (!allowed) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    return formatResponse(
      true,
      {
        ...programme,
        remainingFunding: isSponsorFundedMode(programme.fundingMode)
          ? computeRemainingProgrammeFunding(programme)
          : null,
      },
      "Benefit programme retrieved",
      200
    );
  },
  { requireAuth: true, requireTenant: false }
);

export const PATCH = withApiHandler(
  async (request: Request, context: any) => {
    const id = context?.params?.id;
    if (!isObjectId(id)) {
      return formatResponse(false, null, "Invalid programme ID", 400);
    }

    const existing = await prisma.benefitProgramme.findUnique({
      where: { id },
      include: { sponsor: { select: { ownerUserId: true } } },
    });
    if (!existing) {
      return formatResponse(false, null, "Programme not found", 404);
    }

    const allowed = await authorizeProgrammeAccess(context.user, existing);
    if (!allowed) {
      return formatResponse(false, null, "Forbidden: cannot modify another tenant's programme", 403);
    }

    const parsed = await parseJsonBody(request, patchProgrammeSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    const updateData: any = { ...data };
    if (!isGlobalAdmin(context.user.role)) {
      delete updateData.featuredOnGhuba;
    }
    if (data.applicationDeadline !== undefined) {
      updateData.applicationDeadline = data.applicationDeadline ? new Date(data.applicationDeadline) : null;
    }
    if (data.endsAt !== undefined) {
      updateData.endsAt = data.endsAt ? new Date(data.endsAt) : null;
    }
    if (data.expiresAt !== undefined) {
      updateData.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
    }

    const updated = await prisma.benefitProgramme.update({
      where: { id },
      data: updateData,
    });

    await recordBenefitAudit({
      companyId: existing.companyId,
      actorUserId: context.user.id,
      actorRole: context.user.role,
      action: "BENEFIT_PROGRAMME_UPDATED",
      entityType: "PROGRAMME",
      entityId: id,
      beforeState: { status: existing.status, name: existing.name },
      afterState: { status: updated.status, name: updated.name },
      currency: updated.currency,
    });

    return formatResponse(true, updated, "Benefit programme updated", 200);
  },
  { requireAuth: true, requireTenant: false }
);

export const DELETE = withApiHandler(
  async (_request: Request, context: any) => {
    const id = context?.params?.id;
    if (!isObjectId(id)) {
      return formatResponse(false, null, "Invalid programme ID", 400);
    }

    const existing = await prisma.benefitProgramme.findUnique({
      where: { id },
      include: { sponsor: { select: { ownerUserId: true } } },
    });
    if (!existing) {
      return formatResponse(false, null, "Programme not found", 404);
    }

    const allowed = await authorizeProgrammeAccess(context.user, existing);
    if (!allowed) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const cancelled = await prisma.benefitProgramme.update({
      where: { id },
      data: { status: "CANCELLED" },
    });

    await recordBenefitAudit({
      companyId: existing.companyId,
      actorUserId: context.user.id,
      actorRole: context.user.role,
      action: "BENEFIT_PROGRAMME_CANCELLED",
      entityType: "PROGRAMME",
      entityId: id,
      beforeState: { status: existing.status },
      afterState: { status: "CANCELLED" },
    });

    return formatResponse(true, cancelled, "Benefit programme cancelled", 200);
  },
  { requireAuth: true, requireTenant: false }
);
