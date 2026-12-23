import { ownsRecords } from "@/lib/auth/tenantRecords";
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

// PUT /api/admin/library/suppliers/[id]
const updateSupLogic = async (request: Request, context: any) => {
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

  const existing = await prisma.librarySupplier.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Supplier not found in this company.", 404);
  }

  if (!(await ownsRecords(companyId, "librarySupplierCategory", body.categoryId))) {
    return formatResponse(false, null, "Category not found", 404);
  }

  const updated = await prisma.librarySupplier.update({
    where: { id },
    data: {
      name: body.name !== undefined ? body.name : existing.name,
      contactEmail: body.contactEmail !== undefined ? body.contactEmail : existing.contactEmail,
      phone: body.phone !== undefined ? body.phone : existing.phone,
      address: body.address !== undefined ? body.address : existing.address,
      categoryId: body.categoryId !== undefined ? body.categoryId : existing.categoryId,
      leadTime: body.leadTime !== undefined ? body.leadTime : existing.leadTime,
      reliability: body.reliability !== undefined ? Number(body.reliability) : existing.reliability,
      status: body.status !== undefined ? body.status : existing.status,
    },
  });

  return formatResponse(true, updated, "Supplier updated successfully", 200);
};

export const PUT = withApiHandler(updateSupLogic, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });

// DELETE /api/admin/library/suppliers/[id]
const deleteSupLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.librarySupplier.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Supplier not found in this company.", 404);
  }

  await prisma.librarySupplier.delete({
    where: { id },
  });

  return formatResponse(true, null, "Supplier removed successfully", 200);
};

export const DELETE = withApiHandler(deleteSupLogic, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });
