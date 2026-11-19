/**
 * app/api/ads/serve/route.ts
 *
 * Lightweight High-Performance Ad Serving Endpoint.
 * Resolves active contextual ads for Ghuba, Storefronts, and SalesmanPro pages.
 */

import { NextRequest, NextResponse } from "next/server";
import { AdServingEngine } from "@/lib/ads/adServingEngine";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const placementCode = searchParams.get("placementCode");
    const category = searchParams.get("category") || undefined;
    const location = searchParams.get("location") || undefined;
    const searchQuery = searchParams.get("q") || undefined;
    const limit = clampLimit(searchParams.get("limit"), 5, 100);

    if (!placementCode) {
      return NextResponse.json(
        { success: false, error: "placementCode parameter is required." },
        { status: 400 },
      );
    }

    const ads = await AdServingEngine.serveAds({
      placementCode,
      category,
      location,
      searchQuery,
      limit,
    });

    return NextResponse.json({
      success: true,
      placementCode,
      ads,
      count: ads.length,
    });
  } catch (error: any) {
    console.error("[ADS_SERVE_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to serve ads" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { placementCode, category, location, searchQuery, limit = 5, viewerSessionId } = body;

    if (!placementCode) {
      return NextResponse.json(
        { success: false, error: "placementCode is required." },
        { status: 400 },
      );
    }

    const ads = await AdServingEngine.serveAds({
      placementCode,
      category,
      location,
      searchQuery,
      viewerSessionId,
      limit,
    });

    return NextResponse.json({
      success: true,
      placementCode,
      ads,
      count: ads.length,
    });
  } catch (error: any) {
    console.error("[ADS_SERVE_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to serve ads" },
      { status: 500 },
    );
  }
}
