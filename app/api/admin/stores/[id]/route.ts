import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/[adminSlug]/staff/[id]/route.ts
import prisma from "@/server/db/prismadb";

import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { isValidObjectId } from "@/lib/auth/tenantScope";
// GET a single store with category tree and counts
async function getStore(req: Request, { params }: { params: { id: string } }) {
  
  try {
    const storeId = params.id;
    if (!isValidObjectId(storeId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const cacheKey = buildTenantCacheKey(storeId, "stores", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const store = await prisma.company.findUnique({
      where: { id: storeId },
      include: {
        productCategories: true,
        _count: {
          select: { marketplaceListings: true },
        },
      },
    });

    if (!store) {
      return formatResponse(false, null, "Store not found", 404);
    }

  try {
    if (store) {
      await cacheSet(cacheKey, store, 60);
    }
  } catch (e) {}

    return formatResponse(true, store, "Store fetched successfully");
  } catch (error: any) {
    console.error("Error fetching store:", error);
    return formatResponse(false, null, "Internal Server Error", 500);
  }
}

// Export wrapped handler
export const GET = withApiHandler(getStore);
