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

export async function POST(req: Request) {
  try {
    const auth = await resolveAIAuth(req);
    const body = await req.json();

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
      { success: false, error: error.message || "Quality assurance audit failed" },
      { status: error.statusCode || 500 }
    );
  }
}

