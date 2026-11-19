/**
 * app/api/media/ai/route.ts
 *
 * POST /api/media/ai
 * Compatibility & direct media transformation endpoint routing to Central AI Service.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { aiService } from "@/lib/ai/aiService";
import prisma from "@/server/db/prismadb";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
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

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const { mediaId, action = "GENERATE_IMAGE", config = {} } = body;
    const prompt = config.prompt || body.prompt;

    if (!prompt) {
      return NextResponse.json({ success: false, error: "Prompt is required" }, { status: 400 });
    }

    let referenceImageUrl: string | undefined;
    if (mediaId) {
      const media = await prisma.mediaAsset.findUnique({
        where: { id: mediaId },
      });
      if (media && media.companyId === auth.companyId) {
        referenceImageUrl = media.url;
      }
    }

    const result = await aiService.generateImage(
      {
        prompt,
        action,
        referenceImageUrl,
        aspectRatio: config.aspectRatio || "1:1",
        style: config.style || "vivid",
      },
      {
        companyId: auth.companyId,
        userId: auth.userId,
        source: "WEB",
        feature: `media_${action.toLowerCase()}`,
      },
    );

    return NextResponse.json({
      success: true,
      job: {
        id: result.images[0]?.mediaAssetId || `job_${Date.now()}`,
        status: "COMPLETED",
      },
      images: result.images,
      media: result.images[0],
      creditsConsumed: result.creditsConsumed,
    });
  } catch (error: any) {
    console.error("[POST_MEDIA_AI_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Media AI processing failed",
        code: error.code || "GENERATION_FAILED",
      },
      { status: error.statusCode || 500 },
    );
  }
}
