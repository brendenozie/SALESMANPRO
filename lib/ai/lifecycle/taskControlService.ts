/**
 * lib/ai/lifecycle/taskControlService.ts
 *
 * Administrative & Operational Task Control Service.
 * Implements robust Pause, Resume, Cancel, Abort, Retry, and Expire controls
 * with multi-tenant authorization, BullMQ queue management, cooperative cancellation
 * signals, and authoritative AI credit ledger settlements.
 */

import prisma from "@/server/db/prismadb";
import { TaskRepository } from "./taskRepository";
import { CanonicalTaskRecord, TaskState, TaskActorType } from "./taskTypes";
import { creditLedger } from "@/lib/ai/creditLedger";
import { NotificationService } from "@/lib/notifications/notificationService";
import { getMascotQueue, enqueueMascotJob } from "@/lib/ai/mascot/mascotQueue";

// In-memory set of halted task IDs for rapid sub-millisecond worker checking
const haltedTaskTokens = new Map<string, { status: TaskState; reason: string; timestamp: number }>();

const HALTED_DB_STATUSES = new Set([
  "PAUSED",
  "PAUSE_REQUESTED",
  "CANCELLED",
  "CANCEL_REQUESTED",
  "ABORTED",
  "ABORT_REQUESTED",
  "TIMED_OUT",
  "EXPIRED",
]);

export class TaskControlService {
  /**
   * Fast, low-latency cooperative check for workers to verify if they should halt immediately.
   */
  public static isTaskHalted(taskId: string): { halted: boolean; status?: TaskState; reason?: string } {
    const memorySignal = haltedTaskTokens.get(taskId);
    if (memorySignal) {
      return { halted: true, status: memorySignal.status, reason: memorySignal.reason };
    }
    return { halted: false };
  }

  /**
   * Cross-process authoritative database check for background workers to verify whether a task
   * has been paused, cancelled, aborted, timed out, or expired from another process (e.g., web API).
   */
  public static async checkTaskHaltedInDB(
    taskId: string,
  ): Promise<{ halted: boolean; status?: TaskState; reason?: string }> {
    const mem = this.isTaskHalted(taskId);
    if (mem.halted) {
      return mem;
    }

    if (!taskId || !/^[0-9a-fA-F]{24}$/.test(taskId)) {
      return { halted: false };
    }

    try {
      const task = await prisma.aIAgentTask.findUnique({
        where: { id: taskId },
        select: { status: true, failureReason: true, input: true },
      });

      if (!task) {
        return { halted: false };
      }

      const rawInput = (task.input as any) || {};
      const effectiveStatus = String(rawInput.mascotState || task.status || "");

      if (HALTED_DB_STATUSES.has( String(task.status) ) || HALTED_DB_STATUSES.has(effectiveStatus)) {
        const resolvedStatus = (HALTED_DB_STATUSES.has(String(task.status)) ? task.status : effectiveStatus) as TaskState;
        const reason =
          task.failureReason ||
          rawInput.pauseReason ||
          rawInput.cancellationReason ||
          rawInput.abortReason ||
          `Task status is ${resolvedStatus}`;
        this.signalHalt(taskId, resolvedStatus, reason);
        return { halted: true, status: resolvedStatus, reason };
      }
    } catch {
      // Non-fatal DB read error
    }

    return { halted: false };
  }

  /**
   * Registers a cooperative halt signal so executing workers abort their loop immediately.
   */
  public static signalHalt(taskId: string, status: TaskState, reason: string): void {
    haltedTaskTokens.set(taskId, { status, reason, timestamp: Date.now() });
    // Clean up memory after 1 hour
    setTimeout(() => haltedTaskTokens.delete(taskId), 60 * 60 * 1000);
  }

  /**
   * Clears a cooperative halt signal when a task is resumed or retried.
   */
  public static clearHalt(taskId: string): void {
    haltedTaskTokens.delete(taskId);
  }

