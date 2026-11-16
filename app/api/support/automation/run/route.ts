import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { resolveSupportActor } from "@/lib/support/supportAuth";
import { runSupportAutomationSweep } from "@/lib/support/supportAutomation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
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

    const body = await req.json().catch(() => ({}));
    const summary = await runSupportAutomationSweep({
      warningWindowMinutes: body.warningWindowMinutes,
      autoCloseAfterHours: body.autoCloseAfterHours,
    });

    return NextResponse.json({ success: true, summary });
  } catch (err: any) {
    console.error("POST /api/support/automation/run error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Automation sweep failed" },
      { status: 500 }
    );
  }
}
