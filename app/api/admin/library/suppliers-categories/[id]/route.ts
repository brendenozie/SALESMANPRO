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

// PUT /api/admin/library/suppliers-categories/[id]
const updateSupCatLogic = async (request: Request, context: any) => {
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

  const existing = await prisma.librarySupplierCategory.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Supplier category not found.", 404);
  }

  const updated = await prisma.librarySupplierCategory.update({
    where: { id },
    data: { name: body.name || existing.name },
  });

  return formatResponse(true, updated, "Supplier category updated", 200);
};

export const PUT = withApiHandler(updateSupCatLogic, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });

// DELETE /api/admin/library/suppliers-categories/[id]
const deleteSupCatLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.librarySupplierCategory.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Supplier category not found.", 404);
  }

  await prisma.librarySupplierCategory.delete({
    where: { id },
  });

  return formatResponse(true, null, "Supplier category deleted", 200);
};

export const DELETE = withApiHandler(deleteSupCatLogic, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });
