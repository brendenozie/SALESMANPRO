import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/store-categories/[id]/subcategories/[subId]/route.ts

import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper type for subcategories stored in JSON
type SubcategoryJson = {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  visible: boolean;
};

// --- PATCH: Update a subcategory ---
async function updateSubcategory(req: Request, { params }: { params: { id: string; subId: string } }) {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { id, subId } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    if (!isValidObjectId(subId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, slug, sortOrder, visible } = body;

    const storeCategory = await prisma.storeCategory.findUnique({ where: { id } });
    if (!storeCategory) return formatResponse(false, null, "Parent store category not found", 404);

    let currentItems: SubcategoryJson[] = (storeCategory.subcategories as SubcategoryJson[] | null) || [];
    const subIndex = currentItems.findIndex(sub => sub.id === subId);
    if (subIndex === -1) return formatResponse(false, null, "Subcategory not found within this category", 404);

    const updatedSubcategory = { ...currentItems[subIndex] };
    if (name !== undefined) updatedSubcategory.name = name;
    if (slug !== undefined) updatedSubcategory.slug = slug;
    if (sortOrder !== undefined) updatedSubcategory.sortOrder = sortOrder;
    if (visible !== undefined) updatedSubcategory.visible = visible;

    // Check for duplicate name
    if (name !== undefined && name.toLowerCase() !== currentItems[subIndex].name.toLowerCase()) {
      const isDuplicate = currentItems.some((item, idx) => idx !== subIndex && item.name.toLowerCase() === name.toLowerCase());
      if (isDuplicate) return formatResponse(false, null, "A subcategory with this name already exists in this category.", 409);
    }

    currentItems[subIndex] = updatedSubcategory;

    await prisma.storeCategory.update({
      where: { id },
      data: { subcategories: currentItems },
    });

    
    try {
      await cacheDel(`tenant:${slug}:subcategories:*`);
      await cacheDel(`admin:subcategories:*`);
    } catch (e) {}
    return formatResponse(true, updatedSubcategory, "Subcategory updated successfully", 200);
  } catch (error: any) {
    console.error(`Error updating subcategory ${subId} in store category ${id}:`, error);
    return formatResponse(false, null, "Failed to update subcategory", 500);
  }
}

// --- DELETE: Remove a subcategory ---
async function deleteSubcategory(req: Request, { params }: { params: { id: string; subId: string } }) {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { id, subId } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    if (!isValidObjectId(subId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const storeCategory = await prisma.storeCategory.findUnique({ where: { id } });
    if (!storeCategory) return formatResponse(false, null, "Parent store category not found", 404);

    let currentItems: SubcategoryJson[] = (storeCategory.subcategories as SubcategoryJson[] | null) || [];
    const initialLength = currentItems.length;
    const updatedItems = currentItems.filter(sub => sub.id !== subId);

    if (updatedItems.length === initialLength) {
      return formatResponse(false, null, "Subcategory not found within this category", 404);
    }

    // Optional: reorder remaining items
    const reorderedItems = updatedItems.map((item, index) => ({ ...item, sortOrder: index }));

    await prisma.storeCategory.update({
      where: { id },
      data: { subcategories: reorderedItems },
    });

    
    try {
      await cacheDel(`admin:subcategories:*`);
    } catch (e) {}
    return formatResponse(true, { deletedSubId: subId }, "Subcategory deleted successfully", 200);
  } catch (error: any) {
    console.error(`Error deleting subcategory ${subId} from store category ${id}:`, error);
    return formatResponse(false, null, "Failed to delete subcategory", 500);
  }
}

// ✅ Export handlers wrapped with withApiHandler
export const PATCH = withApiHandler(updateSubcategory);
export const DELETE = withApiHandler(deleteSubcategory);
