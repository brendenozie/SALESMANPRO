/**
 * app/api/admin/leads/bulk/route.ts
 *
 * Tenant-isolated Bulk Lead Operations:
 * - update_stage
 * - assign
 * - add_tag
 * - mark_dnc
 * - archive
 * - export_csv
 */

import prisma from "@/server/db/prismadb";
import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import {
  normalizeLeadStage,
  resolveAuthorizedCrmScope,
} from "@/lib/crm/constants";
import { LeadService } from "@/lib/crm/leadService";

const bulkActionSchema = z.object({
  scope: z.enum(["PLATFORM", "STORE"]).optional(),
  action: z.enum([
    "update_stage",
    "assign",
    "add_tag",
    "mark_dnc",
    "archive",
    "export_csv",
  ]),
  leadIds: z.array(objectIdSchema).min(1).max(500),
  stage: z.string().optional(),
  assignedToUserId: objectIdSchema.optional().nullable(),
  tag: z.string().trim().min(1).max(60).optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    const parsed = await parseJsonBody(req, bulkActionSchema);
    if (!parsed.success) return parsed.response;
    const { scope, action, leadIds, stage, assignedToUserId, tag } = parsed.data;

    const scopeRes = resolveAuthorizedCrmScope({
      requestedScope: scope,
      userRole: context.user?.role,
      companyId: context.companyId!,
    });
    if (scopeRes.forbidden) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const scopeWhere = LeadService.buildScopeWhere(
      scopeRes.effectiveCompanyId,
      scopeRes.scope
    );
    const where = { ...scopeWhere, id: { in: leadIds } };

    if (action === "export_csv") {
      const leads = await prisma.lead.findMany({
        where,
        orderBy: { createdAt: "desc" },
        select: {
          name: true,
          businessName: true,
          email: true,
          phone: true,
          businessType: true,
          city: true,
          source: true,
          stage: true,
          leadScore: true,
          scoreTier: true,
          consentStatus: true,
          createdAt: true,
        },
      });

      const header = [
        "Name",
        "Business Name",
        "Email",
        "Phone",
        "Category",
        "City",
        "Source",
        "Stage",
        "Score",
        "Tier",
        "Consent",
        "Created At",
      ].join(",");

      const escapeCsv = (v: any) =>
        `"${String(v ?? "").replace(/"/g, '""')}"`;

      const rows = leads.map((l) =>
        [
          l.name,
          l.businessName,
          l.email,
          l.phone,
          l.businessType,
          l.city,
          l.source,
          l.stage,
          l.leadScore,
          l.scoreTier,
          l.consentStatus,
          l.createdAt.toISOString(),
        ]
          .map(escapeCsv)
          .join(",")
      );

      return new NextResponse([header, ...rows].join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="salesmanpro-leads-${scopeRes.scope.toLowerCase()}.csv"`,
        },
      });
    }

    let affected = 0;

    if (action === "update_stage" && stage) {
      const normalized = normalizeLeadStage(stage);
      const res = await prisma.lead.updateMany({
        where,
        data: { stage: normalized, lastActivityAt: new Date() },
      });
      affected = res.count;
    } else if (action === "assign") {
      const res = await prisma.lead.updateMany({
        where,
        data: { assignedToUserId: assignedToUserId || null, lastActivityAt: new Date() },
      });
      affected = res.count;
    } else if (action === "add_tag" && tag) {
      const res = await prisma.lead.updateMany({
        where,
        data: { tag, tags: { push: tag }, lastActivityAt: new Date() },
      });
      affected = res.count;
    } else if (action === "mark_dnc") {
      const res = await prisma.lead.updateMany({
        where,
        data: {
          doNotContact: true,
          stage: "do_not_contact",
          leadScore: 0,
          scoreTier: "LOW",
        },
      });
      await prisma.campaignEnrollment.updateMany({
        where: { leadId: { in: leadIds }, status: "ACTIVE" },
        data: { status: "CANCELLED", exitedReason: "Marked Do Not Contact" },
      });
      affected = res.count;
    } else if (action === "archive") {
      const res = await prisma.lead.updateMany({
        where,
        data: { archivedAt: new Date() },
      });
      affected = res.count;
    }

    await LeadService.invalidateCache(scopeRes.effectiveCompanyId);
    return formatResponse(
      true,
      { affected, action },
      `Bulk action '${action}' applied to ${affected} lead(s).`,
      200
    );
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { leadIds: "lead", leadId: "lead", assignedToUserId: "user" } }
);
