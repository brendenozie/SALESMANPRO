import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/reports/best-selling-products/route.ts
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clampLimit } from "@/lib/api/pagination";

const getBestSellingProducts = async (req: Request, context: { companyId?: string }) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const { searchParams } = new URL(req.url);

  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const companyId = context.companyId;
  const limit = clampLimit(searchParams.get("limit"), 10, 100);

  if (!startDate || !endDate) {
    return formatResponse(false, null, "startDate and endDate are required", 400);
  }

  const startDateTime = new Date(startDate);
  const endDateTime = new Date(endDate);
  endDateTime.setHours(23, 59, 59, 999); // Include full end day

  const whereClause: any = {
    createdAt: {
      gte: startDateTime,
      lte: endDateTime,
    },
  };

  // Filter OrderItems by companyId through CustomerOrder relation
  if (companyId) {
    whereClause.order = { companyId };
  }

  const cacheKey = buildTenantCacheKey(companyId, "best-selling-products", { endDate, limit, startDate });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  // Aggregate by marketplaceListingId
  const bestSellingProducts = await prisma.orderItem.groupBy({
    by: ["marketplaceListingId"],
    _sum: { quantity: true },
    where: whereClause,
    orderBy: { _sum: { quantity: "desc" } },
    take: limit,
  });

  const listingIds = bestSellingProducts
    .map((item) => item.marketplaceListingId)
    .filter((id): id is string => typeof id === "string" && id !== null);

  const listings = await prisma.marketplaceListings.findMany({
    where: { id: { in: listingIds } },
    select: { id: true, name: true },
  });

  const listingMap = new Map(listings.map((l) => [l.id, l.name || "Unknown Product"]));

  const formattedProducts = bestSellingProducts.map((item) => ({
    name: listingMap.get(item?.marketplaceListingId || "") || "Unknown Product",
    totalSold: item._sum.quantity || 0,
  }));

  try {
    if (formattedProducts) {
      await cacheSet(cacheKey, formattedProducts, 60);
    }
  } catch (e) { }

  return formatResponse(true, formattedProducts, "Best-selling products fetched successfully", 200);
};

export const GET = withApiHandler(getBestSellingProducts, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.reports", "reports.finance", "reports.sales"], companyRecords: { marketplaceListingId: "marketplaceListings" } });
