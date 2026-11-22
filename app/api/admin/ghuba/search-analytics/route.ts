/**
 * app/api/admin/ghuba/search-analytics/route.ts
 *
 * Administrator Analytics Endpoint for Ghuba Marketplace Search Intelligence.
 * Returns query demand, top searched terms, zero-result searches, and category trends.
 */

import { NextResponse } from "next/server";
import { SearchAnalyticsService } from "@/lib/search/searchAnalyticsService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req) => {
    try {
      const { searchParams } = new URL(req.url);
      const days = Math.min(365, Math.max(1, parseInt(searchParams.get("days") || "30", 10) || 30));

      const analytics = await SearchAnalyticsService.getSearchAnalytics({ days });

      return NextResponse.json(analytics, { status: 200 });
    } catch (error) {
      console.error("[API/admin/ghuba/search-analytics] Error:", error);
      return NextResponse.json(
        { error: "Failed to fetch search analytics" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"] }
);
