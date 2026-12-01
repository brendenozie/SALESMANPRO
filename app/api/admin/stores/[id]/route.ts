import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

async function getStore(_req: Request, context: any) {
  try {
    const storeId = context.params?.id;
    if (!isValidObjectId(storeId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    if (!isSuperAdmin && context.companyId !== storeId) {
      return formatResponse(false, null, "Access denied: Store belongs to another company", 403);
    }

    const cacheKey = buildTenantCacheKey(storeId, "stores", {});
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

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
      await cacheSet(cacheKey, store, 60);
    } catch {}

    return formatResponse(true, store, "Store fetched successfully");
  } catch (error: any) {
    console.error("Error fetching store:", error);
    return formatResponse(false, null, "Internal Server Error", 500);
  }
}

export const GET = withApiHandler(getStore, {
  requireAuth: true,
  requireTenant: true,
});
