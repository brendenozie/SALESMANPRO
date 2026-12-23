import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

async function getPosProducts(
  request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const { searchParams } = new URL(request.url);
  const requestedIdentifier =
    context.params?.adminSlug ||
    searchParams.get("companyId") ||
    searchParams.get("slug");

  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    requestedIdentifier,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const categoryFilter = searchParams.get("category");
  const searchKeyword = searchParams.get("search");

  const cacheKey = buildTenantCacheKey(companyId, "health-products", {
    categoryFilter,
    searchKeyword,
  });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const whereClause: any = {
    companyId,
    status: "ACTIVE",
    isAvailable: true,
  };

  if (categoryFilter && categoryFilter !== "All") {
    whereClause.category = categoryFilter;
  }

  if (searchKeyword) {
    whereClause.OR = [
      { name: { contains: searchKeyword, mode: "insensitive" } },
      { description: { contains: searchKeyword, mode: "insensitive" } },
    ];
  }

  const products = await prisma.marketplaceListings.findMany({
    take: 500,
    where: whereClause,
    select: {
      id: true,
      name: true,
      sellingPrice: true,
      category: true,
      quantity: true,
    },
    orderBy: { name: "asc" },
  });

  const formattedProducts = products.map((product) => ({
    id: product.id,
    name: product.name,
    price: product.sellingPrice,
    category: product.category || "Uncategorized",
    stock: product.quantity || 0,
  }));

  try {
    await cacheSet(cacheKey, formattedProducts, 60);
  } catch (e) {
    console.error("Error caching products:", e);
  }

  return formatResponse(true, formattedProducts, "POS products fetched successfully", 200);
}

export const GET = withApiHandler(getPosProducts, {
  requireAuth: true,
  requiredPermissions: ["healthcare.view", "healthcare.manage"],
});
