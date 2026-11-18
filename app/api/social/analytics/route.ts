/**
 * app/api/social/analytics/route.ts
 *
 * Retrieves aggregated multi-platform analytics and publication metrics.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { socialService } from "@/lib/social/socialService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const analytics = await socialService.getAggregatedAnalytics(auth.companyId);

    return NextResponse.json({
      success: true,
      analytics,
    });
  } catch (error: any) {
    console.error("[GET /api/social/analytics] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch social analytics" },
      { status: error.statusCode || 500 }
    );
  }
}
