import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { extractListingId } from "@/lib/ghuba-slug";
import { getCorsHeaders } from "@/lib/cors";
import { isVehicleOffGhuba, withoutSellerFigures } from "@/lib/marketplace/websiteOnly";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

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
 * GET /api/ghuba/listings/[id]
 * Full JSON detail payload for a Ghuba listing (supports ObjectId or canonical slug),
 * including store details, options, media, specs, engagement counts, and viewerState.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ghuba-listing:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429, headers: CORS_HEADERS });
  }

  try {
    const { id: rawId } = await params;
    const listingId = extractListingId(rawId);

    if (!listingId || !/^[0-9a-fA-F]{24}$/.test(listingId)) {
      return NextResponse.json({ success: false, error: "Invalid listing ID" }, { status: 400, headers: CORS_HEADERS });
    }

    const listing = await prisma.marketplaceListings.findUnique({
      where: { id: listingId },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            contactPhone: true,
            contactEmail: true,
            address: true,
          },
        },
        productCategory: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    if (!listing || isVehicleOffGhuba(listing)) {
      return NextResponse.json({ success: false, error: "Listing not found" }, { status: 404, headers: CORS_HEADERS });
    }

    const session = await getAuthSession().catch(() => null);
    const userId = (session?.user as any)?.id || null;

    const [likesCount, commentsCount, userLike, userSave] = await Promise.all([
      prisma.marketplaceListingLike.count({ where: { listingId: listing.id } }),
      prisma.marketplaceListingComment.count({ where: { listingId: listing.id } }),
      userId
        ? prisma.marketplaceListingLike.findUnique({
            where: { listingId_userId: { listingId: listing.id, userId } },
            select: { id: true },
          })
        : Promise.resolve(null),
      userId
        ? prisma.wishlistItem.findFirst({
            where: {
              marketplaceListingId: listing.id,
              wishlist: { userId },
            },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);

    return NextResponse.json(
      {
        success: true,
        listing: withoutSellerFigures(listing),
        engagement: {
          likesCount,
          commentsCount,
        },
        viewerState: {
          liked: !!userLike,
          saved: !!userSave,
        },
      },
      {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Cache-Control": userId ? "private, no-cache" : "public, s-maxage=30, stale-while-revalidate=90",
        },
      }
    );
  } catch (error) {
    console.error("[GhubaListingDetail] GET error:", error);
    return NextResponse.json({ success: false, error: "Failed to load listing" }, { status: 500, headers: CORS_HEADERS });
  }
}