  /**
   * PAUSE: Temporarily halts a queued or running task while preserving all progress.
   */
  public static async pauseTask(params: {
    taskId: string;
    actorId?: string;
    actorType?: TaskActorType;
    actorRole?: string;
    companyId?: string;
    isSuperAdmin?: boolean;
    reason?: string;
  }): Promise<{ success: boolean; task?: CanonicalTaskRecord; error?: string }> {
    const { taskId, actorId, actorType = "USER", actorRole = "ADMIN", companyId, isSuperAdmin, reason = "Paused by administrator" } = params;

    const task = await TaskRepository.resolveTask(taskId, { companyId, isSuperAdmin });
    if (!task) {
      return { success: false, error: `Task not found or access denied for ID: ${taskId}` };
    }

    if (task.status === "PAUSED") {
      return { success: true, task }; // Idempotent
    }

    if (task.status !== "RUNNING" && task.status !== "QUEUED" && task.status !== "ASSIGNED") {
      return { success: false, error: `Cannot pause task in status '${task.status}'. Only active tasks can be paused.` };
    }

    // Signal cooperative halt for active workers
    this.signalHalt(task.id, "PAUSED", reason);

    // Attempt to pause or remove job in BullMQ if in queue
    await this.safeRemoveBullMQJob(task.queueJobId || `mascot_${task.id}`);

    // Atomically transition status to PAUSED in MongoDB
    const result = await TaskRepository.transitionStatus({
      taskId: task.id,
      newStatus: "PAUSED",
      actorId,
      actorType,
      actorRole,
      reason,
      additionalData: { pausedAt: new Date().toISOString(), pauseReason: reason },
    });

    if (result.success && result.task) {
      NotificationService.publishEvent({
        title: `Task Paused: ${task.title}`,
        message: `AI agent task #${task.id} has been paused: ${reason}`,
        eventType: "MASCOT_TASK_PAUSED" as any,
        severity: "INFO",
        companyId: task.companyId,
        actionUrl: `/admin/ai/mascot?taskId=${task.id}`,
        resourceType: "mascot_task",
        resourceId: task.id,
        recipientPolicy: { type: "STORE_STAFF" },
        channels: ["IN_APP"],
        idempotencyKey: `pause_${task.id}_${Date.now()}`,
      }).catch(() => {});
    }

    return result;
  }

  /**
   * RESUME: Continues execution of a previously paused task.
   */
  public static async resumeTask(params: {
    taskId: string;
    actorId?: string;
    actorType?: TaskActorType;
    actorRole?: string;
    companyId?: string;
    isSuperAdmin?: boolean;
    reason?: string;
  }): Promise<{ success: boolean; task?: CanonicalTaskRecord; error?: string }> {
    const { taskId, actorId, actorType = "USER", actorRole = "ADMIN", companyId, isSuperAdmin, reason = "Resumed by administrator" } = params;

    const task = await TaskRepository.resolveTask(taskId, { companyId, isSuperAdmin });
    if (!task) {
      return { success: false, error: `Task not found or access denied for ID: ${taskId}` };
    }

    if (task.status !== "PAUSED") {
      return { success: false, error: `Only PAUSED tasks can be resumed. Current status: '${task.status}'.` };
    }

    // Clear halt token
    this.clearHalt(task.id);

    // Transition to QUEUED
    const result = await TaskRepository.transitionStatus({
      taskId: task.id,
      newStatus: "QUEUED",
      actorId,
      actorType,
      actorRole,
      reason: "Resumed by administrator",
      additionalData: { resumedAt: new Date().toISOString() },
    });

    if (!result.success || !result.task) {
      return result;
    }

    // Re-enqueue into BullMQ/Mascot worker
    try {
      await enqueueMascotJob(result.task as any);
    } catch (err: any) {
      console.error(`[TaskControlService] Failed to re-enqueue resumed task #${task.id}:`, err);
    }

    return result;
  }

