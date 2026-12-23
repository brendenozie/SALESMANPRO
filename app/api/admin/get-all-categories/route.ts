import { companyWhere } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clampLimit } from "@/lib/api/pagination";
import { isUnset } from "@/lib/isUnset";

async function fetchCategories(req: Request, context: any) {
  const { searchParams } = new URL(req.url);

  const limitParam = searchParams.get("limit") || "100";
  const limit = limitParam === "all" ? 500 : clampLimit(limitParam, 100, 500);
  const page = parseInt(searchParams.get("page") || "1", 10);
  const scope = searchParams.get("scope"); // 'all' | 'global' | 'store'
  const search = searchParams.get("search") || "";

  if (isNaN(limit) || limit <= 0 || isNaN(page) || page <= 0) {
    return formatResponse(false, null, "'limit' and 'page' must be positive integers.", 400);
  }

  const skip = (page - 1) * limit;

  // Build where clause
  const where: any = {};
  if (scope === "global") {
    where.AND = isUnset("companyId");
  } else if (scope === "store") {
    where.companyId = { not: null };
  }

  // Only the platform team sees other stores' own categories.
  if (!context.authContext?.isSuperAdmin) {
    where.AND = [companyWhere("productCategory", context.companyId), ...(where.AND ? [where.AND] : [])];
  }

  if (search.trim()) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const cacheKey = buildTenantCacheKey(context.authContext?.isSuperAdmin ? "unscoped" : context.companyId, "get-all-categories", { limit, page, scope, search });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const [totalCount, results] = await prisma.$transaction([
    prisma.productCategory.count({ where }),
    prisma.productCategory.findMany({
      where,
      skip,
      take: limit,
      include: {
        Company: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        _count: {
          select: {
            Product: true,
          },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const totalPages = Math.ceil(totalCount / limit);
  const nextPage = page < totalPages ? page + 1 : 0;
  const prevPage = page > 1 ? page - 1 : 0;

  const responseData = {
    InfoResponse: {
      count: totalCount,
      next: nextPage,
      pages: totalPages,
      prev: prevPage,
    },
    results,
  };

  try {
    if (totalCount) {
      await cacheSet(cacheKey, responseData, 60);
    }
  } catch (e) {}

  return formatResponse(true, responseData, "Product categories fetched successfully", 200);
}

export const GET = withApiHandler(fetchCategories, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.view", "products.create", "products.edit"] });
