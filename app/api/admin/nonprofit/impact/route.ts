import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { z } from "zod";

const indicatorSchema = z.object({
  name: z.string().min(2),
  unit: z.string().default("count"),
  projectId: z.string().optional().nullable(),
  baselineValue: z.number().default(0),
  targetValue: z.number().default(0),
  actualValue: z.number().default(0),
  measurementPeriod: z.string().optional().nullable(),
  evidenceNotes: z.string().optional().nullable(),
  isVerified: z.boolean().default(false),
  isPublic: z.boolean().default(false),
});

export const GET = withApiHandler(
  async (_request: Request, { companyId }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);

    const indicators = await prisma.impactIndicator.findMany({
      where: { companyId },
      include: { project: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return formatResponse(true, { data: indicators }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["reports.sales", "reports.finance", "services.view", "services.manage"], companyRecords: { projectId: "project" } }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "IMPACT_VERIFY", context.permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const raw = await request.json();
    const parsed = indicatorSchema.safeParse({
      ...raw,
      baselineValue: Number(raw.baselineValue || 0),
      targetValue: Number(raw.targetValue || 0),
      actualValue: Number(raw.actualValue || 0),
    });
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid indicator payload", 400);
    }

    const indicator = await prisma.impactIndicator.create({
      data: { companyId, ...parsed.data },
    });

    return formatResponse(true, { data: indicator }, "Impact indicator recorded", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { projectId: "project" } }
);
