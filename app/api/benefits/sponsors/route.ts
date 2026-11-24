/**
 * app/api/benefits/sponsors/route.ts
 *
 * Sponsor profile management (Individual, Business, NGO, Foundation,
 * Educational Institution, Corporate, Platform).
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { recordBenefitAudit } from "@/lib/benefits/auditService";
import { computeRemainingSponsorFunding } from "@/lib/benefits/fundingService";
import { isObjectId, normalizeEmail } from "@/lib/benefits/types";

const createSponsorSchema = z.object({
  companyId: z.string().optional().nullable(),
  name: z.string().min(2).max(160),
  sponsorType: z
    .enum([
      "INDIVIDUAL",
      "BUSINESS",
      "NGO",
      "FOUNDATION",
      "EDUCATIONAL_INSTITUTION",
      "CORPORATE",
      "PLATFORM",
    ])
    .default("BUSINESS"),
  description: z.string().max(2000).optional().nullable(),
  contactName: z.string().max(120).optional().nullable(),
  contactEmail: z.string().email(),
  contactPhone: z.string().max(40).optional().nullable(),
  websiteUrl: z.string().url().optional().nullable().or(z.literal("")),
  logoUrl: z.string().optional().nullable(),
  country: z.string().max(10).optional().default("KE"),
  currency: z.string().max(10).optional().default("KES"),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const GET = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const url = new URL(request.url);
    const mine = url.searchParams.get("mine") === "true";

    const where: any = {};
    if (!isGlobalAdmin(user.role) || mine) {
      where.ownerUserId = user.id;
    }

    const sponsors = await prisma.benefitSponsor.findMany({
      where,
      include: {
        _count: { select: { programmes: true, fundings: true, awards: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const enriched = sponsors.map((s) => ({
      ...s,
      remainingFunding: computeRemainingSponsorFunding(s),
    }));

    return formatResponse(true, { sponsors: enriched }, "Sponsors retrieved", 200);
  },
  { requireAuth: true, requireTenant: false }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const parsed = await parseJsonBody(request, createSponsorSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;
    const globalAdmin = isGlobalAdmin(user.role);

    const sponsor = await prisma.benefitSponsor.create({
      data: {
        companyId: isObjectId(data.companyId) ? data.companyId : user.companyId || undefined,
        ownerUserId: user.id,
        name: data.name,
        sponsorType: !globalAdmin && data.sponsorType === "PLATFORM" ? "CORPORATE" : data.sponsorType,
        description: data.description || undefined,
        contactName: data.contactName || user.name || undefined,
        contactEmail: normalizeEmail(data.contactEmail),
        contactPhone: data.contactPhone || undefined,
        websiteUrl: data.websiteUrl || undefined,
        logoUrl: data.logoUrl || undefined,
        country: data.country,
        currency: data.currency,
        status: globalAdmin ? "ACTIVE" : "PENDING",
        isVerified: globalAdmin,
        verifiedAt: globalAdmin ? new Date() : undefined,
        verifiedById: globalAdmin ? user.id : undefined,
      },
    });

    await recordBenefitAudit({
      companyId: sponsor.companyId,
      actorUserId: user.id,
      actorRole: user.role,
      action: "BENEFIT_SPONSOR_CREATED",
      entityType: "SPONSOR",
      entityId: sponsor.id,
      afterState: { name: sponsor.name, sponsorType: sponsor.sponsorType, status: sponsor.status },
    });

    return formatResponse(true, sponsor, "Sponsor profile created", 201);
  },
  { requireAuth: true, requireTenant: false }
);