  /**
   * CANCEL: Gracefully stops a task that is no longer needed and refunds reserved credits.
   */
  public static async cancelTask(params: {
    taskId: string;
    actorId?: string;
    actorType?: TaskActorType;
    actorRole?: string;
    companyId?: string;
    isSuperAdmin?: boolean;
    reason?: string;
  }): Promise<{ success: boolean; task?: CanonicalTaskRecord; error?: string }> {
    const { taskId, actorId, actorType = "USER", actorRole = "ADMIN", companyId, isSuperAdmin, reason = "Cancelled by user" } = params;

    const task = await TaskRepository.resolveTask(taskId, { companyId, isSuperAdmin });
    if (!task) {
      return { success: false, error: `Task not found or access denied for ID: ${taskId}` };
    }

    if (task.status === "CANCELLED") {
      return { success: true, task }; // Idempotent
    }

    if (["COMPLETED", "ABORTED", "EXPIRED", "REJECTED"].includes(task.status)) {
      return { success: false, error: `Cannot cancel task in terminal status '${task.status}'.` };
    }

    // Signal cooperative cancellation
    this.signalHalt(task.id, "CANCELLED", reason);

    // Remove from queue
    await this.safeRemoveBullMQJob(task.queueJobId || `mascot_${task.id}`);

    // Refund reserved credits if unused
    if (task.credits.reservationId && task.companyId) {
      try {
        await creditLedger.refundCredits({
          companyId: task.companyId,
          referenceId: task.credits.reservationId,
          amount: task.credits.reserved,
          description: `Task #${task.id} cancelled: ${reason}`,
          metadata: { taskId: task.id, reason },
        });
      } catch (err: any) {
        console.warn(`[TaskControlService] Credit refund error on cancellation of task #${task.id}:`, err?.message);
      }
    }

    // Transition to CANCELLED
    const result = await TaskRepository.transitionStatus({
      taskId: task.id,
      newStatus: "CANCELLED",
      actorId,
      actorType,
      actorRole,
      reason,
      failureReason: reason,
      additionalData: { cancelledAt: new Date().toISOString(), cancellationReason: reason },
    });

    return result;
  }

  /**
   * ABORT: Forcefully terminates an active task immediately.
   */
  public static async abortTask(params: {
    taskId: string;
    actorId?: string;
    actorType?: TaskActorType;
    actorRole?: string;
    companyId?: string;
    isSuperAdmin?: boolean;
    reason?: string;
  }): Promise<{ success: boolean; task?: CanonicalTaskRecord; error?: string }> {
    const { taskId, actorId, actorType = "ADMIN", actorRole = "SUPER_ADMIN", companyId, isSuperAdmin, reason = "Forcefully aborted by administrator" } = params;

    const task = await TaskRepository.resolveTask(taskId, { companyId, isSuperAdmin });
    if (!task) {
      return { success: false, error: `Task not found or access denied for ID: ${taskId}` };
    }

    if (task.status === "ABORTED") {
      return { success: true, task }; // Idempotent
    }

    // Fast halt token injection
    this.signalHalt(task.id, "ABORTED", reason);

    // Remove from queue
    await this.safeRemoveBullMQJob(task.queueJobId || `mascot_${task.id}`);

    // Reconcile and refund any unused reserved credits
    if (task.credits.reservationId && task.companyId) {
      try {
        const unused = Math.max(0, task.credits.reserved - task.credits.consumed);
        if (unused > 0) {
          await creditLedger.refundCredits({
            companyId: task.companyId,
            referenceId: task.credits.reservationId,
            amount: unused,
            description: `Unused credits refunded after abort of task #${task.id}`,
            metadata: { taskId: task.id, reason },
          });
        }
      } catch (err: any) {
        console.warn(`[TaskControlService] Credit refund error on abort of task #${task.id}:`, err?.message);
      }
    }

    // Transition to ABORTED
    const result = await TaskRepository.transitionStatus({
      taskId: task.id,
      newStatus: "ABORTED",
      actorId,
      actorType,
      actorRole,
      reason,
      failureReason: `Aborted: ${reason}`,
      additionalData: { abortedAt: new Date().toISOString(), abortReason: reason },
    });

    if (result.success && result.task) {
      NotificationService.publishEvent({
        title: `Task Forcefully Aborted: ${task.title}`,
        message: `Administrator aborted task #${task.id}: ${reason}`,
        eventType: "MASCOT_TASK_FAILED" as any,
        severity: "WARNING",
        companyId: task.companyId,
        actionUrl: `/admin/ai/mascot?taskId=${task.id}`,
        resourceType: "mascot_task",
        resourceId: task.id,
        recipientPolicy: { type: "STORE_STAFF" },
        channels: ["IN_APP"],
        idempotencyKey: `abort_${task.id}_${Date.now()}`,
      }).catch(() => {});
    }

    return result;
  }

