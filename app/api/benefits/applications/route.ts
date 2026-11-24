/**
 * app/api/benefits/applications/route.ts
 *
 * Grant & Scholarship application listing and submission.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { submitBenefitApplication } from "@/lib/benefits/applicationService";
import { isObjectId } from "@/lib/benefits/types";

const submitSchema = z.object({
  programmeId: z.string().min(1),
  resourceType: z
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
    ])
    .optional(),
  resourceId: z.string().optional().nullable(),
  requestedAmount: z.number().min(0).optional(),
  applicantPhone: z.string().max(40).optional().nullable(),
  statement: z.string().max(5000).optional().nullable(),
  supportingDocuments: z
    .array(
      z.object({
        name: z.string(),
        url: z.string().url(),
        mimeType: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  eligibilityAnswers: z.record(z.any()).optional().nullable(),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const GET = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") || "mine"; // mine | manage
    const status = url.searchParams.get("status");
    const programmeId = url.searchParams.get("programmeId");
    const companyId = url.searchParams.get("companyId");
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "25", 10) || 25));

    const where: any = {};

    if (scope === "manage") {
      if (isGlobalAdmin(user.role)) {
        if (isObjectId(companyId)) where.companyId = companyId;
      } else {
        // Check if reviewing as company admin/educator OR as sponsor owner
        const ownedSponsors = await prisma.benefitSponsor.findMany({
          where: { ownerUserId: user.id },
          select: { id: true },
        });
        const sponsorIds = ownedSponsors.map((s) => s.id);
        const resolved = await resolveAuthorizedCompany(user, companyId);

        const orFilters: any[] = [];
        if (resolved.authorized && resolved.companyId) {
          orFilters.push({ companyId: resolved.companyId });
        }
        if (sponsorIds.length > 0) {
          orFilters.push({ programme: { sponsorId: { in: sponsorIds } } });
        }
        if (orFilters.length === 0) {
          return formatResponse(false, null, "Forbidden: reviewer authorization required", 403);
        }
        where.OR = orFilters;
      }
    } else {
      where.applicantUserId = user.id;
    }

    if (status && status !== "ALL") where.status = status.toUpperCase();
    if (isObjectId(programmeId)) where.programmeId = programmeId;

    const [applications, total] = await Promise.all([
      prisma.benefitApplication.findMany({
        where,
        include: {
          programme: {
            select: {
              id: true,
              name: true,
              benefitType: true,
              mechanism: true,
              fundingMode: true,
              currency: true,
              sponsor: { select: { id: true, name: true } },
            },
          },
          awards: {
            select: {
              id: true,
              awardCode: true,
              awardedAmount: true,
              utilizedAmount: true,
              status: true,
              expiresAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.benefitApplication.count({ where }),
    ]);

    return formatResponse(
      true,
      { applications, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
      "Applications retrieved",
      200
    );
  },
  { requireAuth: true, requireTenant: false }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const parsed = await parseJsonBody(request, submitSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    if (!isObjectId(data.programmeId)) {
      return formatResponse(false, null, "Valid programmeId is required", 400);
    }

    try {
      const result = await submitBenefitApplication({
        programmeId: data.programmeId,
        applicantUserId: user.id,
        applicantEmail: user.email || "user@ghuba.local",
        applicantName: user.name || user.email || "Applicant",
        applicantPhone: data.applicantPhone,
        resourceType: data.resourceType,
        resourceId: data.resourceId,
        requestedAmount: data.requestedAmount,
        statement: data.statement,
        supportingDocuments: data.supportingDocuments,
        eligibilityAnswers: data.eligibilityAnswers,
        idempotencyKey: request.headers.get("idempotency-key") || undefined,
      });

      return formatResponse(
        true,
        result.application,
        result.duplicate ? "Application already submitted" : "Application submitted successfully",
        result.duplicate ? 200 : 201
      );
    } catch (err: any) {
      return formatResponse(false, null, err?.message || "Failed to submit application", 400);
    }
  },
  { requireAuth: true, requireTenant: false }
);
