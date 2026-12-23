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

// PUT /api/admin/library/categories/[id]
const updateCategoryLogic = async (request: Request, context: any) => {
  const { id } = await (context.params || context);
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { name } = body;

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.libraryCategory.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Category not found in this company.", 404);
  }

  const updatedCategory = await prisma.libraryCategory.update({
    where: { id },
    data: { name },
  });

  try {
    await cacheDel(`tenant:${companyId}:libraryCategories:*`);
    await cacheDel(`admin:libraryCategories:*`);
  } catch (e) {}

  return formatResponse(true, updatedCategory, "Category updated successfully", 200);
};

export const PUT = withApiHandler(updateCategoryLogic, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });

// DELETE /api/admin/library/categories/[id]
const deleteCategoryLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.libraryCategory.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return formatResponse(false, null, "Category not found in this company.", 404);
  }

  await prisma.libraryCategory.delete({
    where: { id },
  });

  try {
    await cacheDel(`tenant:${companyId}:libraryCategories:*`);
    await cacheDel(`admin:libraryCategories:*`);
  } catch (e) {}

  return formatResponse(true, null, "Category removed from archive", 200);
};

export const DELETE = withApiHandler(deleteCategoryLogic, { requireAuth: true, requiredPermissions: ["school.manage", "inventory.edit"] });
