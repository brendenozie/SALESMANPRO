import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { cacheDel } from "@/lib/cache";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  dueDate: z.string().optional().nullable(),
  progress: z.number().int().min(0).max(100).optional(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "DELAYED"]).optional(),
});

export const PATCH = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const id = context.params?.id;
    if (!companyId) {
      return formatResponse(false, null, "Tenant companyId is required", 400);
    }
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid milestone ID", 400);
    }
    if (!hasNonprofitCapability(context.user, "PROJECT_MANAGE", context.permissions) && !context.authContext?.isCompanyOwner) {
      return formatResponse(false, null, "Forbidden: Insufficient permissions to update milestones", 403);
    }

    const existing = await prisma.projectMilestone.findFirst({
      where: { id, companyId },
    });
    if (!existing) {
      return formatResponse(false, null, "Milestone not found", 404);
    }

    const parsed = await parseJsonBody(request, updateMilestoneSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    const nextStatus =
      data.status ?? (data.progress === 100 ? "COMPLETED" : existing.status);
    const nextProgress =
      nextStatus === "COMPLETED" ? 100 : data.progress ?? existing.progress;

    const updated = await prisma.projectMilestone.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.dueDate !== undefined ? { dueDate: data.dueDate ? new Date(data.dueDate) : null } : {}),
        progress: nextProgress,
        status: nextStatus,
        completedAt: nextStatus === "COMPLETED" ? existing.completedAt || new Date() : null,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:projects:*`);
    } catch {}

    return formatResponse(true, updated, "Milestone updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { id: "projectMilestone" } },
);

export const DELETE = withApiHandler(
  async (_request: Request, context: any) => {
    const companyId = context.companyId;
    const id = context.params?.id;
    if (!companyId) {
      return formatResponse(false, null, "Tenant companyId is required", 400);
    }
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid milestone ID", 400);
    }
    if (!hasNonprofitCapability(context.user, "PROJECT_MANAGE", context.permissions) && !context.authContext?.isCompanyOwner) {
      return formatResponse(false, null, "Forbidden: Insufficient permissions to delete milestones", 403);
    }

    const existing = await prisma.projectMilestone.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Milestone not found", 404);
    }

    await prisma.projectMilestone.delete({ where: { id: existing.id } });

    try {
      await cacheDel(`tenant:${companyId}:projects:*`);
    } catch {}

    return formatResponse(true, null, "Milestone deleted", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { id: "projectMilestone" } },
);
