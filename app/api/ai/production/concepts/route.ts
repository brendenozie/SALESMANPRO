/**
 * app/api/ai/production/concepts/route.ts
 *
 * POST /api/ai/production/concepts
 * Generates 2-3 distinct creative concepts for user review and selection
 * before initiating expensive production workflows.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { creativeProductionOrchestrator } from "@/lib/ai/production/creativeProductionOrchestrator";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";

export async function POST(req: Request) {
  try {
    const auth = await resolveAIAuth(req);

    if (!auth.isFirstStore) {
      const accessCheck = await enforceAiStudioAccess(auth.companyId);
      if (!accessCheck.allowed) {
        return NextResponse.json(
          { success: false, error: accessCheck.message, upgradeRequired: accessCheck.upgradeRequired },
          { status: 403 }
        );
      }
    }

    const body = await req.json();
    const { prompt, productId } = body;

    if (!prompt) {
      return NextResponse.json({ success: false, error: "Prompt is required" }, { status: 400 });
    }

    const concepts = await creativeProductionOrchestrator.generateCreativeConcepts(
      prompt,
      {
        companyId: auth.companyId,
        userId: auth.userId,
        source: "WEB",
      },
      productId
    );

    return NextResponse.json({
      success: true,
      concepts,
    });
  } catch (error: any) {
    console.error("[PRODUCTION_CONCEPTS_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to generate creative concepts" },
      { status: error.statusCode || 500 }
    );
  }
}

