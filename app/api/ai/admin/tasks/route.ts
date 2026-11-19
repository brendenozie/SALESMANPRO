import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/admin/tasks/route.ts
 *
 * Unified Administrator AI Agent Task Management API.
 * Provides platform-wide and tenant-scoped task listing, health metrics,
 * real-time queue states, filtering, search, and bulk operations.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { TaskRepository } from "@/lib/ai/lifecycle/taskRepository";
import { TaskControlService } from "@/lib/ai/lifecycle/taskControlService";
import { TaskState } from "@/lib/ai/lifecycle/taskTypes";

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
    const auth = await resolveAIAuth(req);
    const { searchParams } = new URL(req.url);

    const isSuperAdmin = auth.role === "SUPER_ADMIN";
    const companyId = isSuperAdmin ? searchParams.get("companyId") || undefined : auth.companyId;

    const statusParam = searchParams.get("status") as TaskState | null;
    const healthParam = searchParams.get("health") || undefined;
    const agentIdParam = searchParams.get("agentId") || undefined;
    const taskTypeParam = searchParams.get("taskType") || undefined;
    const searchParam = searchParams.get("search") || undefined;
    const limit = clampLimit(searchParams.get("limit"), 25, 100);
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    // 1. Fetch filtered tasks
    const { tasks, total } = await TaskRepository.queryTasks({
      companyId,
      isSuperAdmin,
      status: statusParam || undefined,
      health: healthParam,
      agentId: agentIdParam,
      taskType: taskTypeParam,
      search: searchParam,
      limit,
      offset,
    });

    // 2. Compute aggregate statistics
    const statsWhere: any = {};
    if (!isSuperAdmin && companyId) {
      statsWhere.companyId = companyId;
    }

    const [
      totalCount,
      queuedCount,
      runningCount,
      pausedCount,
      waitingApprovalCount,
      failedCount,
      completedCount,
      cancelledCount,
      abortedCount,
      expiredCount,
    ] = await Promise.all([
      prisma.aIAgentTask.count({ where: statsWhere }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "QUEUED" as any } }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "RUNNING" as any } }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "PAUSED" as any } }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "WAITING_APPROVAL" as any } }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "FAILED" as any } }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "COMPLETED" as any } }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "CANCELLED" as any } }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "ABORTED" as any } }),
      prisma.aIAgentTask.count({ where: { ...statsWhere, status: "EXPIRED" as any } }),
    ]);

    const staleCount = tasks.filter((t) => t.health === "STALE").length;
    const orphanedCount = tasks.filter((t) => t.health === "ORPHANED").length;

    return NextResponse.json({
      success: true,
      tasks,
      total,
      metrics: {
        total: totalCount,
        queued: queuedCount,
        running: runningCount,
        paused: pausedCount,
        waitingApproval: waitingApprovalCount,
        failed: failedCount,
        completed: completedCount,
        cancelled: cancelledCount,
        aborted: abortedCount,
        expired: expiredCount,
        stale: staleCount,
        orphaned: orphanedCount,
      },
    });
  } catch (error: any) {
    console.error("[ADMIN_TASKS_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to load admin tasks" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = payloadSchema.safeParse(rawBody);
    if (!parsedBody.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsedBody.data as any;
    const { action, taskIds, reason = "Bulk administrative action" } = body;

    const isSuperAdmin = auth.role === "SUPER_ADMIN";

    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      return NextResponse.json({ success: false, error: "taskIds array required." }, { status: 400 });
    }

    const results: Array<{ taskId: string; success: boolean; error?: string }> = [];

    for (const taskId of taskIds) {
      try {
        switch (action) {
          case "EXPIRE_STALE": {
            const expRes = await TaskControlService.expireTask({
              taskId,
              reason: `Bulk expired: ${reason}`,
              actorType: "ADMIN",
              companyId: auth.companyId,
              isSuperAdmin,
            });
            results.push({ taskId, success: expRes.success, error: expRes.error });
            break;
          }

          case "CANCEL_OBSOLETE": {
            const canRes = await TaskControlService.cancelTask({
              taskId,
              actorId: auth.userId,
              actorRole: auth.role,
              companyId: auth.companyId,
              isSuperAdmin,
              reason: `Bulk cancelled: ${reason}`,
            });
            results.push({ taskId, success: canRes.success, error: canRes.error });
            break;
          }

          case "RETRY_FAILED": {
            const retRes = await TaskControlService.retryTask({
              taskId,
              actorId: auth.userId,
              actorRole: auth.role,
              companyId: auth.companyId,
              isSuperAdmin,
            });
            results.push({ taskId, success: retRes.success, error: retRes.error });
            break;
          }

          default:
            results.push({ taskId, success: false, error: `Unsupported bulk action: ${action}` });
        }
      } catch (err: any) {
        results.push({ taskId, success: false, error: err?.message });
      }
    }

    return NextResponse.json({
      success: true,
      action,
      processedCount: results.length,
      successCount: results.filter((r) => r.success).length,
      results,
    });
  } catch (error: any) {
    console.error("[ADMIN_TASKS_BULK_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Bulk operation failed" },
      { status: error.statusCode || 500 }
    );
  }
}

