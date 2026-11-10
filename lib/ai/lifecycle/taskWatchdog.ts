/**
 * lib/ai/lifecycle/taskWatchdog.ts
 *
 * AgentTaskWatchdog: Dedicated background service that continuously monitors
 * the entire AI Agent ecosystem across SalesmanPro, Ghuba, and WhatsApp AI.
 *
 * Identifies tasks that have stopped progressing, detects missing worker heartbeats,
 * auto-expires stale tasks, reconciles Redis/BullMQ inconsistencies, and ensures
 * zero unmanaged or indefinitely stuck tasks.
 */

import prisma from "@/server/db/prismadb";
import { TaskRepository } from "./taskRepository";
import { TaskControlService } from "./taskControlService";
import { TaskLifecycleEngine, EXECUTION_STATES, INITIAL_STATES } from "./taskLifecycle";
import { NotificationService } from "@/lib/notifications/notificationService";
import { getMascotQueue } from "@/lib/ai/mascot/mascotQueue";
import { creditLedger } from "@/lib/ai/creditLedger";

export interface WatchdogTelemetry {
  timestamp: string;
  scannedCount: number;
  expiredCount: number;
  reconciledCount: number;
  heartbeatFailuresCount: number;
  approvalExpiredCount: number;
  orphanedJobsResolved: number;
  durationMs: number;
}

export class AgentTaskWatchdog {
  private static isRunning = false;
  private static timer: NodeJS.Timeout | null = null;
  private static lastTelemetry: WatchdogTelemetry | null = null;

  /**
   * Returns the most recent watchdog audit sweep metrics.
   */
  public static getLastTelemetry(): WatchdogTelemetry | null {
    return this.lastTelemetry;
  }

