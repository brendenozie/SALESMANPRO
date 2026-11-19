import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/store-categories/[id]/subcategories/route.ts

import prisma from "@/server/db/prismadb";
import { v4 as uuidv4 } from "uuid";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper type for subcategories as they are stored in JSON
type SubcategoryJson = {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  visible: boolean;
};

// --- POST: Add a new subcategory ---
async function addSubcategory(req: Request, { params }: { params: { id: string } }) {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { id } = params; // StoreCategory ID
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, slug, visible } = body;

    if (!name) return formatResponse(false, null, "Subcategory name is required", 400);

    const storeCategory = await prisma.storeCategory.findUnique({ where: { id } });
    if (!storeCategory) return formatResponse(false, null, "Parent store category not found", 404);

    const currentItems: SubcategoryJson[] = (storeCategory.subcategories as SubcategoryJson[] | null) || [];

    // Check for duplicate subcategory name
    const isDuplicateName = currentItems.some(item => item.name.toLowerCase() === name.toLowerCase());
    if (isDuplicateName) {
      return formatResponse(false, null, "A subcategory with this name already exists in this category.", 409);
    }

    const newSubcategory: SubcategoryJson = {
      id: uuidv4(),
      name,
      slug: slug || name.toLowerCase().replace(/\s+/g, "-"),
      sortOrder: currentItems.length,
      visible: visible !== undefined ? visible : true,
    };

    const updatedItems = [...currentItems, newSubcategory];

    await prisma.storeCategory.update({
      where: { id },
      data: { subcategories: updatedItems },
    });

    
    try {
      await cacheDel(`tenant:${slug}:subcategories:*`);
      await cacheDel(`admin:subcategories:*`);
    } catch (e) {}
    return formatResponse(true, newSubcategory, "Subcategory added successfully", 201);
  } catch (error: any) {
    console.error(`Error adding subcategory to store category ${id}:`, error);
    return formatResponse(false, null, "Failed to add subcategory", 500);
  }
}

// ✅ Export wrapped with withApiHandler
export const POST = withApiHandler(addSubcategory);
