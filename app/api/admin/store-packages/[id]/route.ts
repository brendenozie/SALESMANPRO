import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";
import {
  deleteStorePackage,
  getStorePackageById,
  updateStorePackage,
} from "@/lib/packages/packageService";

const updatePackageSchema = z.object({}).passthrough();

async function handleGet(request: Request, context: any) {
  const { id } = context.params || {};
  const companyId = context.companyId || context.user?.companyId;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid ID format", 400);
  if (!companyId) return formatResponse(false, null, "Tenant context required.", 403);

  const pkg = await getStorePackageById(id, companyId);
  if (!pkg) return formatResponse(false, null, "Package not found.", 404);

  return formatResponse(true, pkg, "Package fetched successfully", 200);
}

async function handlePut(request: Request, context: any) {
  const { id } = context.params || {};
  const companyId = context.companyId || context.user?.companyId;
  const actorUserId = context.user?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid ID format", 400);
  if (!companyId) return formatResponse(false, null, "Tenant context required.", 403);

  const parsed = await parseJsonBody(request, updatePackageSchema);
  if (!parsed.success) return parsed.response;

  const updated = await updateStorePackage(id, companyId, parsed.data as any, actorUserId);
  if (!updated) return formatResponse(false, null, "Package not found.", 404);

  return formatResponse(true, updated, "Package updated successfully", 200);
}

async function handleDelete(request: Request, context: any) {
  const { id } = context.params || {};
  const companyId = context.companyId || context.user?.companyId;
  const actorUserId = context.user?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid ID format", 400);
  if (!companyId) return formatResponse(false, null, "Tenant context required.", 403);

  const result = await deleteStorePackage(id, companyId, actorUserId);
  if (!result) return formatResponse(false, null, "Package not found.", 404);

  return formatResponse(true, result, "Package removed successfully", 200);
}

export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.view"],
});

export const PUT = withApiHandler(handlePut, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.edit"],
});

export const DELETE = withApiHandler(handleDelete, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.delete"],
});
