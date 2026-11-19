import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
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
    const agentId = searchParams.get("agentId");
    const limit = Math.min(Math.max(1, parseInt(searchParams.get("limit") || "10", 10)), 50);
    
    // Weights
    const wViews = parseFloat(searchParams.get("weightViews") || "1");
    const wPurchases = parseFloat(searchParams.get("weightPurchases") || "2");
    const wFavorites = parseFloat(searchParams.get("weightFavorites") || "1.5");

    const cacheKey = `trending:a:${agentId ?? 'all'}:l:${limit}:w:${wViews}-${wPurchases}-${wFavorites}`;

    // 1. Check Cache First
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return new NextResponse(JSON.stringify(cached), { status: 200, headers: JSON_HEADER });
    } catch (e) {}

    // 2. Optimized Database Query
    // We let the DB handle the sorting if possible, or at least limit the memory footprint
    const metrics = await prisma.productMetrics.findMany({
      where: agentId ? { companyId: agentId } : {},
      take: agentId ? 100 : 200, // Limit the pool we sort in JS to the top 'X' raw performers
      orderBy: [
        { purchases: 'desc' }, // Primary sort at DB level to reduce result set
        { views: 'desc' }
      ],
      select: {
        views: true,
        purchases: true,
        favorites: true,
        product: {
          select: {
            id: true,
            name: true,
            images: true,
            slug: true,
            sellingPrice: true,
            finalPrice: true,
          }
        }
      }
    });

    // 3. Calculate Scores on a limited set
    const topTrending = metrics
      .map((m) => ({
        product: m.product,
        score: (m.views ?? 0) * wViews + (m.purchases ?? 0) * wPurchases + (m.favorites ?? 0) * wFavorites,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const responseData = { 
      data: topTrending, 
      meta: { limit, weights: { views: wViews, purchases: wPurchases, favorites: wFavorites } } 
    };

    // 4. Background Cache (Trending data is perfect for longer cache)
    // It doesn't need to be real-time. 15 minutes is usually fine.
    cacheSet(cacheKey, responseData, 900).catch(() => {});

    return new NextResponse(JSON.stringify(responseData), {
      status: 200,
      headers: {
        ...JSON_HEADER,
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (err: any) {
    return new NextResponse(JSON.stringify({ error: "Internal Error" }), { status: 500, headers: JSON_HEADER });
  }
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
