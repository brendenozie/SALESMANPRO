import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { cacheDel } from "@/lib/cache";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const createMilestoneSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(2, "Milestone title is required").max(160),
  description: z.string().trim().max(1000).optional().nullable(),
  dueDate: z.string().optional().nullable(),
  progress: z.number().int().min(0).max(100).default(0),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "DELAYED"]).default("PENDING"),
});

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant companyId is required", 400);
    }
    if (!hasNonprofitCapability(context.user, "PROJECT_MANAGE", context.permissions) && !context.authContext?.isCompanyOwner) {
      return formatResponse(false, null, "Forbidden: Insufficient permissions to manage milestones", 403);
    }

    const parsed = await parseJsonBody(request, createMilestoneSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    if (!isValidObjectId(data.projectId)) {
      return formatResponse(false, null, "Invalid project ID", 400);
    }

    const project = await prisma.project.findFirst({
      where: { id: data.projectId, companyId },
      select: { id: true },
    });
    if (!project) {
      return formatResponse(false, null, "Project not found", 404);
    }

    const isCompleted = data.status === "COMPLETED" || data.progress === 100;
    const milestone = await prisma.projectMilestone.create({
      data: {
        companyId,
        projectId: project.id,
        title: data.title,
        description: data.description || null,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        progress: isCompleted ? 100 : data.progress,
        status: isCompleted ? "COMPLETED" : data.status,
        completedAt: isCompleted ? new Date() : null,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:projects:*`);
    } catch {}

    return formatResponse(true, milestone, "Milestone created", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { projectId: "project" } },
);
