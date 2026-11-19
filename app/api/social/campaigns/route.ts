/**
 * app/api/social/campaigns/route.ts
 *
 * Lists and generates/creates marketing campaigns.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { contentStrategyEngine } from "@/lib/social/contentStrategyEngine";
import prisma from "@/server/db/prismadb";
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

    const campaigns = await prisma.socialCampaign.findMany({
      where: { companyId: auth.companyId },
      take: 100,
      include: {
        product: { select: { id: true, name: true, category: true, images: true } },
        _count: { select: { posts: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, campaigns });
  } catch (error: any) {
    console.error("[GET /api/social/campaigns] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch campaigns" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const {
      name,
      objective,
      productId,
      productIds,
      targetPlatforms,
      contentPillars,
      durationDays,
      planningMode,
      startDate,
      endDate,
      postingFrequency,
      preferredPostingTimes,
      contentMix,
      tone,
      promotionOrOffer,
      callToAction,
      includeMediaGeneration,
      budget,
    } = body;

    if (!name || !objective || !targetPlatforms?.length || !contentPillars?.length) {
      return NextResponse.json(
        { success: false, error: "Campaign name, objective, platforms, and content pillars are required." },
        { status: 400 }
      );
    }

    const campaignResult = await contentStrategyEngine.generateCampaign({
      companyId: auth.companyId,
      name,
      objective,
      productId,
      productIds,
      targetPlatforms,
      contentPillars,
      durationDays,
      planningMode,
      startDate,
      endDate,
      postingFrequency,
      preferredPostingTimes,
      contentMix,
      tone,
      promotionOrOffer,
      callToAction,
      includeMediaGeneration,
      budget,
    });

    return NextResponse.json({
      success: true,
      campaign: campaignResult,
    });
  } catch (error: any) {
    console.error("[POST /api/social/campaigns] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create campaign" },
      { status: error.statusCode || 500 }
    );
  }
}
