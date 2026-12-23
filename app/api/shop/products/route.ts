import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { NOT_WEBSITE_ONLY } from "@/lib/marketplace/websiteOnly";
import type { ListingStatus, Prisma } from "@prisma/client";
import { cacheGet, cacheSet } from "@/lib/cache";
import { getCorsHeaders } from "@/lib/cors";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, cache-control",
};

const JSON_HEADER = { "Content-Type": "application/json", ...CORS_HEADERS };

export async function GET(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);

    // Extract & Sanitize
    const agentId = searchParams.get("agentId");
    const search = searchParams.get("search")?.trim();
    const brands = searchParams.getAll("brand");
    const categories = searchParams.getAll("category");
    const minPrice = parseFloat(searchParams.get("minPrice") || "");
    const maxPrice = parseFloat(searchParams.get("maxPrice") || "");
    const isAvailable = searchParams.get("availability") === "true";
    const sortParam = searchParams.get("sort") || "createdAt:desc";
    const statusParam = searchParams.get("status") || "ACTIVE";
    const ghubaAdminApprovedParam =  searchParams.get("ghubaAdminApproved") ? searchParams.get("ghubaAdminApproved") === "true" : true;
    const ghubaStatusParam = searchParams.get("ghubaStatus") || "APPROVED";
    const cursor = searchParams.get("cursor");

    // Increased default limit for better virtualization fill
    const limit = Math.min(
      Math.max(1, parseInt(searchParams.get("limit") || "24", 10)),
      100,
    );

    const cacheKey = `mkt:search:${JSON.stringify({
      agentId,
      search,
      brands: brands.sort(),
      categories: categories.sort(),
      minPrice,
      maxPrice,
      isAvailable,
      sortParam,
      cursor,
      limit,
    })}`;

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) {
        return new NextResponse(JSON.stringify(cached), {
          status: 200,
          headers: JSON_HEADER,
        });
      }
    } catch (e) {
      // Cache miss or error, continue
    }

    const subCategories = searchParams.getAll("subCategory");
    const makes = searchParams.getAll("make");

    const where: Prisma.marketplaceListingsWhereInput = {
      AND: [NOT_WEBSITE_ONLY],
      ...(agentId && { companyId: agentId }),
      company: {
        OR: [
          { showOnGhuba: true },
          { showOnGhuba: { isSet: false } },
        ],
      },
      ...(isAvailable && { isAvailable: true }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
          { brand: { contains: search, mode: "insensitive" } },
          { model: { contains: search, mode: "insensitive" } },
          { tags: { has: search } },
        ],
      }),
      ...((!isNaN(minPrice) || !isNaN(maxPrice)) && {
        finalPrice: {
          ...(!isNaN(minPrice) && { gte: minPrice }),
          ...(!isNaN(maxPrice) && { lte: maxPrice }),
        },
      }),
      ...(brands.length > 0 && { brand: { in: brands } }),
      ...(makes.length > 0 && { make: { in: makes } }),
      ...(categories.length > 0 && {
        OR: [
          { category: { in: categories } },
          { productCategory: { name: { in: categories, mode: "insensitive" } } },
        ],
      }),
      ...(subCategories.length > 0 && {
        subCategoryName: { in: subCategories, mode: "insensitive" },
      }),
      ...(statusParam && { status: statusParam as ListingStatus }),
      ...(ghubaAdminApprovedParam && { ghubaAdminApproved: true }),
      ...(ghubaStatusParam && { ghubaStatus: ghubaStatusParam }),
    };

    const [field, direction] = sortParam.split(":");
    const orderBy: Prisma.marketplaceListingsOrderByWithRelationInput =
      field === "sellingPrice" || field === "finalPrice" || field === "createdAt"
        ? { [field]: direction === "asc" ? "asc" : "desc" }
        : { createdAt: "desc" };

    // Optimized: Removed the heavy count() transaction
    const listings = await prisma.marketplaceListings.findMany({
      where,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1, // Fetch one extra to determine if next page exists
      orderBy,
      select: {
        id: true,
        sellingPrice: true,
        finalPrice: true,
        createdAt: true,
        // Flags & display data
        isFeatured: true,
        name: true,
        images: true,
        isNewArrival: true,
        isAvailable: true,
        isOnOffer: true,
        isFlashDeal: true,
        isDiscounted: true,
        category: true,
        subCategory: true,
        subCategoryName: true,
        brand: true,
        productCategoryId: true,
        productCategory: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        make: true,
        model: true,
        vin: true,
        bedrooms: true,
        duration: true,
        option: true,
        // Store attribution
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            site: true,
          },
        },
        // Nested selection instead of full 'include'
        product: {
          select: {
            id: true,
          },
        },
      },
    });

    let nextCursor: string | undefined = undefined;
    if (listings.length > limit) {
      const nextItem = listings.pop();
      nextCursor = nextItem?.id;
    }

    const responseData = {
      data: listings,
      meta: {
        nextCursor,
        hasNextPage: !!nextCursor,
      },
    };

    cacheSet(cacheKey, responseData, 120).catch(() => {});

    return new NextResponse(JSON.stringify(responseData), {
      status: 200,
      headers: {
        ...JSON_HEADER,
        "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
      },
    });
  } catch (err: any) {
    return new NextResponse(JSON.stringify({ error: "Internal Error" }), {
      status: 500,
      headers: JSON_HEADER,
    });
  }
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
