/**
 * app/api/social/publish/[id]/retry/route.ts
 *
 * Retries a specific failed social publication without regenerating AI content.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { socialService } from "@/lib/social/socialService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(req: Request, { params }: RouteParams) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;

    const result = await socialService.retryPublication(auth.companyId, id);

    return NextResponse.json({
      success: result.success,
      result,
    });
  } catch (error: any) {
    console.error("[POST /api/social/publish/[id]/retry] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to retry publication" },
      { status: error.statusCode || 500 }
    );
  }
}
