import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/workforce/cron/briefing/route.ts
 *
 * Scheduled Cron Trigger Endpoint for Store Manager Daily Briefing.
 * Scheduled for 07:00 EAT (04:00 UTC).
 * Supports standard Authorization header (Bearer token) or CRON_SECRET check.
 */

import { NextRequest, NextResponse } from "next/server";
import { triggerDailyStoreBriefings } from "@/lib/ai/workforce/scheduler";
import { requireSuperAdmin } from "@/lib/ai/authHelper";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  return handleCron(req);
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  return handleCron(req);
}

async function handleCron(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    const urlKey = new URL(req.url).searchParams.get("key");

    const hasValidCronSecret =
      Boolean(cronSecret && cronSecret.trim().length > 0) &&
      (authHeader === `Bearer ${cronSecret}` || urlKey === cronSecret);

    if (!hasValidCronSecret) {
      try {
        await requireSuperAdmin(req);
      } catch {
        return NextResponse.json({ success: false, error: "Unauthorized cron invocation." }, { status: 401 });
      }
    }

    const result = await triggerDailyStoreBriefings();

    return NextResponse.json({
      success: true,
      message: "Daily briefings generation completed.",
      timestamp: new Date().toISOString(),
      result,
    });
  } catch (error: any) {
    console.error("[CRON_BRIEFING_ENDPOINT_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to run daily briefings cron" },
      { status: 500 },
    );
  }
}
