import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { resolveSupportActor } from "@/lib/support/supportAuth";
import { runSupportAutomationSweep } from "@/lib/support/supportAutomation";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const authHeader = req.headers.get("authorization") || "";
    const cronSecret = process.env.CRON_SECRET;
    const isValidCron =
      Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;

    if (!isValidCron) {
      const session = await getAuthSession();
      const actor = resolveSupportActor(session);
      if (!actor) {
        return NextResponse.json(
          { success: false, error: "Authentication required" },
          { status: 401 }
        );
      }
      if (!actor.isSuperAdmin) {
        return NextResponse.json(
          { success: false, error: "Forbidden: SUPER_ADMIN required" },
          { status: 403 }
        );
      }
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = payloadSchema.safeParse(rawBody);
    if (!parsedBody.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsedBody.data as any;
    const summary = await runSupportAutomationSweep({
      warningWindowMinutes: body.warningWindowMinutes,
      autoCloseAfterHours: body.autoCloseAfterHours,
    });

    return NextResponse.json({ success: true, summary });
  } catch (err: any) {
    console.error("POST /api/support/automation/run error:", err);
    return NextResponse.json(
      { success: false, error: "Automation sweep failed" },
      { status: 500 }
    );
  }
}
