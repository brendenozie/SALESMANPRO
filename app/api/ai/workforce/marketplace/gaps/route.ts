import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/workforce/marketplace/gaps/route.ts
 *
 * Super Admin & Ghuba Marketplace Supply/Demand Gap Intelligence.
 * Monitors unmet buyer search volume, low-liquidity categories, and seller recruitment targets.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveAIAuth } from "@/lib/ai/authHelper";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    if (auth.role !== "SUPER_ADMIN") {
      return NextResponse.json({ success: false, error: "Super Admin privileges required." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const urgency = searchParams.get("urgency");
    const status = searchParams.get("status");

    const where: any = {};
    if (category) where.category = { contains: category, mode: "insensitive" };
    if (urgency) where.urgencyLevel = urgency;
    if (status) where.status = status;

    const [gaps, totalGaps, activeListings] = await Promise.all([
      prisma.marketplaceSupplyGap.findMany({
        where,
        orderBy: [{ unmetSearchVolume: "desc" }, { updatedAt: "desc" }],
        take: 50,
      }),
      prisma.marketplaceSupplyGap.count({ where }),
      prisma.marketplaceListings.count({ where: { status: "ACTIVE" } }).catch(() => 0),
    ]);

    return NextResponse.json({
      success: true,
      gaps,
      totalGaps,
      activeMarketplaceListings: activeListings,
    });
  } catch (error: any) {
    console.error("[WORKFORCE_MARKETPLACE_GAPS_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to query marketplace gaps" },
      { status: error.statusCode || 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    if (auth.role !== "SUPER_ADMIN") {
      return NextResponse.json({ success: false, error: "Super Admin privileges required." }, { status: 403 });
    }

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const {
      category,
      location,
      unmetSearchVolume = 10,
      activeListingCount = 0,
      averagePriceKES,
      urgencyLevel = "MEDIUM",
      recommendedSellersCount = 5,
    } = body;

    if (!category || !location) {
      return NextResponse.json({ success: false, error: "Category and location are required." }, { status: 400 });
    }

    const gap = await prisma.marketplaceSupplyGap.create({
      data: {
        category,
        location,
        unmetSearchVolume,
        activeListingCount,
        averagePriceKES: averagePriceKES ? Number(averagePriceKES) : undefined,
        urgencyLevel,
        recommendedSellersCount,
      },
    });

    return NextResponse.json({ success: true, gap });
  } catch (error: any) {
    console.error("[WORKFORCE_MARKETPLACE_GAPS_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to record marketplace gap" },
      { status: error.statusCode || 500 },
    );
  }
}
