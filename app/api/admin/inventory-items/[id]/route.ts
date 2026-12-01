import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function handleGetInventoryItem(_: Request, context: any) {
  const { id } = await Promise.resolve(context.params);
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";

  const item = await prisma.inventoryItem.findUnique({
    where: { id },
    include: { product: true },
  });

  if (!item) {
    return formatResponse(false, null, "Inventory item not found", 404);
  }
  if (!isSuperAdmin && item.companyId !== context.companyId) {
    return formatResponse(false, null, "Access denied: Inventory item belongs to another company", 403);
  }

  return formatResponse(true, item, "Inventory item retrieved successfully", 200);
}

async function handlePutInventoryItem(request: Request, context: any) {
  const { id } = await Promise.resolve(context.params);
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { quantity, reorderThreshold, price, name, category } = body;

  const existing = await prisma.inventoryItem.findUnique({
    where: { id },
    include: { product: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Inventory item not found", 404);
  }
  if (!isSuperAdmin && existing.companyId !== context.companyId) {
    return formatResponse(false, null, "Access denied: Inventory item belongs to another company", 403);
  }

  const updatedItem = await prisma.inventoryItem.update({
    where: { id },
    data: {
      ...(quantity !== undefined && { quantity: parseInt(quantity, 10) }),
      ...(reorderThreshold !== undefined && { reorderThreshold: parseInt(reorderThreshold, 10) }),
    },
    include: { product: true },
  });

  if (existing.productId && (price !== undefined || name || category)) {
    await prisma.product.update({
      where: { id: existing.productId },
      data: {
        ...(price !== undefined && { sellingPrice: parseFloat(price), costPrice: parseFloat(price) }),
        ...(name && { name }),
        ...(category && { category }),
      },
    });
  }

  try {
    await cacheDel(`tenant:${existing.companyId}:inventory:*`);
    await cacheDel(`admin:inventory:*`);
  } catch {}

  return formatResponse(true, updatedItem, "Inventory item updated successfully", 200);
}

async function handleDeleteInventoryItem(_: Request, context: any) {
  const { id } = await Promise.resolve(context.params);
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";

  const existing = await prisma.inventoryItem.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Inventory item not found", 404);
  }
  if (!isSuperAdmin && existing.companyId !== context.companyId) {
    return formatResponse(false, null, "Access denied: Inventory item belongs to another company", 403);
  }

  await prisma.inventoryLog.deleteMany({ where: { inventoryId: id } }).catch(() => {});
  await prisma.inventoryItem.delete({ where: { id } });

  try {
    await cacheDel(`tenant:${existing.companyId}:inventory:*`);
    await cacheDel(`admin:inventory:*`);
  } catch {}

  return formatResponse(true, null, "Inventory item deleted successfully", 200);
}

export const GET = withApiHandler(handleGetInventoryItem, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["inventory.view"],
  requireStoreScope: true,
});
export const PUT = withApiHandler(handlePutInventoryItem, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["inventory.edit", "inventory.adjust"],
  requireStoreScope: true,
});
export const DELETE = withApiHandler(handleDeleteInventoryItem, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["inventory.delete"],
  requireStoreScope: true,
});
