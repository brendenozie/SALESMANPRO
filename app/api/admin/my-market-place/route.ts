import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";


import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { getVehicleStage, toVehicleStage, vehicleStageWhere } from "@/lib/automotive/vehicleStatus";
import { formatResponse } from "@/lib/formatResponse";

import { clampLimit } from "@/lib/api/pagination";
import { isUnset } from "@/lib/isUnset";
// Define the expected structure for route parameters (none in this case, only query)
type RouteParams = { params: {} };


async function handleGetListings(req: Request, { params, companyId, permissions }: RouteParams & { companyId?: string; permissions?: string[] }) {
  const { searchParams } = new URL(req.url);

  
  const limit = clampLimit(searchParams.get("limit"), 8, 100); // Syncing default with client UI capacity
  const page = parseInt(searchParams.get("page") || "1", 10);
  const offset = (page - 1) * limit;

  const typeParam = searchParams.get("type"); // "ebook" | "program" | null
  const searchParam = (searchParams.get("search") || searchParams.get("q") || "").trim();
  const whereClause: any = { companyId };

  if (typeParam === "ebook") whereClause.type = "ebook";
  else if (typeParam === "program") whereClause.AND = isUnset("type");

  if (searchParam) {
    whereClause.OR = [
      { name: { contains: searchParam, mode: "insensitive" } },
      { description: { contains: searchParam, mode: "insensitive" } },
      { subCategoryName: { contains: searchParam, mode: "insensitive" } },
      { brand: { contains: searchParam, mode: "insensitive" } },
    ];
  }

  // A dealership's stock: filtered by stage, and without its costs for staff who neither price vehicles nor see finances.
  const dealership = Boolean(companyId) && isVehicleBusiness(await prisma.company.findUnique({ where: { id: companyId }, select: { category: true, variant: true } }));
  const stage = dealership ? toVehicleStage(searchParams.get("stage")) : undefined;
  if (stage) whereClause.AND = [vehicleStageWhere(stage)];
  if (dealership && searchParam) whereClause.OR.push(...["make", "model", "vin", "locationName"].map((field) => ({ [field]: { contains: searchParam, mode: "insensitive" } })));
  const hideCosts = dealership && !["products.edit", "finance.view", "reports.finance"].some((p) => permissions?.includes(p));

  if (!companyId) {
    return formatResponse(
      false,
      null,
      "Missing required query parameter: companyId.",
      400,
    );
  }
  if (isNaN(limit) || limit <= 0 || isNaN(page) || page <= 0) {
    return formatResponse(false, null, "Invalid pagination parameters.", 400);
  }

  // --- FIX: Include page, limit, type, and search in the cache key layout ---
  const cacheKey = `admin:my-market-place:${companyId}:${typeParam || "all"}:s${searchParam || ""}:p${page}:l${limit}:g${stage || ""}:${hideCosts ? "nocost" : ""}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const total = await prisma.marketplaceListings.count({ where: whereClause });

  const listings = await prisma.marketplaceListings.findMany({
    where: whereClause,
    orderBy: { createdAt: "desc" },
    skip: offset,
    take: limit,
    include: { productCategory: true },
  });

  const totalPages = Math.ceil(total / limit);
  const responseData = {
    results: !dealership ? listings : listings.map((v) => ({ ...v, stage: getVehicleStage(v), ...(hideCosts ? { buyingPrice: 0, reconCost: 0, profitMargin: 0 } : {}) })),
    meta: { total, page, limit, totalPages },
  };

  try {
    if (listings.length > 0) {
      await cacheSet(cacheKey, responseData, 60);
    }
  } catch (e) {}

  return formatResponse(
    true,
    responseData,
    "Marketplace listings fetched successfully",
    200,
  );
}

export const GET = withApiHandler(handleGetListings, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.view", "products.publish", "orders.view"] });


