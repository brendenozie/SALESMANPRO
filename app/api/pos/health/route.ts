import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

  export async function GET(req?: Request) {
    const session = await getAuthSession().catch(() => null);
    return NextResponse.json(
      {
        status: "healthy",
        serverTime: new Date().toISOString(),
        minClientVersion: "1.0.0",
        latestRevision: Date.now(),
        authenticated: !!session,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }

  export async function OPTIONS() {
    return new NextResponse(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, X-POS-Device-Id",
      },
    });
  }
