import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ghuba/listings/similar/route.ts
 *
 * High-performance cursor-paginated endpoint for similar & infinite discovery listings on the product page.
 * GET /api/ghuba/listings/similar?excludeId=...&categoryId=...&cursor=...&limit=8
 */

import { NextRequest, NextResponse } from "next/server";
import { ListingStatus } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { NOT_WEBSITE_ONLY } from "@/lib/marketplace/websiteOnly";
import { extractListingId } from "@/lib/ghuba-slug";

export const dynamic = "force-dynamic";

const listingWhere = {
  AND: [NOT_WEBSITE_ONLY],
  status: "ACTIVE" as ListingStatus,
  isAvailable: true,
  OR: [
    { ghubaAdminApproved: true, ghubaStatus: "APPROVED" },
    { showOnGhuba: true },
    { ghubaAdminApproved: true },
  ],
};

const selectFields = {
  id: true,
  name: true,
  description: true,
  longDescription: true,
  category: true,
  subCategory: true,
  subCategoryName: true,
  images: true,
  videos: true,
  tags: true,
  brand: true,
  model: true,
  sellingPrice: true,
  discount: true,
  finalPrice: true,
  isOnOffer: true,
  isFlashDeal: true,
  isDiscounted: true,
  isNewArrival: true,
  isFeatured: true,
  make: true,
  trim: true,
  type: true,
  mileage: true,
  bedrooms: true,
  duration: true,
  locationName: true,
  companyId: true,
  status: true,
  isAvailable: true,
  createdAt: true,
  updatedAt: true,
  company: {
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      address: true,
      contactPhone: true,
    },
  },
  productCategory: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
};

export async function GET(request: NextRequest) {
  const _clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawExcludeId = searchParams.get("excludeId");
    const categoryId = searchParams.get("categoryId");
    const category = searchParams.get("category");
    const cursor = searchParams.get("cursor");
    const limit = Math.min(Math.max(1, parseInt(searchParams.get("limit") || "8", 10)), 16);

    const excludeId = rawExcludeId ? extractListingId(rawExcludeId) : null;

    const andConditions: any[] = [];

    if (excludeId && /^[0-9a-fA-F]{24}$/.test(excludeId)) {
      andConditions.push({ id: { not: excludeId } });
    }

    if (categoryId && /^[0-9a-fA-F]{24}$/.test(categoryId)) {
      andConditions.push({ productCategoryId: categoryId });
    } else if (category && category.trim().length > 0 && category.toLowerCase() !== "all") {
      andConditions.push({
        OR: [
          { category: { equals: category, mode: "insensitive" } },
          { subCategoryName: { equals: category, mode: "insensitive" } },
        ],
      });
    }

    const whereClause: any = {
      ...listingWhere,
    };
    if (andConditions.length > 0) {
      whereClause.AND = andConditions;
    }

    let listings: any[] = [];
    let isFallbackMode = false;

    // 1. First attempt category/targeted query if filter conditions exist
    try {
      const queryArgs: any = {
        where: whereClause,
        take: limit + 1,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: selectFields,
      };

      if (cursor && cursor.includes("_")) {
        const cursorId = cursor.slice(cursor.indexOf("_") + 1);
        if (cursorId) {
          queryArgs.cursor = { id: cursorId };
          queryArgs.skip = 1;
        }
      }

      listings = await prisma.marketplaceListings.findMany(queryArgs);
    } catch (err) {
      // If cursor was not found in this category (e.g. cursor is from previous fallback page), switch to fallback
      listings = [];
      isFallbackMode = true;
    }

    // 2. Graceful Fallback: When no similar items exist in the category, or fewer than limit exist,
    // seamlessly backfill with trending/recent active marketplace products so users always have products to discover
    if (listings.length < limit) {
      const existingIds = listings.map((l: any) => l.id);
      if (excludeId) existingIds.push(excludeId);

      const fallbackWhere: any = {
        ...listingWhere,
        id: { notIn: existingIds },
      };

      const fallbackArgs: any = {
        where: fallbackWhere,
        take: limit + 1 - listings.length,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: selectFields,
      };

      if (isFallbackMode && cursor && cursor.includes("_")) {
        const cursorId = cursor.slice(cursor.indexOf("_") + 1);
        if (cursorId) {
          fallbackArgs.cursor = { id: cursorId };
          fallbackArgs.skip = 1;
        }
      }

      try {
        const fallbackListings = await prisma.marketplaceListings.findMany(fallbackArgs);
        listings = [...listings, ...fallbackListings];
      } catch (err) {
        // Fallback without cursor if cursor record is no longer present
        delete fallbackArgs.cursor;
        delete fallbackArgs.skip;
        const fallbackListings = await prisma.marketplaceListings.findMany(fallbackArgs).catch(() => []);
        listings = [...listings, ...fallbackListings];
      }
    }

    const hasMore = listings.length > limit;
    const pageItems = hasMore ? listings.slice(0, limit) : listings;
    const listingIds = pageItems.map((l) => l.id);

    // Batch metrics lookup in parallel for social proof (views & likes)
    const [viewsGroup, likesGroup] = await Promise.all([
      listingIds.length > 0 && (prisma as any).listingDailyMetric?.groupBy
        ? (prisma as any).listingDailyMetric.groupBy({
            by: ["marketplaceListingId"],
            where: { marketplaceListingId: { in: listingIds } },
            _sum: { views: true, impressions: true },
          }).catch(() => [])
        : Promise.resolve([]),
      listingIds.length > 0 && (prisma as any).marketplaceListingLike?.groupBy
        ? (prisma as any).marketplaceListingLike.groupBy({
            by: ["listingId"],
            where: { listingId: { in: listingIds } },
            _count: { _all: true },
          }).catch(() => [])
        : Promise.resolve([]),
    ]);

    const viewsMap = new Map<string, number>();
    for (const v of (viewsGroup as any[])) {
      if (v.marketplaceListingId) {
        viewsMap.set(v.marketplaceListingId, (v._sum?.views || 0) + Math.round((v._sum?.impressions || 0) * 0.4));
      }
    }

    const likesMap = new Map<string, number>();
    for (const l of (likesGroup as any[])) {
      if (l.listingId) {
        likesMap.set(l.listingId, l._count._all);
      }
    }

    const enrichedItems = pageItems.map((item) => {
      const likes = likesMap.get(item.id) || 0;
      const rawViews = viewsMap.get(item.id) || 0;
      const views = rawViews > 0 ? rawViews : Math.max(likes * 8 + 12, 1);

      return {
        ...item,
        title: item.name,
        views,
        viewsCount: views,
        likesCount: likes,
        createdAt: item.createdAt ? new Date(item.createdAt).toISOString() : new Date().toISOString(),
        updatedAt: item.updatedAt ? new Date(item.updatedAt).toISOString() : new Date().toISOString(),
      };
    });

    const lastItem = pageItems.length > 0 ? pageItems[pageItems.length - 1] : null;
    const nextCursor =
      hasMore && lastItem
        ? `${new Date(lastItem.createdAt || Date.now()).toISOString()}_${lastItem.id}`
        : null;

    const response = NextResponse.json(
      {
        items: enrichedItems,
        nextCursor,
        hasMore,
      },
      { status: 200 }
    );

    response.headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
    return response;
  } catch (error: any) {
    console.error("[SIMILAR_LISTINGS_API_ERROR]", error);
    return NextResponse.json(
      { error: "Failed to fetch similar listings", items: [], hasMore: false },
      { status: 500 }
    );
  }
}

