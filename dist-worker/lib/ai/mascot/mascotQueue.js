"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MASCOT_TASK_QUEUE_NAME = void 0;
exports.getMascotQueue = getMascotQueue;
exports.getMascotQueueHealth = getMascotQueueHealth;
exports.enqueueMascotJob = enqueueMascotJob;
const bullmq_1 = require("bullmq");
const redis_1 = require("@/lib/redis");
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const taskOrchestrator_1 = require("./taskOrchestrator");
exports.MASCOT_TASK_QUEUE_NAME = "salesmanpro-mascot-tasks";
const memoryQueue = [];
let isMemoryWorkerRunning = false;
let activeMemoryTasks = 0;
const MAX_CONCURRENT_MEMORY_TASKS = 3;
/**
 * Processes in-memory tasks sequentially or with bounded concurrency.
 */
async function processMemoryQueue() {
    if (isMemoryWorkerRunning)
        return;
    isMemoryWorkerRunning = true;
    try {
        while (memoryQueue.length > 0 && activeMemoryTasks < MAX_CONCURRENT_MEMORY_TASKS) {
            // Sort by priority (higher priority first)
            memoryQueue.sort((a, b) => (b.priority || 0) - (a.priority || 0));
            const job = memoryQueue.shift();
            if (!job)
                break;
            activeMemoryTasks++;
            (async () => {
                try {
                    await taskOrchestrator_1.MascotTaskOrchestrator.executeTask(job.task);
                }
                catch (err) {
                    console.error(`[MascotMemoryQueue] Task execution error for ${job.task.id}:`, err);
                    if (job.attempts < job.maxAttempts) {
                        job.attempts++;
                        const backoffMs = Math.min(1000 * Math.pow(2, job.attempts), 15000);
                        setTimeout(() => {
                            memoryQueue.push(job);
                            processMemoryQueue().catch(() => { });
                        }, backoffMs);
                    }
                }
                finally {
                    activeMemoryTasks--;
                    // Continue processing remaining jobs
                    processMemoryQueue().catch(() => { });
                }
            })().catch(() => { });
        }
    }
    finally {
        isMemoryWorkerRunning = false;
    }
}
let _mascotQueue = null;
function getMascotQueue() {
    if (!_mascotQueue) {
        _mascotQueue = new bullmq_1.Queue(exports.MASCOT_TASK_QUEUE_NAME, {
            connection: redis_1.bullmqRedisConnection,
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
function getMascotQueueHealth() {
    const redisHealthy = (0, redis_1.isRedisAvailable)();
    return {
        mode: redisHealthy ? "REDIS" : "IN_MEMORY",
        redisAvailable: redisHealthy,
        quotaExceeded: (0, redis_1.isRedisQuotaExceeded)(),
        inMemoryQueueLength: memoryQueue.length,
        activeWorkers: activeMemoryTasks,
    };
}
/**
 * Enqueues a validated Mascot task into BullMQ or in-memory fallback queue.
 */
async function enqueueMascotJob(task) {
    const jobId = `mascot_${task.id}`;
    // Persist queue identity and timestamps to MongoDB task record without wiping input envelope
    prismadb_1.default.aIAgentTask
        .findUnique({ where: { id: task.id }, select: { input: true } })
        .then((existingRow) => {
        const existingRawInput = existingRow?.input || {};
        return prismadb_1.default.aIAgentTask.update({
            where: { id: task.id },
            data: {
                input: {
                    ...existingRawInput,
                    queueJobId: jobId,
                    queueName: exports.MASCOT_TASK_QUEUE_NAME,
                    timestamps: {
                        ...(existingRawInput.timestamps || {}),
                        queuedAt: new Date().toISOString(),
                    },
                },
            },
        });
    })
        .catch(() => { });
    // If Redis is marked quota exceeded or unavailable, immediately route to in-memory queue
    if (!(0, redis_1.isRedisAvailable)()) {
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
        const addPromise = queue.add(`task_${task.taskType}_${task.id}`, { taskId: task.id, companyId: task.companyId }, {
            jobId,
            priority: task.priority,
        });
        // Timeout guard: 2000ms max to prevent connection lag hangs
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Redis enqueue timed out (>2000ms)")), 2000));
        const job = await Promise.race([addPromise, timeoutPromise]);
        console.log(`[MascotQueue:Redis] Enqueued job ${job.id} for task #${task.id}`);
        return { queued: true, jobId: job.id || jobId, mode: "REDIS" };
    }
    catch (err) {
        console.warn(`[MascotQueue:Failover] Redis queue failed (${err?.message}). Engaging local in-memory fallback queue.`);
        // If connection timeout or quota error, trip circuit breaker for 3 minutes
        if (err?.message?.includes("timed out") || err?.message?.includes("max requests")) {
            (0, redis_1.markRedisQuotaExceeded)(3 * 60 * 1000);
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
