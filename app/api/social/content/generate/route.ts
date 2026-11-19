/**
 * app/api/social/content/generate/route.ts
 *
 * Generates tailored, platform-adapted social media copy & media using the AI Content Strategy Engine.
 * Reserves and deducts AI credits using the central SalesmanPro AI credit ledger.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { socialService } from "@/lib/social/socialService";
import { SocialContentType, SocialPlatform } from "@/lib/social/types";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);

    // --- Subscription Plan Enforcement: AI Studio Feature Gate ---
    const aiCheck = await enforceAiStudioAccess(auth.companyId);
    if (!aiCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: aiCheck.message,
          upgradeRequired: aiCheck.upgradeRequired,
        },
        { status: 403 }
      );
    }

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const {
      productId,
      campaignId,
      contentType = "TEXT",
      targetPlatforms,
      contentPillars,
      topicOrGoal,
      tone,
      scheduledAt,
      customInstructions,
      includeMediaGeneration,
      mediaType,
    } = body;

    if (!Array.isArray(targetPlatforms) || targetPlatforms.length === 0) {
      return NextResponse.json(
        { success: false, error: "Please select at least one target social platform." },
        { status: 400 }
      );
    }

    const result = await socialService.generateAndCreatePost({
      companyId: auth.companyId,
      userId: auth.userId,
      productId,
      campaignId,
      contentType: contentType as SocialContentType,
      targetPlatforms: targetPlatforms as SocialPlatform[],
      contentPillars,
      topicOrGoal,
      tone,
      scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
      customInstructions,
      includeMediaGeneration,
      mediaType,
    });

    return NextResponse.json({
      success: true,
      post: result.post,
      strategyResult: result.strategyResult,
    });
  } catch (error: any) {
    console.error("[POST /api/social/content/generate] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to generate social media content" },
      { status: error.statusCode || 500 }
    );
  }
}
