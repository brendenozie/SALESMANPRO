/**
 * lib/ai/mascot/mascotQueue.ts
 *
 * BullMQ Queue definitions and background job submission for the SalesmanPro Mascot.
 * Handles job queuing, exponential retry policies, Redis connection lifecycle,
 * and reliable asynchronous execution across server restarts.
 *
 * RESILIENCE ARCHITECTURE:
 * Includes automated fallback to local in-memory worker queue when:
 * 1. Upstash Redis daily quota is exceeded.
 * 2. Regional connection latency spikes (> 1500ms).
 * 3. Redis is unreachable or offline during dev/testing.
 */

import { Queue } from "bullmq";
import { bullmqRedisConnection, isRedisAvailable, isRedisQuotaExceeded, markRedisQuotaExceeded } from "@/lib/redis";
import prisma from "@/server/db/prismadb";
import { MascotTaskRecord } from "./taskTypes";
import { MascotTaskOrchestrator } from "./taskOrchestrator";

export const MASCOT_TASK_QUEUE_NAME = "salesmanpro-mascot-tasks";

export interface MascotJobData {
  taskId: string;
  companyId: string;
}

export interface MascotQueueHealth {
  mode: "REDIS" | "IN_MEMORY";
  redisAvailable: boolean;
  quotaExceeded: boolean;
  inMemoryQueueLength: number;
  activeWorkers: number;
}

// In-Memory Queue State
interface MemoryJob {
  id: string;
  name: string;
  data: MascotJobData;
  priority: number;
  attempts: number;
  maxAttempts: number;
  task: MascotTaskRecord;
  enqueuedAt: number;
}

const memoryQueue: MemoryJob[] = [];
let isMemoryWorkerRunning = false;
let activeMemoryTasks = 0;
const MAX_CONCURRENT_MEMORY_TASKS = 3;

/**
 * Processes in-memory tasks sequentially or with bounded concurrency.
 */
async function processMemoryQueue(): Promise<void> {
  if (isMemoryWorkerRunning) return;
  isMemoryWorkerRunning = true;

  try {
    while (memoryQueue.length > 0 && activeMemoryTasks < MAX_CONCURRENT_MEMORY_TASKS) {
      // Sort by priority (higher priority first)
      memoryQueue.sort((a, b) => (b.priority || 0) - (a.priority || 0));
      const job = memoryQueue.shift();
      if (!job) break;

      activeMemoryTasks++;

      (async () => {
        try {
          await MascotTaskOrchestrator.executeTask(job.task);
        } catch (err: any) {
          console.error(`[MascotMemoryQueue] Task execution error for ${job.task.id}:`, err);
          if (job.attempts < job.maxAttempts) {
            job.attempts++;
            const backoffMs = Math.min(1000 * Math.pow(2, job.attempts), 15000);
            setTimeout(() => {
              memoryQueue.push(job);
              processMemoryQueue().catch(() => {});
            }, backoffMs);
          }
        } finally {
          activeMemoryTasks--;
          // Continue processing remaining jobs
          processMemoryQueue().catch(() => {});
        }
      })().catch(() => {});
    }
  } finally {
    isMemoryWorkerRunning = false;
  }
}

let _mascotQueue: Queue<MascotJobData> | null = null;

export function getMascotQueue(): Queue<MascotJobData> {
  if (!_mascotQueue) {
    _mascotQueue = new Queue<MascotJobData>(MASCOT_TASK_QUEUE_NAME, {
      connection: bullmqRedisConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000,
        },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
  }
  return _mascotQueue;
}

/**
 * Returns diagnostic telemetry on queue connection mode and load.
 */
export function getMascotQueueHealth(): MascotQueueHealth {
  const redisHealthy = isRedisAvailable();
  return {
    mode: redisHealthy ? "REDIS" : "IN_MEMORY",
    redisAvailable: redisHealthy,
    quotaExceeded: isRedisQuotaExceeded(),
    inMemoryQueueLength: memoryQueue.length,
    activeWorkers: activeMemoryTasks,
  };
}

/**
 * Enqueues a validated Mascot task into BullMQ or in-memory fallback queue.
 */
export async function enqueueMascotJob(task: MascotTaskRecord): Promise<{ queued: boolean; jobId: string; mode: "REDIS" | "IN_MEMORY" }> {
  const jobId = `mascot_${task.id}`;

  // Persist queue identity and timestamps to MongoDB task record without wiping input envelope
  prisma.aIAgentTask
    .findUnique({ where: { id: task.id }, select: { input: true } })
    .then((existingRow) => {
      const existingRawInput = (existingRow?.input as Record<string, any>) || {};
      return prisma.aIAgentTask.update({
        where: { id: task.id },
        data: {
          input: {
            ...existingRawInput,
            queueJobId: jobId,
            queueName: MASCOT_TASK_QUEUE_NAME,
            timestamps: {
              ...(existingRawInput.timestamps || {}),
              queuedAt: new Date().toISOString(),
            },
          },
        },
      });
    })
    .catch(() => {});

  // If Redis is marked quota exceeded or unavailable, immediately route to in-memory queue
  if (!isRedisAvailable()) {
    memoryQueue.push({
      id: jobId,
      name: `task_${task.taskType}_${task.id}`,
      data: { taskId: task.id, companyId: task.companyId },
      priority: task.priority || 0,
      attempts: 0,
      maxAttempts: 3,
      task,
      enqueuedAt: Date.now(),
    });

    console.log(`[MascotQueue:InMemory] Enqueued task #${task.id} (Queue depth: ${memoryQueue.length})`);
    setImmediate(() => {
      processMemoryQueue().catch((err) => console.error("[MascotMemoryQueueError]", err));
    });

    return { queued: true, jobId, mode: "IN_MEMORY" };
  }

  // Attempt BullMQ Redis submission with short timeout guard
  try {
    const queue = getMascotQueue();
    const addPromise = queue.add(
      `task_${task.taskType}_${task.id}`,
      { taskId: task.id, companyId: task.companyId },
      {
        jobId,
        priority: task.priority,
      }
    );

    // Timeout guard: 2000ms max to prevent connection lag hangs
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Redis enqueue timed out (>2000ms)")), 2000)
    );

    const job = await Promise.race([addPromise, timeoutPromise]);

    console.log(`[MascotQueue:Redis] Enqueued job ${job.id} for task #${task.id}`);
    return { queued: true, jobId: job.id || jobId, mode: "REDIS" };
  } catch (err: any) {
    console.warn(`[MascotQueue:Failover] Redis queue failed (${err?.message}). Engaging local in-memory fallback queue.`);
    
    // If connection timeout or quota error, trip circuit breaker for 3 minutes
    if (err?.message?.includes("timed out") || err?.message?.includes("max requests")) {
      markRedisQuotaExceeded(3 * 60 * 1000);
    }

    memoryQueue.push({
      id: jobId,
      name: `task_${task.taskType}_${task.id}`,
      data: { taskId: task.id, companyId: task.companyId },
      priority: task.priority || 0,
      attempts: 0,
      maxAttempts: 3,
      task,
      enqueuedAt: Date.now(),
    });

    setImmediate(() => {
      processMemoryQueue().catch((err) => console.error("[MascotMemoryQueueError]", err));
    });

    return { queued: true, jobId, mode: "IN_MEMORY" };
  }
}
