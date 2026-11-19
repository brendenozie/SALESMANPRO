import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/generations/route.ts
 *
 * GET /api/ai/generations
 * Returns recent AI generation jobs for the tenant (images, videos, batch operations).
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { aiService } from "@/lib/ai/aiService";

import { clampLimit } from "@/lib/api/pagination";
export async function GET(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { searchParams } = new URL(req.url);

    const capability = searchParams.get("capability") as any;
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = clampLimit(searchParams.get("limit"), 20, 100);

    const data = await aiService.listGenerationJobs({
      companyId: auth.companyId,
      capability,
      page,
      limit,
    });

    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error: any) {
    console.error("[GET_AI_GENERATIONS_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch generation jobs" },
      { status: error.statusCode || 500 },
    );
  }
}
