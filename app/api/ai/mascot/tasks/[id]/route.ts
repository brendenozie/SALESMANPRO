import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/tasks/[id]/route.ts
 *
 * Scoped API endpoint for retrieving a single Mascot task detail and live status.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotTaskService } from "@/lib/ai/mascot/taskService";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const taskId = params.id;
    const { searchParams } = new URL(req.url);
    const companyIdParam = searchParams.get("companyId") || undefined;

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId: companyIdParam,
    });

    const task = await MascotTaskService.getTaskById(
      taskId,
      context.companyId,
      context.isSuperAdmin
    );

    if (!task) {
      return NextResponse.json(
        { success: false, error: "Task not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      task,
    });
  } catch (error: any) {
    console.error("[MASCOT_TASK_GET_DETAIL_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch task" },
      { status: 400 }
    );
  }
}
