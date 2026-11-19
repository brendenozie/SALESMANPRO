import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/tasks/[id]/approve/route.ts
 *
 * Approves a paused/awaiting-approval background task.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotTaskService } from "@/lib/ai/mascot/taskService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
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
    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = payloadSchema.safeParse(rawBody);
    if (!parsedBody.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsedBody.data as any;
    const { companyId } = body;

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId,
    });

    const updatedTask = await MascotTaskService.approveTask(
      taskId,
      context.userId,
      context.companyId,
      context.userRole
    );

    return NextResponse.json({
      success: true,
      task: updatedTask,
      message: "Task approved successfully. Execution has been queued.",
    });
  } catch (error: any) {
    console.error("[MASCOT_TASK_APPROVE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to approve task" },
      { status: 400 }
    );
  }
}
