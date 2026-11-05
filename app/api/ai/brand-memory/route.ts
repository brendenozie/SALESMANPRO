/**
 * app/api/ai/brand-memory/route.ts
 *
 * GET & POST /api/ai/brand-memory
 * Manages authorized Brand Memory guidelines (identity, colors, tone, keywords, USPs)
 * for a tenant company.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { brandMemoryService } from "@/lib/ai/brand/brandMemoryService";

export async function GET(req: Request) {
  try {
    const auth = await resolveAIAuth(req);
    const profile = await brandMemoryService.getBrandProfile(auth.companyId);

    return NextResponse.json({
      success: true,
      brandProfile: profile,
    });
  } catch (error: any) {
    console.error("[GET_BRAND_MEMORY_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to retrieve brand profile" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await resolveAIAuth(req);
    const body = await req.json();

    const updated = await brandMemoryService.updateBrandProfile(auth.companyId, body);

    return NextResponse.json({
      success: true,
      brandProfile: updated,
    });
  } catch (error: any) {
    console.error("[POST_BRAND_MEMORY_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update brand profile" },
      { status: error.statusCode || 500 }
    );
  }
}

