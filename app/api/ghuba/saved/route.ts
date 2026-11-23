import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { getCorsHeaders } from "@/lib/cors";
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
 * GET /api/ghuba/saved
 * Returns the authenticated user's saved Ghuba listings (Wishlist).
 */
export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ghuba-saved:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429, headers: CORS_HEADERS });
  }

  try {
    const session = await getAuthSession();
    const userId = (session?.user as any)?.id;
    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401, headers: CORS_HEADERS });
    }

    const wishlists = await prisma.wishlist.findMany({
      where: { userId },
      include: {
        items: {
          orderBy: { createdAt: "desc" },
          include: {
            marketplaceListing: {
              select: {
                id: true,
                name: true,
                sellingPrice: true,
                finalPrice: true,
                discount: true,
                images: true,
                category: true,
                subCategoryName: true,
                brand: true,
                isAvailable: true,
                company: {
                  select: { id: true, name: true, slug: true, logoUrl: true },
                },
              },
            },
          },
        },
      },
    });

    const seen = new Set<string>();
    const items: any[] = [];
    for (const wl of wishlists) {
      for (const it of wl.items) {
        if (it.marketplaceListing && !seen.has(it.marketplaceListing.id)) {
          seen.add(it.marketplaceListing.id);
          items.push({
            savedAt: it.createdAt,
            listing: it.marketplaceListing,
          });
        }
      }
    }

    return NextResponse.json(
      { success: true, items, total: items.length },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[GhubaSaved] GET error:", error);
    return NextResponse.json({ success: false, error: "Failed to load saved listings" }, { status: 500, headers: CORS_HEADERS });
  }
}
