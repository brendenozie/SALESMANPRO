import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
// app/api/admin/projects/[id]/route.ts
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

export type ProjectStatus =
  | "PLANNING"
  | "ONGOING"
  | "COMPLETED"
  | "ARCHIVED"
  | "CANCELLED";

interface ProjectUpdateData {
  name?: string;
  description?: string | null;
  objectives?: string | null;
  category?: string | null;
  location?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status?: ProjectStatus;
  budget?: number | null;
  mediaUrls?: string | null;
  isPublic?: boolean;
  isFeatured?: boolean;
  clientName?: string | null;
  deliverables?: string | null;
  outcomes?: string | null;
  documentUrls?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
}

export const GET = withApiHandler(
  async (_request: Request, context) => {
    const { id } = context.params;
    const companyId = context.companyId;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);

    const cacheKey = buildTenantCacheKey(companyId, "projects", { id });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const project = await prisma.project.findFirst({
      where: { id, companyId },
      include: {
        milestones: { orderBy: { dueDate: "asc" } },
        tasks: true,
        events: true,
        donations: { where: { status: "SUCCESS" }, select: { id: true, amount: true, currency: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    if (!project) return formatResponse(false, null, "Project not found", 404);

    try {
      await cacheSet(cacheKey, project, 60);
    } catch {}

    return formatResponse(true, project, "Project fetched successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "project" } },
);

export const PUT = withApiHandler(
  async (request: Request, context: any) => {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!hasNonprofitCapability(context.user, "PROJECT_MANAGE", context.permissions) && !context.authContext?.isCompanyOwner) {
      return formatResponse(false, null, "Forbidden: Insufficient permissions to update projects", 403);
    }

    const existing = await prisma.project.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) return formatResponse(false, null, "Project not found", 404);

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body: ProjectUpdateData = parsed_body.data as any;
    const {
      name,
      description,
      objectives,
      category,
      location,
      startDate,
      endDate,
      status,
      budget,
      mediaUrls,
      isPublic,
      isFeatured,
      clientName,
      deliverables,
      outcomes,
      documentUrls,
      seoTitle,
      seoDescription,
    } = body;

    const dataToUpdate: Record<string, any> = {};
    if (name !== undefined) dataToUpdate.name = name;
    if (description !== undefined) dataToUpdate.description = description;
    if (objectives !== undefined) dataToUpdate.objectives = objectives;
    if (category !== undefined) dataToUpdate.category = category;
    if (location !== undefined) dataToUpdate.location = location;
    if (startDate !== undefined)
      dataToUpdate.startDate = startDate ? new Date(startDate) : null;
    if (endDate !== undefined)
      dataToUpdate.endDate = endDate ? new Date(endDate) : null;
    if (status !== undefined) dataToUpdate.status = status;
    if (budget !== undefined) dataToUpdate.budget = budget;
    if (mediaUrls !== undefined) dataToUpdate.mediaUrls = mediaUrls;
    if (isPublic !== undefined) dataToUpdate.isPublic = Boolean(isPublic);
    if (isFeatured !== undefined) dataToUpdate.isFeatured = Boolean(isFeatured);
    if (clientName !== undefined) dataToUpdate.clientName = clientName;
    if (deliverables !== undefined) dataToUpdate.deliverables = deliverables;
    if (outcomes !== undefined) dataToUpdate.outcomes = outcomes;
    if (documentUrls !== undefined) dataToUpdate.documentUrls = documentUrls;
    if (seoTitle !== undefined) dataToUpdate.seoTitle = seoTitle;
    if (seoDescription !== undefined) dataToUpdate.seoDescription = seoDescription;

    try {
      const updatedProject = await prisma.project.update({
        where: { id },
        data: dataToUpdate,
        include: {
          milestones: { orderBy: { dueDate: "asc" } },
        },
      });

      try {
        await cacheDel(`tenant:${companyId}:projects:*`);
        await cacheDel(`admin:projects:*`);
        await revalidateCompanyCache(companyId);
      } catch {}

      return formatResponse(
        true,
        updatedProject,
        "Project updated successfully",
        200,
      );
    } catch (error: any) {
      if (error.code === "P2025") {
        return formatResponse(false, null, "Project not found", 404);
      }
      if (error.code === "P2002") {
        return formatResponse(
          false,
          null,
          "A project with similar details already exists.",
          409,
        );
      }
      throw error;
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { id: "project" } },
);

export const DELETE = withApiHandler(
  async (_request: Request, context) => {
    const { id } = context.params;
    const companyId = context.companyId;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    if (!companyId) return formatResponse(false, null, "Tenant companyId is required", 400);
    if (!hasNonprofitCapability(context.user, "PROJECT_MANAGE", context.permissions) && !context.authContext?.isCompanyOwner) {
      return formatResponse(false, null, "Forbidden: Insufficient permissions to delete projects", 403);
    }

    try {
      const existing = await prisma.project.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) return formatResponse(false, null, "Project not found", 404);

      await prisma.project.delete({ where: { id: existing.id } });

      try {
        await cacheDel(`tenant:${companyId}:projects:*`);
        await cacheDel(`admin:projects:*`);
        await revalidateCompanyCache(companyId);
      } catch {}
      return formatResponse(true, null, "Project deleted successfully", 200);
    } catch (error: any) {
      if (error.code === "P2025") {
        return formatResponse(false, null, "Project not found", 404);
      }
      throw error;
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { id: "project" } },
);
