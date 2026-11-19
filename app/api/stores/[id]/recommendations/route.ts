/**
 * app/api/stores/[id]/recommendations/route.ts
 *
 * GET /api/stores/:id/recommendations - Storefront recommendations strictly scoped to tenant products.
 * Parameter :id can be either company ID or company slug (resolved by findCompanyCached).
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { RecommendationService } from "@/lib/recommendations/recommendationService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
export const revalidate = 60;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { id } = await params;
    const company = await findCompanyCached(id, "api");
    if (!company) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;

    const { searchParams } = new URL(request.url);
    const visitorId = searchParams.get("visitorId") || undefined;
    const currentListingId = searchParams.get("currentListingId") || undefined;
    const limit = clampLimit(searchParams.get("limit"), 8, 100);

    const result = await RecommendationService.getStoreRecommendations(company.id, {
      userId,
      visitorId,
      currentListingId,
      limit,
    });

    return NextResponse.json({
      success: true,
      recommendations: result.recommendations,
      source: result.source,
      store: {
        id: company.id,
        name: company.name,
        slug: company.slug,
      },
    });
  } catch (error: any) {
    console.error("[STORE_RECOMMENDATIONS_ERROR]", error);
    return NextResponse.json(
      { success: false, recommendations: [], error: "Failed to load store recommendations" },
      { status: 500 }
    );
  }
}
