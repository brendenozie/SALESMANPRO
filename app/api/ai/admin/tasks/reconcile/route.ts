import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/admin/tasks/reconcile/route.ts
 *
 * Triggers an immediate AgentTaskWatchdog reconciliation and health sweep.
 */

import { NextRequest, NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { AgentTaskWatchdog } from "@/lib/ai/lifecycle/taskWatchdog";

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);

    if (auth.role !== "SUPER_ADMIN" && auth.role !== "ADMIN" && auth.role !== "MANAGER") {
      return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 403 });
    }

    const telemetry = await AgentTaskWatchdog.sweep();

    return NextResponse.json({
      success: true,
      message: "Watchdog task reconciliation sweep completed.",
      telemetry,
    });
  } catch (error: any) {
    console.error("[WATCHDOG_RECONCILE_API_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to execute watchdog sweep" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);

    if (auth.role !== "SUPER_ADMIN" && auth.role !== "ADMIN" && auth.role !== "MANAGER") {
      return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 403 });
    }

    const lastTelemetry = AgentTaskWatchdog.getLastTelemetry();

    return NextResponse.json({
      success: true,
      lastTelemetry,
    });
  } catch (error: any) {
    console.error("[WATCHDOG_GET_TELEMETRY_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch telemetry" },
      { status: error.statusCode || 500 }
    );
  }
}

