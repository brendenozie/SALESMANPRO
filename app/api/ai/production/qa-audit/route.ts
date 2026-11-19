import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/production/qa-audit/route.ts
 *
 * POST /api/ai/production/qa-audit
 * Runs independent Quality Assurance analysis and returns itemized scores (0-100),
 * critical failure checks, and actionable improvement recommendations.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { qaEngine } from "@/lib/ai/qa/qualityAssuranceEngine";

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
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const {
      deliverableType = "MARKETPLACE_LISTING",
      userRequest,
      generatedContent,
      verifiedFacts,
      mediaAssets,
    } = body;

    if (!userRequest || !generatedContent) {
      return NextResponse.json(
        { success: false, error: "userRequest and generatedContent are required" },
        { status: 400 }
      );
    }

    const evaluation = await qaEngine.evaluateDeliverable(
      {
        deliverableType,
        userRequest,
        generatedContent,
        verifiedFacts: {
          companyId: auth.companyId,
          ...(verifiedFacts || {}),
        },
        mediaAssets,
      },
      {
        companyId: auth.companyId,
        userId: auth.userId,
        source: "WEB",
      }
    );

    return NextResponse.json({
      success: true,
      evaluation,
      accepted: evaluation.accepted,
      overallScore: evaluation.overallScore,
    });
  } catch (error: any) {
    console.error("[QA_AUDIT_ROUTE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Quality assurance audit failed" },
      { status: error.statusCode || 500 }
    );
  }
}

