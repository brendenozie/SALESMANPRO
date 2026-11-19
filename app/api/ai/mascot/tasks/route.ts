import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/tasks/route.ts
 *
 * Scoped API endpoint for listing and initiating Mascot Background AI Tasks.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotTaskService } from "@/lib/ai/mascot/taskService";
import { MascotTaskType, MascotTaskPriority, MascotTaskState } from "@/lib/ai/mascot/taskTypes";

import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const companyIdParam = searchParams.get("companyId") || undefined;
    const statusParam = searchParams.get("status") as MascotTaskState | undefined;
    const taskTypeParam = searchParams.get("taskType") as MascotTaskType | undefined;
    const search = searchParams.get("search") || undefined;
    const limit = clampLimit(searchParams.get("limit"), 20, 100);
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId: companyIdParam,
    });

    const result = await MascotTaskService.getTasksForTenant(
      context.companyId,
      {
        status: statusParam,
        taskType: taskTypeParam,
        search,
        limit,
        offset,
      },
      context.isSuperAdmin
    );

    return NextResponse.json({
      success: true,
      tasks: result.tasks,
      total: result.total,
    });
  } catch (error: any) {
    console.error("[MASCOT_TASKS_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch tasks" },
      { status: 400 }
    );
  }
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const {
      companyId,
      taskType,
      title,
      description,
      priority,
      requiresApproval,
      approvalDetails,
      subtasks,
      input = {},
      creditCost,
    } = body;

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId,
    });

    if (!taskType || !title) {
      return NextResponse.json(
        { success: false, error: "taskType and title are required" },
        { status: 400 }
      );
    }

    const task = await MascotTaskService.createTask({
      companyId: context.companyId,
      storeSlug: context.storeSlug,
      userId: context.userId,
      userRole: context.userRole,
      taskType: taskType as MascotTaskType,
      title,
      description,
      priority: (priority as MascotTaskPriority) || 2,
      requiresApproval: !!requiresApproval,
      approvalDetails,
      subtasks,
      input,
      creditCost: creditCost ?? 10,
    });

    return NextResponse.json({
      success: true,
      task,
    });
  } catch (error: any) {
    console.error("[MASCOT_TASKS_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to create task" },
      { status: 400 }
    );
  }
}