  /**
   * RETRY: Re-attempts execution for an eligible failed or expired task.
   */
  public static async retryTask(params: {
    taskId: string;
    actorId?: string;
    actorType?: TaskActorType;
    actorRole?: string;
    companyId?: string;
    isSuperAdmin?: boolean;
    reason?: string;
  }): Promise<{ success: boolean; task?: CanonicalTaskRecord; error?: string }> {
    const { taskId, actorId, actorType = "USER", actorRole = "ADMIN", companyId, isSuperAdmin, reason = "Retried by administrator" } = params;

    const task = await TaskRepository.resolveTask(taskId, { companyId, isSuperAdmin });
    if (!task) {
      return { success: false, error: `Task not found or access denied for ID: ${taskId}` };
    }

    if (!["FAILED", "EXPIRED"].includes(task.status)) {
      return { success: false, error: `Cannot retry task in status '${task.status}'. Only FAILED or EXPIRED tasks can be retried.` };
    }

    const currentRetries = task.error?.retryCount || 0;
    if (currentRetries >= task.policy.maxRetries) {
      return { success: false, error: `Maximum retry limit (${task.policy.maxRetries}) reached for task #${task.id}.` };
    }

    this.clearHalt(task.id);

    // Transition to RETRYING -> QUEUED
    await TaskRepository.transitionStatus({
      taskId: task.id,
      newStatus: "RETRYING",
      actorId,
      actorType,
      actorRole,
      reason: `Retry attempt #${currentRetries + 1}`,
      additionalData: {
        taskError: {
          ...(task.error || { message: "Previous attempt failed" }),
          retryCount: currentRetries + 1,
        },
      },
    });

    const result = await TaskRepository.transitionStatus({
      taskId: task.id,
      newStatus: "QUEUED",
      actorId,
      actorType,
      actorRole,
      reason: "Re-enqueued after approved retry",
    });

    if (result.success && result.task) {
      try {
        await enqueueMascotJob(result.task as any);
      } catch (err: any) {
        console.error(`[TaskControlService] Failed to re-enqueue retried task #${task.id}:`, err);
      }
    }

    return result;
  }

  /**
   * EXPIRE: Marks a stale task as EXPIRED and refunds any unused credit reservations.
   */
  public static async expireTask(
    params: {
      taskId: string;
      reason: string;
      actorType?: TaskActorType;
      companyId?: string;
      isSuperAdmin?: boolean;
    },
    scope?: { companyId?: string; isSuperAdmin?: boolean },
  ): Promise<{ success: boolean; task?: CanonicalTaskRecord; error?: string }> {
    const { taskId, reason, actorType = "SCHEDULER" } = params;
    const effectiveScope = {
      companyId: scope?.companyId ?? params.companyId,
      isSuperAdmin:
        scope?.isSuperAdmin ??
        params.isSuperAdmin ??
        (actorType === "SCHEDULER" && !scope?.companyId && !params.companyId),
    };

    const task = await TaskRepository.resolveTask(taskId, effectiveScope);
    if (!task) return { success: false, error: `Task not found or access denied: ${taskId}` };

    if (task.status === "EXPIRED") return { success: true, task };

    this.signalHalt(task.id, "EXPIRED", reason);
    await this.safeRemoveBullMQJob(task.queueJobId || `mascot_${task.id}`);

    // Refund reserved credits
    if (task.credits.reservationId && task.companyId) {
      try {
        const unused = Math.max(0, task.credits.reserved - task.credits.consumed);
        if (unused > 0) {
          await creditLedger.refundCredits({
            companyId: task.companyId,
            referenceId: task.credits.reservationId,
            amount: unused,
            description: `Task #${task.id} expired: ${reason}`,
            metadata: { taskId: task.id, reason },
          });
        }
      } catch (err: any) {
        console.warn(`[TaskControlService] Credit refund error on expiration of task #${task.id}:`, err?.message);
      }
    }

    return await TaskRepository.transitionStatus({
      taskId: task.id,
      newStatus: "EXPIRED",
      actorType,
      reason,
      failureReason: reason,
      additionalData: { expiredAt: new Date().toISOString(), expirationReason: reason },
    });
  }

  /**
   * Safely attempts to remove or discard a job from BullMQ without throwing.
   */
  private static async safeRemoveBullMQJob(jobId: string): Promise<void> {
    try {
      const queue = getMascotQueue();
      const job = await queue.getJob(jobId);
      if (job) {
        const state = await job.getState();
        if (state === "waiting" || state === "delayed" || (state as string) === "paused") {
          await job.remove();
        }
      }
    } catch {
      // Ignored: Queue may be offline or job already removed
    }
  }
}

