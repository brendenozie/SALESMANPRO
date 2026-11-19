import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/workforce/tasks/[id]/route.ts
 *
 * Inspect task details, complete step-by-step executions, tool calls,
 * cancellation, pause, resume, and abort for workforce tasks.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { TaskRepository } from "@/lib/ai/lifecycle/taskRepository";
import { TaskControlService } from "@/lib/ai/lifecycle/taskControlService";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }

    const isSuperAdmin = auth.role === "SUPER_ADMIN";
    const canonicalTask = await TaskRepository.resolveTask(id, {
      companyId: auth.companyId,
      isSuperAdmin,
    });

    if (!canonicalTask) {
      return NextResponse.json({ success: false, error: "Task not found or access denied" }, { status: 404 });
    }

    // Include executions for granular step inspection
    const executions = await prisma.aIAgentExecution.findMany({
      take: 500,
      where: { taskId: canonicalTask.id },
      orderBy: { stepNumber: "asc" },
    });

    return NextResponse.json({
      success: true,
      task: {
        ...canonicalTask,
        executions,
      },
    });
  } catch (error: any) {
    console.error("[WORKFORCE_TASK_GET_BY_ID_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve task details" },
      { status: error.statusCode || 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const { searchParams } = new URL(req.url);
    const reason = searchParams.get("reason") || "Cancelled by user";

    const isSuperAdmin = auth.role === "SUPER_ADMIN";
    const result = await TaskControlService.cancelTask({
      taskId: id,
      actorId: auth.userId,
      actorRole: auth.role,
      companyId: auth.companyId,
      isSuperAdmin,
      reason,
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, task: result.task, message: "Task cancelled successfully." });
  } catch (error: any) {
    console.error("[WORKFORCE_TASK_CANCEL_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to cancel task" },
      { status: error.statusCode || 500 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = payloadSchema.safeParse(rawBody);
    if (!parsedBody.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsedBody.data as any;
    const { action, reason } = body;

    const isSuperAdmin = auth.role === "SUPER_ADMIN";

    let result;
    switch (action?.toUpperCase()) {
      case "PAUSE":
        result = await TaskControlService.pauseTask({
          taskId: id,
          actorId: auth.userId,
          actorRole: auth.role,
          companyId: auth.companyId,
          isSuperAdmin,
          reason: reason || "Paused by operator",
        });
        break;

      case "RESUME":
        result = await TaskControlService.resumeTask({
          taskId: id,
          actorId: auth.userId,
          actorRole: auth.role,
          companyId: auth.companyId,
          isSuperAdmin,
        });
        break;

      case "ABORT":
        result = await TaskControlService.abortTask({
          taskId: id,
          actorId: auth.userId,
          actorRole: auth.role,
          companyId: auth.companyId,
          isSuperAdmin,
          reason: reason || "Forcefully aborted by administrator",
        });
        break;

      case "RETRY":
        result = await TaskControlService.retryTask({
          taskId: id,
          actorId: auth.userId,
          actorRole: auth.role,
          companyId: auth.companyId,
          isSuperAdmin,
        });
        break;

      default:
        return NextResponse.json(
          { success: false, error: `Invalid action '${action}'. Supported actions: PAUSE, RESUME, ABORT, RETRY.` },
          { status: 400 }
        );
    }

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, task: result.task });
  } catch (error: any) {
    console.error("[WORKFORCE_TASK_PATCH_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to modify task state" },
      { status: error.statusCode || 500 },
    );
  }
}
