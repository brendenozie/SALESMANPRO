import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/production/package/route.ts
 *
 * POST /api/ai/production/package
 * Orchestrates multi-deliverable commercial production (Marketplace listing,
 * Social Campaign, WhatsApp Broadcast, Promotional Video Storyboard, Graphic Prompts)
 * with independent Quality Assurance evaluation and scoring.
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
        { success: false, error: "Please create or select an active store before producing creative packages." },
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
    const {
      prompt,
      chosenConcept,
      productId,
      includeVideoStoryboard = true,
      includeSocialCampaign = true,
      includeWhatsApp = true,
      includeMarketplaceListing = true,
      idempotencyKey,
    } = body;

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

    const resultPackage = await creativeProductionOrchestrator.producePackage(
      {
        userRequest: prompt,
        chosenConcept,
        productId,
        includeVideoStoryboard,
        includeSocialCampaign,
        includeWhatsApp,
        includeMarketplaceListing,
      },
      {
        companyId: auth.companyId,
        userId: auth.userId,
        source: "WEB",
        idempotencyKey,
      }
    );

    return NextResponse.json({
      success: true,
      package: resultPackage,
      overallQualityScore: resultPackage.overallQualityScore,
      creditsConsumed: resultPackage.totalCreditsConsumed,
    });
  } catch (error: any) {
    console.error("[PRODUCTION_PACKAGE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to produce creative package" },
      { status: error.statusCode || 500 }
    );
  }
}

