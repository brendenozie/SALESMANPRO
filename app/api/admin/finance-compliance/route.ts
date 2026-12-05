import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { roundMoney } from "@/lib/finance/accountingEngine";
import { emitFinanceLegalNotification } from "@/lib/finance/autoPostLedger";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
    export const GET = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const { searchParams } = new URL(req.url);
          const search = (searchParams.get("search") || "").trim();
          const status = searchParams.get("status");
          const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
          const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "25", 10) || 25));
          const skip = (page - 1) * limit;

          const where: any = {
            companyId,
            ...(status && status !== "ALL" ? { status } : {}),
            ...(search
              ? {
                  OR: [
                    { title: { contains: search, mode: "insensitive" } },
                    { framework: { contains: search, mode: "insensitive" } },
                    { department: { contains: search, mode: "insensitive" } },
                    { ownerName: { contains: search, mode: "insensitive" } },
                  ],
                }
              : {}),
          };

          const now = new Date();
          const [obligations, total, overdue] = await Promise.all([
            prisma.complianceObligation.findMany({
              where,
              orderBy: [{ dueDate: "asc" }],
              skip,
              take: limit,
            }),
            prisma.complianceObligation.count({ where }),
            prisma.complianceObligation.findMany({
              where: { companyId, dueDate: { lt: now }, status: { not: "COMPLIANT" } },
              take: 5,
              orderBy: { dueDate: "asc" },
            }),
          ]);

          const overdueCount = await prisma.complianceObligation.count({
            where: { companyId, dueDate: { lt: now }, status: { not: "COMPLIANT" } },
          });

          for (const o of overdue) {
            emitFinanceLegalNotification({
              companyId,
              title: `Overdue Compliance Obligation: ${o.title}`,
              message: `${o.framework} obligation was due on ${new Date(o.dueDate).toLocaleDateString()} (Risk: ${o.riskSeverity}).`,
              eventType: "COMPLIANCE_OVERDUE",
              severity: o.riskSeverity === "CRITICAL" || o.riskSeverity === "HIGH" ? "CRITICAL" : "WARNING",
              resourceType: "compliance",
              resourceId: o.id,
              idempotencyKey: `compliance-overdue-${o.id}-${new Date(o.dueDate).toISOString().slice(0, 10)}`,
            }).catch(() => { });
          }

          return formatResponse(
            true,
            {
              obligations,
              overdueCount,
              meta: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
              },
            },
            "Compliance obligations retrieved",
            200
          );
    } catch (error: any) {
    console.error("Compliance GET error:", error);
    return formatResponse(false, null, "Failed to load compliance register", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;

          const {
            title,
            framework,
            department,
            ownerName,
            dueDate,
            reviewFrequency,
            riskSeverity,
            financialExposure,
            evidenceUrl,
            notes,
          } = body;

          if (!title || !framework || !dueDate) {
            return formatResponse(false, null, "title, framework, and dueDate are required", 400);
          }

          const obligation = await prisma.complianceObligation.create({
            data: {
              companyId,
              title: String(title).trim(),
              framework: String(framework).trim(),
              department: department ? String(department).trim() : "Legal & Compliance",
              ownerName: ownerName ? String(ownerName).trim() : null,
              dueDate: new Date(dueDate),
              reviewFrequency: reviewFrequency || "QUARTERLY",
              status: "PENDING",
              riskSeverity: riskSeverity || "MEDIUM",
              financialExposure: roundMoney(Number(financialExposure || 0)),
              evidenceUrl: evidenceUrl || null,
              notes: notes || null,
            },
          });

          try {
            await prisma.auditLog.create({
              data: {
                action: "COMPLIANCE_OBLIGATION_CREATED",
                userId: context.user!.id,
                details: JSON.stringify({ companyId, id: obligation.id, title: obligation.title, framework: obligation.framework }),
              },
            });
          } catch (e) { }

      return formatResponse(true, { obligation }, "Compliance obligation created", 201);
  } catch (error: any) {
    console.error("Compliance POST error:", error);
    return formatResponse(false, null, "Failed to create compliance obligation", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);

    export const PATCH = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;

          const { id, status, evidenceUrl, notes, riskSeverity } = body;
          if (!id || !isValidObjectId(id)) {
            return formatResponse(false, null, "Valid obligation id is required", 400);
          }

          const existing = await prisma.complianceObligation.findFirst({ where: { id, companyId } });
          if (!existing) {
            return formatResponse(false, null, "Compliance obligation not found", 404);
          }

          const updated = await prisma.complianceObligation.update({
            where: { id },
            data: {
              ...(status && { status }),
              ...(status === "COMPLIANT" && { completedAt: new Date() }),
              ...(evidenceUrl !== undefined && { evidenceUrl }),
              ...(notes !== undefined && { notes }),
              ...(riskSeverity && { riskSeverity }),
            },
          });

            if (status && status !== existing.status) {
              try {
                await prisma.auditLog.create({
                  data: {
                    action: `COMPLIANCE_STATUS_${status}`,
                    userId: context.user!.id,
                    details: JSON.stringify({
                      companyId,
                      id: existing.id,
                      title: existing.title,
                      previousStatus: existing.status,
                      newStatus: status,
                    }),
                  },
                });
              } catch (e) { }
            }

            return formatResponse(true, { obligation: updated }, "Compliance obligation updated", 200);
          } catch (error: any) {
            return formatResponse(false, null, "Failed to update compliance obligation", 500);
          }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);
