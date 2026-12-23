import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface RouteParams {
  params: Promise<{ id: string }>;
}

// PUT /api/admin/library/members/[id]
const updateMemberLogic = async (request: Request, context: any) => {
  const { id } = await (context.params || context);
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.libraryMember.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Member not found in this company.", 404);
  }

  const updatedMember = await prisma.libraryMember.update({
    where: { id },
    data: {
      status: body.status || existing.status,
    },
    include: {
      student: true,
      educator: { include: { user: true } },
    },
  });

  return formatResponse(true, updatedMember, "Member updated successfully", 200);
};

export const PUT = withApiHandler(updateMemberLogic, { requireAuth: true, requiredPermissions: ["school.manage"] });

// DELETE /api/admin/library/members/[id]
const deleteMemberLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.libraryMember.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Member not found in this company.", 404);
  }

  await prisma.libraryMember.delete({
    where: { id },
  });

  return formatResponse(true, null, "Member removed successfully", 200);
};

export const DELETE = withApiHandler(deleteMemberLogic, { requireAuth: true, requiredPermissions: ["school.manage"] });