  /**
   * Executes a complete system-wide sweep across all agent tasks.
   */
  public static async sweep(): Promise<WatchdogTelemetry> {
    if (this.isRunning) {
      console.log("[AgentTaskWatchdog] Sweep already in progress. Skipping concurrent run.");
      return this.lastTelemetry || {
        timestamp: new Date().toISOString(),
        scannedCount: 0,
        expiredCount: 0,
        reconciledCount: 0,
        heartbeatFailuresCount: 0,
        approvalExpiredCount: 0,
        orphanedJobsResolved: 0,
        durationMs: 0,
      };
    }

    this.isRunning = true;
    const startTime = Date.now();

    let scannedCount = 0;
    let expiredCount = 0;
    let reconciledCount = 0;
    let heartbeatFailuresCount = 0;
    let approvalExpiredCount = 0;
    let orphanedJobsResolved = 0;

    try {
      console.log("🔍 [AgentTaskWatchdog] Commencing system-wide task reconciliation sweep...");

      // 1. Fetch all non-terminal tasks from MongoDB
      const candidateStatuses = Array.from(new Set([...INITIAL_STATES, ...EXECUTION_STATES]));

      const rawTasks = await prisma.aIAgentTask.findMany({
        where: {
          status: { in: candidateStatuses as any },
        },
        include: {
          agent: true,
          approvals: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
        take: 200, // Process in bounded batches
        orderBy: { updatedAt: "asc" },
      });

      scannedCount = rawTasks.length;

      // Check BullMQ connection readiness
      let bullmqQueue: any = null;
      try {
        bullmqQueue = getMascotQueue();
      } catch {
        bullmqQueue = null;
      }

      for (const raw of rawTasks) {
        const canonical = await TaskRepository.resolveTask(raw.id, { isSuperAdmin: true });
        if (!canonical) continue;

        // A. Check for Shelf-Life and Execution Timeout Expiration
        const expirationCheck = TaskLifecycleEngine.shouldExpire({
          status: canonical.status,
          createdAt: canonical.timestamps.createdAt,
          startedAt: canonical.timestamps.startedAt,
          lastHeartbeatAt: canonical.timestamps.lastHeartbeatAt,
          expiresAt: canonical.timestamps.expiresAt,
          deadlineAt: canonical.timestamps.deadlineAt,
          policy: canonical.policy,
        });

        if (expirationCheck.expire) {
          const reason = expirationCheck.reason || "Task exceeded permitted lifetime.";
          console.log(`⏱️ [AgentTaskWatchdog] Expiring task #${canonical.id} (${canonical.status}): ${reason}`);

          await TaskControlService.expireTask({
            taskId: canonical.id,
            reason,
            actorType: "SCHEDULER",
          });

          expiredCount++;
          if (canonical.status === "WAITING_APPROVAL") approvalExpiredCount++;
          continue;
        }

        // B. Detect Missing Worker Heartbeats for RUNNING tasks (> 10 mins silent)
        if (canonical.status === "RUNNING") {
          const lastActiveStr = canonical.timestamps.lastHeartbeatAt || canonical.timestamps.startedAt || canonical.timestamps.createdAt;
          const silentMinutes = (Date.now() - new Date(lastActiveStr).getTime()) / (60 * 1000);

          if (silentMinutes > 10) {
            console.warn(`⚠️ [AgentTaskWatchdog] Task #${canonical.id} running without heartbeat for ${silentMinutes.toFixed(1)}m. Marking FAILED.`);
            heartbeatFailuresCount++;

            // Release/refund any remaining reserved credits before marking FAILED / TIMED_OUT
            try {
              if (typeof (TaskRepository as any).releaseRemainingReservedCredits === "function") {
                await (TaskRepository as any).releaseRemainingReservedCredits(
                  canonical.id,
                  `Worker stopped reporting heartbeats after ${silentMinutes.toFixed(1)} minutes.`,
                );
              } else if (canonical.credits?.reservationId && canonical.companyId) {
                const unused = Math.max(0, (canonical.credits.reserved || 0) - (canonical.credits.consumed || 0));
                if (unused > 0) {
                  await creditLedger.refundCredits({
                    companyId: canonical.companyId,
                    referenceId: canonical.credits.reservationId,
                    amount: unused,
                    description: `Watchdog refunded unused credits after worker heartbeat timeout on task #${canonical.id}`,
                    metadata: { taskId: canonical.id, reason: "HEARTBEAT_TIMEOUT" },
                  });
                }
              }
            } catch (refundErr: any) {
              console.warn(`[AgentTaskWatchdog] Failed to release reserved credits for stale task #${canonical.id}:`, refundErr?.message);
            }

            await TaskRepository.transitionStatus({
              taskId: canonical.id,
              newStatus: "FAILED",
              actorType: "SCHEDULER",
              reason: `Worker stopped reporting heartbeats after ${silentMinutes.toFixed(1)} minutes.`,
              failureReason: "Worker process heartbeat lost or crashed.",
            });

            // Signal halt token
            TaskControlService.signalHalt(canonical.id, "FAILED", "Worker heartbeat lost");
            reconciledCount++;
            continue;
          }
        }

        // C. Reconcile Database Tasks whose Queue Jobs Disappeared
        if (bullmqQueue && (canonical.status === "QUEUED" || canonical.status === "ASSIGNED")) {
          const jobId = canonical.queueJobId || `mascot_${canonical.id}`;
          try {
            const job = await bullmqQueue.getJob(jobId);
            if (!job) {
              // BullMQ job no longer exists, but DB is still QUEUED
              const queueWaitMinutes = (Date.now() - new Date(canonical.timestamps.createdAt).getTime()) / (60 * 1000);

              // If it's been queued > 15 minutes and job is gone from Redis, reconcile it
              if (queueWaitMinutes > 15) {
                console.warn(`🔄 [AgentTaskWatchdog] Orphaned DB task #${canonical.id}: Queue job ${jobId} not in Redis. Re-enqueuing or failing.`);
                
                // If within retry limit, re-enqueue
                if ((canonical.error?.retryCount || 0) < canonical.policy.maxRetries) {
                  await TaskControlService.retryTask({
                    taskId: canonical.id,
                    actorType: "SCHEDULER",
                    isSuperAdmin: true,
                  });
                  orphanedJobsResolved++;
                } else {
                  await TaskControlService.expireTask({
                    taskId: canonical.id,
                    reason: "Queue job disappeared and retry limit exhausted.",
                    actorType: "SCHEDULER",
                  });
                  expiredCount++;
                }
                reconciledCount++;
              }
            }
          } catch {
            // Queue inspection non-fatal
          }
        }
      }

      // 2. Alert administrators if abnormal failure rate detected
      if (expiredCount >= 10 || heartbeatFailuresCount >= 5) {
        NotificationService.publishEvent({
          title: "AI Task Watchdog Alert",
          message: `Watchdog reconciled ${expiredCount} expired tasks and ${heartbeatFailuresCount} unresponsive workers.`,
          eventType: "SYSTEM_ALERT" as any,
          severity: "WARNING",
          resourceType: "alert",
          recipientPolicy: { type: "STORE_STAFF" },
          channels: ["IN_APP"],
          idempotencyKey: `watchdog_alert_${Date.now()}`,
        }).catch(() => {});
      }

      console.log(`✅ [AgentTaskWatchdog] Sweep finished in ${Date.now() - startTime}ms. Scanned: ${scannedCount}, Expired: ${expiredCount}, Reconciled: ${reconciledCount}`);
    } catch (err: any) {
      console.error("[AgentTaskWatchdog] Sweep failed with error:", err);
    } finally {
      this.isRunning = false;
      this.lastTelemetry = {
        timestamp: new Date().toISOString(),
        scannedCount,
        expiredCount,
        reconciledCount,
        heartbeatFailuresCount,
        approvalExpiredCount,
        orphanedJobsResolved,
        durationMs: Date.now() - startTime,
      };
    }

    return this.lastTelemetry;
  }

  /**
   * Alias helpers for targeted stale task sweeping and reconciliation.
   */
  public static async sweepStaleRunningTasks(): Promise<WatchdogTelemetry> {
    return this.sweep();
  }

  public static async reconcileStuckTasks(): Promise<WatchdogTelemetry> {
    return this.sweep();
  }

  /**
   * Starts the recurring background watchdog timer (runs every 5 minutes).
   */
  public static startWatchdogTimer(intervalMs = 5 * 60 * 1000): void {
    if (this.timer) return;
    console.log(`🚀 [AgentTaskWatchdog] Starting recurring task watchdog monitor (interval: ${intervalMs / 1000}s)...`);
    this.timer = setInterval(() => {
      this.sweep().catch((err) => console.error("[AgentTaskWatchdog:TimerError]", err));
    }, intervalMs);

    // Initial delayed kick (30 seconds after startup)
    setTimeout(() => {
      this.sweep().catch(() => {});
    }, 30000);
  }

  /**
   * Stops the recurring watchdog timer.
   */
  public static stopWatchdogTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      console.log("[AgentTaskWatchdog] Watchdog timer stopped.");
    }
  }
}

