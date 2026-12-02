import { cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clampLimit } from "@/lib/api/pagination";

async function handleGetListings(req: Request) {
  const { searchParams } = new URL(req.url);

  const limit = clampLimit(searchParams.get("limit"), 12, 100);
  const page = parseInt(searchParams.get("page") || "1", 10);
  const search = searchParams.get("search") || "";
  const filter = searchParams.get("filter") || "ALL";
  const offset = (page - 1) * limit;

  const whereClause: any = {};

  if (filter !== "ALL") {
    whereClause.ghubaStatus = filter;
  }

  if (search) {
    whereClause.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { company: { name: { contains: search, mode: "insensitive" } } },
    ];
  }

  const cacheKey = `admin:marketplace:gh:${filter}:${search}:${page}:${limit}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const [total, listings] = await Promise.all([
    prisma.marketplaceListings.count({ where: whereClause }),
    prisma.marketplaceListings.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: limit,
      include: {
        company: { select: { name: true } },
        productCategory: true,
      },
    }),
  ]);

  const totalPages = Math.ceil(total / limit);
  const hasMore = page < totalPages;

  const result = {
    results: listings,
    meta: { total, page, limit, totalPages, hasMore },
  };

  try {
    await cacheSet(cacheKey, result, 60);
  } catch (e) {}

  return formatResponse(true, result, "Fetched successfully", 200);
}

export const GET = withApiHandler(handleGetListings, {
  requireAuth: true,
  allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"],
  requireRateLimit: false,
});
