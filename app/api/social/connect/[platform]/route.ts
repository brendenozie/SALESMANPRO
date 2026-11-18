/**
 * app/api/social/connect/[platform]/route.ts
 * Placeholder for social platform OAuth connection initiation.
 */
import { NextResponse } from "next/server";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  return NextResponse.json(
    { success: false, message: "Social connect endpoint not configured" },
    { status: 501 }
  );
}
