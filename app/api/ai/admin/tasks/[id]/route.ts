import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/admin/tasks/[id]/route.ts
 *
 * Detailed inspection and administrative controls (Pause, Resume, Cancel, Abort, Retry, Extend Expiry)
 * for a single AI Agent task.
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
  { params }: { params: Promise<{ id: string }> }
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

    const executions = await prisma.aIAgentExecution.findMany({
      where: { taskId: canonicalTask.id },
      orderBy: { stepNumber: "asc" },
      take: 200,
    });

    return NextResponse.json({
      success: true,
      task: {
        ...canonicalTask,
        executions,
      },
    });
  } catch (error: any) {
    console.error("[ADMIN_SINGLE_TASK_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve task" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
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
    const { action, reason, extendHours } = body;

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
          reason: reason || "Paused by administrator",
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

      case "CANCEL":
        result = await TaskControlService.cancelTask({
          taskId: id,
          actorId: auth.userId,
          actorRole: auth.role,
          companyId: auth.companyId,
          isSuperAdmin,
          reason: reason || "Cancelled by administrator",
        });
        break;

      case "ABORT":
        result = await TaskControlService.abortTask({
          taskId: id,
          actorId: auth.userId,
          actorRole: auth.role,
          companyId: auth.companyId,
          isSuperAdmin,
          reason: reason || "Aborted by administrator",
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

      case "EXTEND_EXPIRY": {
        const hours = typeof extendHours === "number" ? extendHours : 24;
        const task = await TaskRepository.resolveTask(id, { companyId: auth.companyId, isSuperAdmin });
        if (!task) {
          return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });
        }
        const currentExp = task.timestamps.expiresAt ? new Date(task.timestamps.expiresAt).getTime() : Date.now();
        const newExpIso = new Date(currentExp + hours * 60 * 60 * 1000).toISOString();

        const rawInput = await TaskRepository.getRawInput(task.id);
        rawInput.expiresAt = newExpIso;
        if (!rawInput.timestamps) rawInput.timestamps = {};
        rawInput.timestamps.expiresAt = newExpIso;

        await prisma.aIAgentTask.update({
          where: { id: task.id },
          data: { input: rawInput },
        });

        result = { success: true, task: await TaskRepository.resolveTask(task.id, { isSuperAdmin: true }) };
        break;
      }

      default:
        return NextResponse.json(
          { success: false, error: `Invalid action '${action}'. Supported: PAUSE, RESUME, CANCEL, ABORT, RETRY, EXTEND_EXPIRY.` },
          { status: 400 }
        );
    }

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, task: result.task, message: `Task ${action.toLowerCase()} successful.` });
  } catch (error: any) {
    console.error("[ADMIN_SINGLE_TASK_ACTION_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to execute administrative task action" },
      { status: error.statusCode || 500 }
    );
  }
}

