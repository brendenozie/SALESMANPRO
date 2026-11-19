import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/text/route.ts
 *
 * POST /api/ai/text
 * Synchronous text generation, copy rewriting, marketing copy, and structured JSON.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { aiService } from "@/lib/ai/aiService";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function POST(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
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
      prompt,
      systemPrompt,
      temperature,
      maxTokens,
      jsonSchema,
      conversationHistory,
      feature = "general_text",
      actionId,
      idempotencyKey,
    } = body;

    if (!prompt) {
      return NextResponse.json({ success: false, error: "Prompt is required" }, { status: 400 });
    }

    const result = await aiService.generateText(
      {
        prompt,
        systemPrompt,
        temperature,
        maxTokens,
        jsonSchema,
        conversationHistory,
      },
      {
        companyId: auth.companyId,
        userId: auth.userId,
        source: "WEB",
        feature,
        actionId: actionId || "GENERAL_TEXT",
        idempotencyKey,
      },
    );

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error("[POST_AI_TEXT_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Text generation failed",
        code: error.code || "GENERATION_FAILED",
      },
      { status: error.statusCode || 500 },
    );
  }
}
