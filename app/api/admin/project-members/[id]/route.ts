import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/project-members/[id]/route.ts
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Define the expected shape for updating a project member
interface ProjectMemberUpdateData {
  role?: string;
}

// GET: Retrieve a single project member by ID
export const GET = withApiHandler(async (request: Request, { params, companyId }: any) => {

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!id) return formatResponse(false, null, "Project member ID is required.", 400);

    const cacheKey = buildTenantCacheKey(companyId!, "project-members", { id });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  const projectMember = await prisma.projectMember.findUnique({
    where: { id },
    include: { project: { select: { id: true, name: true } }, user: { select: { id: true, name: true, email: true } } },
  });

  if (!projectMember) return formatResponse(false, null, "Project member not found.", 404);

  try {
    if (projectMember) {
      await cacheSet(cacheKey, projectMember, 60);
    }
  } catch (e) {}

  return formatResponse(true, projectMember, "Project member fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "projectMember" } });

// PUT: Update a project member by ID
export const PUT = withApiHandler(async (request: Request, { params, companyId }: any) => {
  


  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const parsedBody = await parseJsonBody(request, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { role }: ProjectMemberUpdateData = parsedBody.data as any;

  if (!id) return formatResponse(false, null, "Project member ID is required for update.", 400);
  if (!role) return formatResponse(false, null, "Role is required for update.", 400);

  const updatedProjectMember = await prisma.projectMember.update({
    where: { id },
    data: { role },
  });

    try {
      await cacheDel(`tenant:${companyId}:project-members:*`);
      await cacheDel(`admin:project-members:*`);
    } catch (e) {}
    return formatResponse(true, updatedProjectMember, "Project member updated successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"], companyRecords: { id: "projectMember" } });

// DELETE: Remove a project member by ID
export const DELETE = withApiHandler(async (request: Request, { params, companyId }: any) => {
  
  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!id) return formatResponse(false, null, "Project member ID is required for deletion.", 400);

  await prisma.projectMember.delete({ where: { id } });
  
    try {
      await cacheDel(`tenant:${companyId}:project-members:*`);
      await cacheDel(`admin:project-members:*`);
    } catch (e) {}
    return formatResponse(true, null, "Project member deleted successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"], companyRecords: { id: "projectMember" } });

// POST not allowed
