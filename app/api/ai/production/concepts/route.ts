import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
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
import prisma from "@/server/db/prismadb";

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

    if (auth.isFirstStore || !auth.companyId || !/^[0-9a-fA-F]{24}$/.test(auth.companyId)) {
      return NextResponse.json(
        { success: false, error: "Please create or select an active store before generating creative concepts." },
        { status: 403 }
      );
    }

    const accessCheck = await enforceAiStudioAccess(auth.companyId);
    if (!accessCheck.allowed) {
      return NextResponse.json(
        { success: false, error: accessCheck.message, upgradeRequired: accessCheck.upgradeRequired },
        { status: 403 }
      );
    }

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { prompt, productId } = body;

    if (!prompt) {
      return NextResponse.json({ success: false, error: "Prompt is required" }, { status: 400 });
    }

    if (productId) {
      const product = await prisma.product.findFirst({
        where: { id: productId, companyId: auth.companyId },
        select: { id: true },
      });
      if (!product) {
        return NextResponse.json(
          { success: false, error: "Product not found or does not belong to your store." },
          { status: 403 }
        );
      }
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
      { success: false, error: "Failed to generate creative concepts" },
      { status: error.statusCode || 500 }
    );
  }
}

