import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ghuba/recommendations/route.ts
 *
 * GET /api/ghuba/recommendations - Personalized & trending recommendations for Ghuba homepage
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { RecommendationService } from "@/lib/recommendations/recommendationService";

import { clampLimit } from "@/lib/api/pagination";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const _clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;

    const { searchParams } = new URL(request.url);
    const visitorId = searchParams.get("visitorId") || undefined;
    const limit = clampLimit(searchParams.get("limit"), 12, 100);

    const result = await RecommendationService.getGhubaHomepageRecommendations({
      userId,
      visitorId,
      limit,
    });

    return NextResponse.json({
      success: true,
      recommendations: result.recommendations,
      source: result.source,
    });
  } catch (error: any) {
    console.error("[GHUBA_RECOMMENDATIONS_ERROR]", error);
    return NextResponse.json(
      { success: false, recommendations: [], error: "Failed to load recommendations" },
      { status: 500 }
    );
  }
}
