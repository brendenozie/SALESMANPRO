import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/tasks/[id]/abort/route.ts
 *
 * Forcefully terminates a running or queued background task immediately.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotTaskService } from "@/lib/ai/mascot/taskService";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const taskId = params.id;
    const body = await req.json().catch(() => ({}));
    const { companyId, reason = "Forcefully aborted by administrator" } = body;

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId,
    });

    const updatedTask = await MascotTaskService.abortTask(
      taskId,
      context.userId,
      context.companyId,
      reason,
      context.isSuperAdmin
    );

    return NextResponse.json({
      success: true,
      task: updatedTask,
      message: "Task aborted successfully.",
    });
  } catch (error: any) {
    console.error("[MASCOT_TASK_ABORT_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to abort task" },
      { status: 400 }
    );
  }
}

