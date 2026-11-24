/**
 * app/api/benefits/sponsors/[id]/funding/route.ts
 *
 * Sponsor funding deposits & verification.
 * - POST: Sponsor owner or admin submits a funding deposit (starts PENDING_VERIFICATION).
 * - PATCH: SUPER_ADMIN / GHUBA_ADMIN verifies or rejects a funding deposit (atomically credits pool).
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { recordSponsorFunding, verifySponsorFunding } from "@/lib/benefits/fundingService";
import { isObjectId } from "@/lib/benefits/types";

const createFundingSchema = z.object({
  programmeId: z.string().optional().nullable(),
  amount: z.number().positive(),
  currency: z.string().optional().default("KES"),
  fundingSource: z
    .enum(["MPESA", "PAYSTACK", "STRIPE", "BANK_TRANSFER", "PLATFORM_BUDGET", "SELLER_FUNDED"])
    .default("BANK_TRANSFER"),
  paymentReference: z.string().max(120).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

const verifyFundingSchema = z.object({
  fundingId: z.string().min(1),
  approve: z.boolean(),
  notes: z.string().max(1000).optional().nullable(),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const GET = withApiHandler(
  async (_request: Request, context: any) => {
    const sponsorId = context?.params?.id;
    if (!isObjectId(sponsorId)) {
      return formatResponse(false, null, "Invalid sponsor ID", 400);
    }

    const sponsor = await prisma.benefitSponsor.findUnique({ where: { id: sponsorId } });
    if (!sponsor) return formatResponse(false, null, "Sponsor not found", 404);

    if (!isGlobalAdmin(context.user.role) && sponsor.ownerUserId !== context.user.id) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const fundings = await prisma.benefitSponsorFunding.findMany({
      where: { sponsorId },
      include: { programme: { select: { id: true, name: true, benefitType: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return formatResponse(true, { fundings }, "Sponsor funding records retrieved", 200);
  },
  { requireAuth: true, requireTenant: false }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const sponsorId = context?.params?.id;
    if (!isObjectId(sponsorId)) {
      return formatResponse(false, null, "Invalid sponsor ID", 400);
    }

    const sponsor = await prisma.benefitSponsor.findUnique({ where: { id: sponsorId } });
    if (!sponsor) return formatResponse(false, null, "Sponsor not found", 404);

    if (!isGlobalAdmin(context.user.role) && sponsor.ownerUserId !== context.user.id) {
      return formatResponse(false, null, "Forbidden: you do not own this sponsor account", 403);
    }

    const parsed = await parseJsonBody(request, createFundingSchema);
    if (!parsed.success) return parsed.response;

    try {
      const funding = await recordSponsorFunding({
        sponsorId,
        programmeId: parsed.data.programmeId,
        companyId: sponsor.companyId,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        fundingSource: parsed.data.fundingSource,
        paymentReference: parsed.data.paymentReference,
        notes: parsed.data.notes,
        actorUserId: context.user.id,
        actorRole: context.user.role,
      });

      return formatResponse(
        true,
        funding,
        "Funding deposit recorded and queued for verification",
        201
      );
    } catch (err: any) {
      return formatResponse(false, null, err?.message || "Failed to record funding", 400);
    }
  },
  { requireAuth: true, requireTenant: false }
);

export const PATCH = withApiHandler(
  async (request: Request, context: any) => {
    if (!isGlobalAdmin(context.user.role)) {
      return formatResponse(false, null, "Only platform administrators can verify sponsor funding", 403);
    }

    const parsed = await parseJsonBody(request, verifyFundingSchema);
    if (!parsed.success) return parsed.response;

    if (!isObjectId(parsed.data.fundingId)) {
      return formatResponse(false, null, "Invalid fundingId", 400);
    }

    try {
      const updated = await verifySponsorFunding({
        fundingId: parsed.data.fundingId,
        verifiedByUserId: context.user.id,
        actorRole: context.user.role,
        approve: parsed.data.approve,
        notes: parsed.data.notes,
      });

      return formatResponse(
        true,
        updated,
        parsed.data.approve ? "Sponsor funding verified and allocated" : "Sponsor funding rejected",
        200
      );
    } catch (err: any) {
      return formatResponse(false, null, err?.message || "Failed to verify funding", 400);
    }
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"],
  }
);
