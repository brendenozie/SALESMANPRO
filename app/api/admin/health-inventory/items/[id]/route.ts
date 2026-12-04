import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function validateInventoryAccess(
  authorizedCompanyId: string | undefined,
  requestedIdentifier: string | null | undefined,
  userRole: string | undefined,
  itemId: string,
) {
  const resolved = await resolveAuthorizedHealthcareCompany(
    authorizedCompanyId,
    requestedIdentifier,
    userRole,
  );
  if (resolved.error) {
    return { errorResponse: resolved.error, companyId: null, item: null };
  }
  const companyId = resolved.company.id;

  const item = await prisma.inventoryItem.findUnique({
    where: { id: itemId, companyId },
    select: { id: true, quantity: true },
  });

  if (!item) {
    return {
      errorResponse: formatResponse(
        false,
        null,
        "Inventory item not found or not associated with this company",
        404,
      ),
      companyId,
      item: null,
    };
  }

  return { errorResponse: null, companyId, item };
}

async function getInventoryItem(
  request: Request,
  context: { params: { adminSlug?: string; id: string }; companyId?: string; user?: any },
) {
  const { adminSlug, id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const { searchParams } = new URL(request.url);
  const requestedIdentifier =
    adminSlug || searchParams.get("companyId") || searchParams.get("slug");

  const validation = await validateInventoryAccess(
    context.companyId,
    requestedIdentifier,
    context.user?.role,
    id,
  );
  if (validation.errorResponse || !validation.companyId) {
    return validation.errorResponse!;
  }
  const companyId = validation.companyId;

  const cacheKey = buildTenantCacheKey(companyId, "items", { id });
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const inventoryItem = await prisma.inventoryItem.findUnique({
    where: { id },
    select: {
      id: true,
      quantity: true,
      reorderThreshold: true,
      createdAt: true,
      updatedAt: true,
      product: {
        select: {
          id: true,
          name: true,
          description: true,
          productCategory: { select: { name: true } },
        },
      },
      inventoryLogs: {
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
  });

  if (!inventoryItem) {
    return formatResponse(false, null, "Inventory item not found.", 404);
  }

  const formattedItem = {
    ...inventoryItem,
    name: inventoryItem.product?.name || "N/A",
    category: inventoryItem.product?.productCategory?.name || "Uncategorized",
    minStock: inventoryItem.reorderThreshold || 0,
    lastUpdated: inventoryItem.updatedAt
      ? new Date(inventoryItem.updatedAt).toISOString().split("T")[0]
      : "N/A",
    logs: inventoryItem.inventoryLogs.map((log) => ({
      ...log,
      createdAt: log.createdAt ? new Date(log.createdAt).toLocaleString() : "N/A",
    })),
  };

  try {
    await cacheSet(cacheKey, formattedItem, 60);
  } catch (e) {}

  return formatResponse(true, formattedItem, "Inventory item details fetched successfully", 200);
}

async function updateInventoryItem(
  request: Request,
  context: { params: { adminSlug?: string; id: string }; companyId?: string; user?: any },
) {
  const { adminSlug, id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { quantity, reorderThreshold, companyId: bodyCompanyId } = body;

  const validation = await validateInventoryAccess(
    context.companyId,
    adminSlug || bodyCompanyId,
    context.user?.role,
    id,
  );
  if (validation.errorResponse || !validation.companyId) {
    return validation.errorResponse!;
  }
  const companyId = validation.companyId;
  const itemToUpdate = validation.item!;

  const updateData: any = { updatedAt: new Date() };
  if (quantity !== undefined) updateData.quantity = parseInt(quantity, 10);
  if (reorderThreshold !== undefined)
    updateData.reorderThreshold = parseInt(reorderThreshold, 10);

  if (Object.keys(updateData).length === 1 && updateData.updatedAt) {
    return formatResponse(false, null, "No valid fields provided for update.", 400);
  }

  const updatedItem = await prisma.inventoryItem.update({
    where: { id },
    data: updateData,
  });

  if (quantity !== undefined && parseInt(quantity, 10) !== itemToUpdate.quantity) {
    const delta = parseInt(quantity, 10) - itemToUpdate.quantity;
    await prisma.inventoryLog.create({
      data: {
        inventoryId: updatedItem.id,
        action: "MANUAL_ADJUSTMENT",
        quantity: delta,
        userId: context.user?.id,
        details: `Manual stock adjustment to ${updatedItem.quantity}`,
      },
    });
  }

  try {
    await cacheDel(`tenant:${companyId}:items:*`);
    await cacheDel(`tenant:${companyId}:health-inventory:*`);
    await cacheDel(`admin:items:*`);
  } catch (e) {}

  return formatResponse(true, updatedItem, "Inventory item updated successfully", 200);
}

async function deleteInventoryItem(
  request: Request,
  context: { params: { adminSlug?: string; id: string }; companyId?: string; user?: any },
) {
  const { adminSlug, id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const { searchParams } = new URL(request.url);
  const validation = await validateInventoryAccess(
    context.companyId,
    adminSlug || searchParams.get("companyId"),
    context.user?.role,
    id,
  );
  if (validation.errorResponse || !validation.companyId) {
    return validation.errorResponse!;
  }
  const companyId = validation.companyId;

  await prisma.$transaction([
    prisma.inventoryLog.deleteMany({ where: { inventoryId: id } }),
    prisma.inventoryItem.delete({ where: { id } }),
  ]);

  try {
    await cacheDel(`tenant:${companyId}:items:*`);
    await cacheDel(`tenant:${companyId}:health-inventory:*`);
    await cacheDel(`admin:items:*`);
  } catch (e) {}

  return formatResponse(true, null, "Inventory item deleted successfully", 200);
}

export const GET = withApiHandler(getInventoryItem, {
  requireAuth: true,
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
export const PUT = withApiHandler(updateInventoryItem, {
  requireAuth: true,
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
export const DELETE = withApiHandler(deleteInventoryItem, {
  requireAuth: true,
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
