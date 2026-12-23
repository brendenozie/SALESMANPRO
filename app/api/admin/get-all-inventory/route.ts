import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { fetchCompanyInventoryProducts } from "@/lib/inventory/inventory-service";

import { clampLimit } from "@/lib/api/pagination";
async function getInventory(req: Request, context: { companyId?: string }) {
  const url = new URL(req.url);
  const companyId = context.companyId;
  const limit = clampLimit(url.searchParams.get("limit"), 100, 200);
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const bypassCache = url.searchParams.get("fresh") === "1" || url.searchParams.get("fresh") === "true";

  if (!companyId) {
    return formatResponse(false, null, "Missing companyId parameter.", 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "get-all-inventory", {
    limit,
    page,
  });

  if (!bypassCache) {
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}
  }

  const { results, paging } = await fetchCompanyInventoryProducts(companyId, {
    page,
    limit,
  });

  const payload = {
    results,
    paging,
  };

  try {
    await cacheSet(cacheKey, payload, 30);
  } catch {}

  return formatResponse(true, payload, "Inventory fetched successfully", 200);
}

export const GET = withApiHandler(getInventory, { requireAuth: true, requireTenant: true, requiredPermissions: ["inventory.view", "inventory.edit", "inventory.adjust", "products.view"] });
