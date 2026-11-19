/**
 * app/api/social/brand-profile/route.ts
 *
 * Manages store-level brand voice, audience personas, banned words, and approval mode.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { socialService } from "@/lib/social/socialService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const profile = await socialService.getBrandProfile(auth.companyId);

    return NextResponse.json({
      success: true,
      profile,
    });
  } catch (error: any) {
    console.error("[GET /api/social/brand-profile] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch brand profile" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function PUT(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const profile = await socialService.upsertBrandProfile(auth.companyId, body);

    return NextResponse.json({
      success: true,
      profile,
    });
  } catch (error: any) {
    console.error("[PUT /api/social/brand-profile] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update brand profile" },
      { status: error.statusCode || 500 }
    );
  }
}
