/**
 * app/api/social/accounts/route.ts
 *
 * Lists connected social media accounts for the authenticated tenant.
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
    const accounts = await socialService.getConnectedAccounts(auth.companyId);

    return NextResponse.json({
      success: true,
      accounts,
      companyId: auth.companyId,
    });
  } catch (error: any) {
    console.error("[GET /api/social/accounts] Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to fetch connected social accounts",
      },
      { status: error.statusCode || 500 }
    );
  }
}
