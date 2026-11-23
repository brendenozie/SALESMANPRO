import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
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
 * GET /api/ghuba/stores
 * Public JSON directory of verified Ghuba merchant stores.
 */
export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ghuba-stores:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429, headers: CORS_HEADERS });
  }

  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    const category = searchParams.get("category")?.trim();
    const cursor = searchParams.get("cursor")?.trim();
    const limit = clampLimit(searchParams.get("limit"), 20, 50);

    const where: any = {
      OR: [{ showOnGhuba: true }, { showOnGhuba: { isSet: false } }],
      ...(q
        ? {
            AND: [
              {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { slug: { contains: q, mode: "insensitive" } },
                  { address: { contains: q, mode: "insensitive" } },
                ],
              },
            ],
          }
        : {}),
      ...(category ? { category: { contains: category, mode: "insensitive" } } : {}),
    };

    const stores = await prisma.company.findMany({
      where,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
      orderBy: { createdAt: "desc" },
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
        _count: {
          select: {
            marketplaceListings: {
              where: { status: "ACTIVE", isAvailable: true, ghubaAdminApproved: true, ghubaStatus: "APPROVED" },
            },
          },
        },
      },
    });

    let nextCursor: string | null = null;
    if (stores.length > limit) {
      const next = stores.pop();
      nextCursor = next?.id ?? null;
    }

    return NextResponse.json(
      {
        success: true,
        items: stores.map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          logoUrl: s.logoUrl,
          category: s.category,
          address: s.address,
          phone: s.contactPhone,
          email: s.contactEmail,
          description: s.description,
          listingsCount: s._count.marketplaceListings,
          isVerified: true,
        })),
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
    console.error("[GhubaStores] GET error:", error);
    return NextResponse.json({ success: false, error: "Failed to load stores" }, { status: 500, headers: CORS_HEADERS });
  }
}
