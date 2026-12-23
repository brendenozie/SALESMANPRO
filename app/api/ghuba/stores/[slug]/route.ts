import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { NOT_WEBSITE_ONLY } from "@/lib/marketplace/websiteOnly";
import { getCorsHeaders } from "@/lib/cors";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { clampLimit } from "@/lib/api/pagination";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/ghuba/stores/[slug]
 * Public JSON endpoint for an individual verified Ghuba merchant storefront & its active listings.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ghuba-store:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429, headers: CORS_HEADERS });
  }

  try {
    const { slug } = await params;
    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get("cursor")?.trim();
    const limit = clampLimit(searchParams.get("limit"), 24, 60);

    const store = await prisma.company.findFirst({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        category: true,
        address: true,
        contactPhone: true,
        contactEmail: true,
        description: true,
        storeOrigin: true,
        createdAt: true,
      },
    });

    if (!store) {
      return NextResponse.json({ success: false, error: "Store not found" }, { status: 404, headers: CORS_HEADERS });
    }

    const listings = await prisma.marketplaceListings.findMany({
      where: {
        companyId: store.id,
        status: "ACTIVE",
        AND: [NOT_WEBSITE_ONLY],
        isAvailable: true,
        ghubaAdminApproved: true,
        ghubaStatus: "APPROVED",
      },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        sellingPrice: true,
        finalPrice: true,
        discount: true,
        images: true,
        videos: true,
        category: true,
        subCategoryName: true,
        brand: true,
        isAvailable: true,
        isFeatured: true,
        isFlashDeal: true,
        isNewArrival: true,
        isDiscounted: true,
        createdAt: true,
      },
    });

    let nextCursor: string | null = null;
    if (listings.length > limit) {
      const next = listings.pop();
      nextCursor = next?.id ?? null;
    }

    return NextResponse.json(
      {
        success: true,
        store: {
          ...store,
          phone: store.contactPhone,
          email: store.contactEmail,
          isVerified: true,
        },
        listings,
        nextCursor,
        hasMore: !!nextCursor,
      },
      {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=180",
        },
      }
    );
  } catch (error) {
    console.error("[GhubaStoreBySlug] GET error:", error);
    return NextResponse.json({ success: false, error: "Failed to load store" }, { status: 500, headers: CORS_HEADERS });
  }
}
