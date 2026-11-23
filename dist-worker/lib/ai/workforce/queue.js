"use strict";
/**
 * lib/ai/workforce/queue.ts
 *
 * BullMQ Queue definitions for Asynchronous AI Workforce Tasks.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.workforceQueue = exports.WORKFORCE_QUEUE_NAME = void 0;
exports.enqueueWorkforceTask = enqueueWorkforceTask;
const bullmq_1 = require("bullmq");
const redis_1 = require("@/lib/redis");
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const types_1 = require("./types");
exports.WORKFORCE_QUEUE_NAME = "salesmanpro-ai-workforce";
exports.workforceQueue = new bullmq_1.Queue(exports.WORKFORCE_QUEUE_NAME, {
    connection: redis_1.bullmqRedisConnection,
    defaultJobOptions: {
        attempts: 2,
        backoff: {
            type: "exponential",
            delay: 5000,
        },
        removeOnComplete: 500,
        removeOnFail: 2000,
    },
});
async function enqueueWorkforceTask(input, context) {
    const fallbackJobId = `wf_${input.agentKey}_${Date.now()}`;
    let taskId = context.taskId;
    // Ensure an authoritative AIAgentTask database record is created in MongoDB immediately upon queuing
    if (!taskId) {
        try {
            const { WorkforceOrchestrator } = await Promise.resolve().then(() => __importStar(require("./orchestrator")));
            const orchestrator = new WorkforceOrchestrator();
            const agentRecord = await orchestrator.resolveAgentRecord(input.agentKey, context);
            const created = await prismadb_1.default.aIAgentTask.create({
                data: {
                    agentId: agentRecord.id,
                    companyId: context.companyId || undefined,
                    userId: context.userId || undefined,
                    taskType: `RUN_${input.agentKey}`,
                    title: input.prompt.slice(0, 100),
                    priority: input.priority || 2,
                    status: types_1.AgentTaskStatus.QUEUED,
                    input: {
                        prompt: input.prompt,
                        contextOverrides: input.contextOverrides,
                        queueJobId: fallbackJobId,
                        queueName: exports.WORKFORCE_QUEUE_NAME,
                        timestamps: {
                            submittedAt: new Date().toISOString(),
                            queuedAt: new Date().toISOString(),
                        },
                    },
                },
            });
            taskId = created.id;
            context.taskId = taskId;
        }
        catch (dbErr) {
            console.warn("[WorkforceQueue] Pre-enqueue DB record creation warning:", dbErr?.message);
        }
    }
    try {
        const job = await exports.workforceQueue.add(`task_${input.agentKey}_${taskId || Date.now()}`, { taskId: taskId || fallbackJobId, existingTaskId: taskId, input, context }, {
            jobId: `wf_${taskId || Date.now()}`,
            priority: input.priority || 2,
        });
        // Update queueJobId in DB
        if (taskId && job.id) {
            prismadb_1.default.aIAgentTask.update({
                where: { id: taskId },
                data: {
                    input: {
                        prompt: input.prompt,
                        queueJobId: job.id,
                        queueName: exports.WORKFORCE_QUEUE_NAME,
                    },
                },
            }).catch(() => { });
        }
        return { taskId, jobId: job.id || fallbackJobId, queued: true };
    }
    catch (err) {
        console.warn(`[WorkforceQueue] Redis enqueue failed (${err?.message}). Running via asynchronous runner fallback.`);
        setImmediate(async () => {
            try {
                const { WorkforceOrchestrator } = await Promise.resolve().then(() => __importStar(require("./orchestrator")));
                const orchestrator = new WorkforceOrchestrator();
                await orchestrator.execute(input, context, taskId);
            }
            catch (execErr) {
                console.error(`[WorkforceQueueFallback] Execution error for agent ${input.agentKey}:`, execErr);
            }
        });
        return { taskId, jobId: fallbackJobId, queued: true, fallback: true };
    }
}
