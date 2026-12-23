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

// PUT /api/admin/library/issuance/[id]
const updateIssuanceLogic = async (request: Request, context: any) => {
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

  const existing = await prisma.libraryIssuance.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Issuance not found in this company.", 404);
  }

  const updated = await prisma.libraryIssuance.update({
    where: { id },
    data: {
      status: body.status || existing.status,
      dueDate: body.dueDate ? new Date(body.dueDate) : existing.dueDate,
      returnDate: body.returnDate ? new Date(body.returnDate) : existing.returnDate,
      isDamaged: body.isDamaged !== undefined ? Boolean(body.isDamaged) : existing.isDamaged,
    },
    include: {
      book: true,
      libraryMember: {
        include: {
          student: true,
          educator: { include: { user: true } },
        },
      },
    },
  });

  return formatResponse(true, updated, "Issuance record updated", 200);
};

export const PUT = withApiHandler(updateIssuanceLogic, { requireAuth: true, requiredPermissions: ["school.manage"] });

// DELETE /api/admin/library/issuance/[id]
const deleteIssuanceLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.libraryIssuance.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Issuance not found in this company.", 404);
  }

  // Delete fines attached to this issuance first
  await prisma.libraryFine.deleteMany({ where: { issuanceId: id } });

  await prisma.libraryIssuance.delete({
    where: { id },
  });

  return formatResponse(true, null, "Issuance record deleted", 200);
};

export const DELETE = withApiHandler(deleteIssuanceLogic, { requireAuth: true, requiredPermissions: ["school.manage"] });
