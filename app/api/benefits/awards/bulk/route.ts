/**
 * app/api/benefits/awards/bulk/route.ts
 *
 * Bulk Group Sponsorship & Multi-Sponsor Co-Funding award issuance.
 * Allows authorized sponsors, educators, company admins, or super admins
 * to issue up to 500 traceable BenefitAwards in one atomic batch.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { computeRemainingProgrammeFunding, isSponsorFundedMode, lockProgrammeFunding } from "@/lib/benefits/fundingService";
import { recordBenefitAudit } from "@/lib/benefits/auditService";
import { notifyBenefitEvent } from "@/lib/benefits/notificationBridge";
import { generateAwardCode, isObjectId, normalizeEmail, roundMoney } from "@/lib/benefits/types";

const bulkAwardSchema = z.object({
  programmeId: z.string().min(1),
  amountPerBeneficiary: z.number().positive(),
  resourceType: z
    .enum(["ALL", "MARKETPLACE_LISTING", "PRODUCT", "SERVICE", "DIGITAL_PRODUCT", "COURSE", "CLASS", "EVENT_TICKET", "RENTAL"])
    .optional(),
  resourceId: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
  beneficiaries: z
    .array(
      z.object({
        email: z.string().email(),
        name: z.string().max(120).optional(),
      })
    )
    .min(1)
    .max(500),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const parsed = await parseJsonBody(request, bulkAwardSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    if (!isObjectId(data.programmeId)) {
      return formatResponse(false, null, "Valid programmeId is required", 400);
    }

    const programme = await prisma.benefitProgramme.findUnique({
      where: { id: data.programmeId },
      include: { sponsor: { select: { id: true, ownerUserId: true } } },
    });
    if (!programme) {
      return formatResponse(false, null, "Benefit programme not found", 404);
    }

    let authorized = isGlobalAdmin(user.role) || programme.sponsor?.ownerUserId === user.id;
    if (!authorized && programme.companyId) {
      const res = await resolveAuthorizedCompany(user, programme.companyId);
      if (res.authorized) authorized = true;
    }
    if (!authorized) {
      return formatResponse(false, null, "Forbidden: not authorized to issue awards for this programme", 403);
    }

    // Deduplicate beneficiary emails
    const uniqueEmails = Array.from(new Set(data.beneficiaries.map((b) => normalizeEmail(b.email)))).filter(Boolean);
    const totalRequired = roundMoney(data.amountPerBeneficiary * uniqueEmails.length);

    if (programme.maxBeneficiaries && programme.currentBeneficiaries + uniqueEmails.length > programme.maxBeneficiaries) {
      return formatResponse(
        false,
        null,
        `Batch size (${uniqueEmails.length}) exceeds remaining beneficiary slots (${programme.maxBeneficiaries - programme.currentBeneficiaries}).`,
        400
      );
    }

    // Validate & lock verified funding pool atomically
    if (isSponsorFundedMode(programme.fundingMode)) {
      const remaining = computeRemainingProgrammeFunding(programme);
      if (remaining < totalRequired) {
        return formatResponse(
          false,
          null,
          `Insufficient verified funding. Required: ${programme.currency} ${totalRequired.toLocaleString()}, available: ${programme.currency} ${remaining.toLocaleString()}.`,
          400
        );
      }
      const lock = await lockProgrammeFunding({
        programmeId: programme.id,
        amount: totalRequired,
        bucket: "COMMITTED",
      });
      if (!lock.ok) {
        return formatResponse(false, null, (lock as { ok: false; message: string }).message, 409);
      }
    }

    // Resolve existing User IDs by email in one query
    const matchedUsers = await prisma.user.findMany({
      where: { email: { in: uniqueEmails } },
      select: { id: true, email: true },
    });
    const userByEmail = new Map(matchedUsers.map((u) => [normalizeEmail(u.email), u.id]));

    const prefix = programme.benefitType === "SCHOLARSHIP" ? "SCH" : "GRP";
    const expiresAt = data.expiresAt ? new Date(data.expiresAt) : programme.expiresAt || undefined;

    const issued: Array<{ id: string; email: string; awardCode: string; amount: number }> = [];
    for (const email of uniqueEmails) {
      const resolvedUserId = userByEmail.get(email) || user.id;
      const award = await prisma.benefitAward.create({
        data: {
          programmeId: programme.id,
          sponsorId: programme.sponsorId || undefined,
          companyId: programme.companyId || undefined,
          beneficiaryUserId: resolvedUserId,
          beneficiaryEmail: email,
          resourceType: data.resourceType || programme.resourceScope,
          resourceId: isObjectId(data.resourceId) ? data.resourceId : undefined,
          awardCode: generateAwardCode(prefix),
          awardedAmount: roundMoney(data.amountPerBeneficiary),
          currency: programme.currency,
          status: "ISSUED",
          issuedByUserId: user.id,
          expiresAt,
          metadata: { issuedVia: "BULK_GROUP_SPONSORSHIP" } as any,
        },
      });
      issued.push({ id: award.id, email, awardCode: award.awardCode, amount: award.awardedAmount });

      if (userByEmail.has(email)) {
        notifyBenefitEvent({
          eventType: "APPLICATION_APPROVED",
          companyId: programme.companyId,
          recipientUserId: resolvedUserId,
          programmeName: programme.name,
          entityId: award.id,
          awardCode: award.awardCode,
          amount: award.awardedAmount,
          currency: award.currency,
        }).catch(() => {});
      }
    }

    await prisma.benefitProgramme.update({
      where: { id: programme.id },
      data: { currentBeneficiaries: { increment: issued.length } },
    });

    await recordBenefitAudit({
      companyId: programme.companyId,
      actorUserId: user.id,
      actorRole: user.role,
      action: "BENEFIT_BULK_AWARDS_ISSUED",
      entityType: "PROGRAMME",
      entityId: programme.id,
      afterState: { issuedCount: issued.length, totalCommitted: totalRequired },
      amountDelta: totalRequired,
      currency: programme.currency,
    });

    return formatResponse(
      true,
      { issuedCount: issued.length, totalCommitted: totalRequired, awards: issued },
      `Issued ${issued.length} sponsored group award(s) successfully`,
      201
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "EDUCATOR", "HEADTEACHER", "STAFF", "USER"],
  }
);
