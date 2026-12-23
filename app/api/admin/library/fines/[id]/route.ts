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

// PUT /api/admin/library/fines/[id]
const updateFineLogic = async (request: Request, context: any) => {
  const { id } = await (context.params || context);
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const existing = await prisma.libraryFine.findFirst({
    where: {
      id,
      ...(companyId ? { issuance: { companyId } } : {}),
    },
  });
  if (!existing) {
    return formatResponse(false, null, "Fine record not found.", 404);
  }

  const updatedFine = await prisma.libraryFine.update({
    where: { id },
    data: {
      amount: body.amount !== undefined ? Number(body.amount) : existing.amount,
      status: body.status || existing.status,
      paidDate: body.status === 'PAID' ? new Date() : (body.paidDate ? new Date(body.paidDate) : null),
      reason: body.reason !== undefined ? body.reason : existing.reason,
    },
  });

  return formatResponse(true, updatedFine, "Fine record updated", 200);
};

export const PUT = withApiHandler(updateFineLogic, { requireAuth: true, requiredPermissions: ["school.manage"] });

// DELETE /api/admin/library/fines/[id]
const deleteFineLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  

  const existing = await prisma.libraryFine.findFirst({
    where: {
      id,
      ...(companyId ? { issuance: { companyId } } : {}),
    },
  });
  if (!existing) {
    return formatResponse(false, null, "Fine record not found.", 404);
  }

  await prisma.libraryFine.delete({
    where: { id },
  });

  return formatResponse(true, null, "Fine record removed", 200);
};

export const DELETE = withApiHandler(deleteFineLogic, { requireAuth: true, requiredPermissions: ["school.manage"] });
