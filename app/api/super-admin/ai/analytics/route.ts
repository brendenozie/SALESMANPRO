import { NextResponse } from "next/server";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { AIPlatformError } from "@/lib/ai/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async (req) => {
    try {
      const url = new URL(req.url);
      const days = Math.min(365, Math.max(1, parseInt(url.searchParams.get("days") || "30", 10) || 30));
      const analytics = await superAdminAIService.getPlatformAnalytics(days);
      return NextResponse.json({ success: true, ...analytics });
    } catch (error: any) {
      const status = error instanceof AIPlatformError ? error.statusCode : 500;
      console.error("[SUPER_ADMIN_AI_ANALYTICS_ERROR]", error);
      return NextResponse.json(
        { success: false, error: status < 500 ? error.message : "Failed to fetch AI analytics" },
        { status }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
