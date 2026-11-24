/**
 * app/api/benefits/applications/[id]/review/route.ts
 *
 * Approve or Reject a Grant/Scholarship Application.
 * Enforces strict reviewer authorization (SUPER_ADMIN, GHUBA_ADMIN, owning Company ADMIN/EDUCATOR,
 * or owning BenefitSponsor) and atomic funding validation.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { reviewBenefitApplication } from "@/lib/benefits/applicationService";
import { isObjectId } from "@/lib/benefits/types";

const reviewSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  approvedAmount: z.number().min(0).optional(),
  reviewNotes: z.string().max(2000).optional().nullable(),
  rejectionReason: z.string().max(1000).optional().nullable(),
  awardExpiresAt: z.string().optional().nullable(),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const id = context?.params?.id;
    if (!isObjectId(id)) {
      return formatResponse(false, null, "Invalid application ID", 400);
    }

    const application = await prisma.benefitApplication.findUnique({
      where: { id },
      include: { programme: { include: { sponsor: { select: { ownerUserId: true } } } } },
    });
    if (!application) {
      return formatResponse(false, null, "Application not found", 404);
    }

    const user = context.user;
    let canReview = isGlobalAdmin(user.role);
    if (!canReview && application.programme?.sponsor?.ownerUserId === user.id) {
      canReview = true;
    }
    if (!canReview && application.companyId) {
      const role = String(user.role || "").toUpperCase();
      if (["ADMIN", "EDUCATOR", "HEADTEACHER"].includes(role)) {
        const res = await resolveAuthorizedCompany(user, application.companyId);
        if (res.authorized) canReview = true;
      }
    }

    if (!canReview) {
      return formatResponse(false, null, "Forbidden: you are not authorized to review this application", 403);
    }

    const parsed = await parseJsonBody(request, reviewSchema);
    if (!parsed.success) return parsed.response;

    try {
      const result = await reviewBenefitApplication({
        applicationId: id,
        reviewerUserId: user.id,
        reviewerRole: user.role,
        decision: parsed.data.decision,
        approvedAmount: parsed.data.approvedAmount,
        reviewNotes: parsed.data.reviewNotes,
        rejectionReason: parsed.data.rejectionReason,
        awardExpiresAt: parsed.data.awardExpiresAt ? new Date(parsed.data.awardExpiresAt) : null,
      });

      return formatResponse(
        true,
        result,
        parsed.data.decision === "APPROVE"
          ? "Application approved and benefit award issued"
          : "Application rejected",
        200
      );
    } catch (err: any) {
      return formatResponse(false, null, err?.message || "Failed to review application", 400);
    }
  },
  { requireAuth: true, requireTenant: false }
);
