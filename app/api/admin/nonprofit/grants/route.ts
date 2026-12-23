import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

const grantSchema = z.object({
  title: z.string().min(2),
  funderName: z.string().min(2),
  programId: z.string().optional().nullable(),
  projectId: z.string().optional().nullable(),
  amountRequested: z.number().nonnegative().default(0),
  amountAwarded: z.number().nonnegative().default(0),
  currency: z.string().min(3).max(5).default("KES"),
  status: z.enum(["IDENTIFIED", "DRAFTING", "SUBMITTED", "AWARDED", "ACTIVE", "REPORTING", "CLOSED", "REJECTED"]).default("IDENTIFIED"),
  reportingDeadline: z.string().optional().nullable(),
  conditions: z.string().optional().nullable(),
});

export const GET = withApiHandler(
  async (_request: Request, { companyId, user, permissions }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!hasNonprofitCapability(user, "GRANT_MANAGE", permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const [grants, sponsors] = await Promise.all([
      prisma.grant.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.sponsor.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: 200 }),
    ]);

    return formatResponse(true, { grants, sponsors }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { projectId: "project", programId: "program" } }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "GRANT_MANAGE", (context as any).permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const raw = await request.json();
    const parsed = grantSchema.safeParse({
      ...raw,
      amountRequested: Number(raw.amountRequested || 0),
      amountAwarded: Number(raw.amountAwarded || 0),
    });
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid grant payload", 400);
    }

    const d = parsed.data;
    const grant = await prisma.grant.create({
      data: {
        companyId,
        title: d.title,
        funderName: d.funderName,
        programId: d.programId || null,
        projectId: d.projectId || null,
        amountRequested: d.amountRequested,
        amountAwarded: d.amountAwarded,
        currency: d.currency,
        status: d.status,
        reportingDeadline: d.reportingDeadline ? new Date(d.reportingDeadline) : null,
        conditions: d.conditions || null,
      },
    });

    await recordNonprofitAudit({
      action: "GRANT_CREATED",
      userId: user.id,
      companyId,
      entityType: "Grant",
      entityId: grant.id,
    });

    return formatResponse(true, { data: grant }, "Grant created", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { projectId: "project", programId: "program" } }
);
