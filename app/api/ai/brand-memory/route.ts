import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/brand-memory/route.ts
 *
 * GET & POST /api/ai/brand-memory
 * Manages authorized Brand Memory guidelines (identity, colors, tone, keywords, USPs)
 * for a tenant company.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { brandMemoryService } from "@/lib/ai/brand/brandMemoryService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function GET(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const profile = await brandMemoryService.getBrandProfile(auth.companyId);

    return NextResponse.json({
      success: true,
      brandProfile: profile,
    });
  } catch (error: any) {
    console.error("[GET_BRAND_MEMORY_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve brand profile" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function POST(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const updated = await brandMemoryService.updateBrandProfile(auth.companyId, body);

    return NextResponse.json({
      success: true,
      brandProfile: updated,
    });
  } catch (error: any) {
    console.error("[POST_BRAND_MEMORY_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update brand profile" },
      { status: error.statusCode || 500 }
    );
  }
}

