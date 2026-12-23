import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { recordNonprofitAudit } from "@/lib/nonprofit/audit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (request: Request, { companyId }) => {
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId") || undefined;

    const cacheKey = buildTenantCacheKey(companyId, "project-members", { projectId });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const projectMembers = await prisma.projectMember.findMany({
      where: {
        project: { companyId },
        ...(projectId ? { projectId } : {}),
      },
      take: 200,
      include: {
        project: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    try {
      await cacheSet(cacheKey, projectMembers, 60);
    } catch {}

    return formatResponse(true, projectMembers, "Project members fetched successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { projectId: "project", userId: "user" } }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "PROJECT_MANAGE", context.permissions)) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const parsedBody = await parseJsonBody(request, portalPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { projectId, userId, role } = parsedBody.data as any;
    if (!projectId || !userId || !role) {
      return formatResponse(false, null, "Missing required fields: projectId, userId, and role are required.", 400);
    }

    const project = await prisma.project.findFirst({ where: { id: projectId, companyId } });
    if (!project) {
      return formatResponse(false, null, "Project not found in this organization.", 404);
    }

    try {
      const newProjectMember = await prisma.projectMember.create({
        data: { projectId, userId, role },
      });

      await recordNonprofitAudit({
        action: "PROJECT_MEMBER_ADDED",
        userId: user.id,
        companyId,
        entityType: "ProjectMember",
        entityId: newProjectMember.id,
        metadata: { projectId, memberUserId: userId, role },
      });

      try {
        await cacheDel(`tenant:${companyId}:project-members:*`);
      } catch {}

      return formatResponse(true, newProjectMember, "Project member created successfully", 201);
    } catch (error: any) {
      if (error.code === "P2002") {
        return formatResponse(false, null, "User is already a member of this project.", 409);
      }
      throw error;
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { projectId: "project", userId: "user" } }
);
