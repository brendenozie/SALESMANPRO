import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { resolveEditorialAccess } from "@/lib/blog/access";
import { clampLimit } from "@/lib/api/pagination";
import { formatResponse } from "@/lib/formatResponse";

async function fetchBlogs(req: Request, context: any) {
  const { searchParams } = new URL(req.url);

  // Pagination & filtering params
  const requestedCompanyId = searchParams.get("companyId");
  const limit = clampLimit(searchParams.get("limit"), 10, 100);
  const page = parseInt(searchParams.get("page") || "1", 10);
  const offset = (page - 1) * limit;

  // Enforce strict tenant authorization (prevents cross-tenant IDOR)
  const authRes = await resolveAuthorizedCompany(context?.user, requestedCompanyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Forbidden", authRes.status || 403);
  }
  const companyId = authRes.companyId;
  const access = await resolveEditorialAccess(context.user, companyId);
  if (access.role === "NONE") {
    return formatResponse(false, null, "You do not have permission to view articles", 403);
  }
  const where = { companyId, isDeleted: false, AND: [access.visibleArticles] };

  if (isNaN(limit) || limit <= 0 || isNaN(page) || page <= 0) {
    return formatResponse(false, null, "'limit' and 'page' must be positive integers.", 400);
  }

  // --- Data Fetching ---
  
  const cacheKey = buildTenantCacheKey(companyId, "get-all-blogs", { limit, offset, page, viewer: access.can("EDIT_ANY") ? "all" : access.userId });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const totalItems = await prisma.blog.count({ where });

  const results = await prisma.blog.findMany({
    where,
    orderBy: [
      { publishedAt: "desc" },
      { createdAt: "desc" },
    ],
    skip: offset,
    take: limit,
    include: {
      seo: true,
      // you could include comments count or author if desired
    },
  });

  const totalPages = Math.ceil(totalItems / limit);

  // --- Success Response ---
  // Return the raw data. `withApiHandler` will wrap this in a 200 OK NextResponse.

  
  try {
    if (totalItems) {
      await cacheSet(cacheKey, {
              meta: {
                companyId,
                totalItems,
                totalPages,
                currentPage: page,
                perPage: limit,
              },
              results,
            }, 60);
    }
  } catch (e) {}
  
  return formatResponse(true, {
              meta: {
                companyId,
                totalItems,
                totalPages,
                currentPage: page,
                perPage: limit,
              },
              results,
            }, 'Blogs fetched successfully', 200);
  
}

// Wrap the core logic with the API handler for robust error handling and response standardization.
export const GET = withApiHandler(fetchBlogs);
