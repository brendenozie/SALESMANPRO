/**
 * lib/ai/workforce/queue.ts
 *
 * BullMQ Queue definitions for Asynchronous AI Workforce Tasks.
 */

import { Queue } from "bullmq";
import { bullmqRedisConnection } from "@/lib/redis";
import prisma from "@/server/db/prismadb";
import { AgentRunInput, WorkforceExecutionContext, AgentTaskStatus } from "./types";

export const WORKFORCE_QUEUE_NAME = "salesmanpro-ai-workforce";

export interface WorkforceJobData {
  taskId: string;
  existingTaskId?: string;
  input: AgentRunInput;
  context: WorkforceExecutionContext;
}

export const workforceQueue = new Queue<WorkforceJobData>(WORKFORCE_QUEUE_NAME, {
  connection: bullmqRedisConnection,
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

export async function enqueueWorkforceTask(
  input: AgentRunInput,
  context: WorkforceExecutionContext,
) {
  const fallbackJobId = `wf_${input.agentKey}_${Date.now()}`;
  let taskId = context.taskId;

  // Ensure an authoritative AIAgentTask database record is created in MongoDB immediately upon queuing
  if (!taskId) {
    try {
      const { WorkforceOrchestrator } = await import("./orchestrator");
      const orchestrator = new WorkforceOrchestrator();
      const agentRecord = await orchestrator.resolveAgentRecord(input.agentKey, context);

      const created = await prisma.aIAgentTask.create({
        data: {
          agentId: agentRecord.id,
          companyId: context.companyId || undefined,
          userId: context.userId || undefined,
          taskType: `RUN_${input.agentKey}`,
          title: input.prompt.slice(0, 100),
          priority: input.priority || 2,
          status: AgentTaskStatus.QUEUED,
          input: {
            prompt: input.prompt,
            contextOverrides: input.contextOverrides,
            queueJobId: fallbackJobId,
            queueName: WORKFORCE_QUEUE_NAME,
            timestamps: {
              submittedAt: new Date().toISOString(),
              queuedAt: new Date().toISOString(),
            },
          } as any,
        },
      });
      taskId = created.id;
      context.taskId = taskId;
    } catch (dbErr: any) {
      console.warn("[WorkforceQueue] Pre-enqueue DB record creation warning:", dbErr?.message);
    }
  }

  try {
    const job = await workforceQueue.add(
      `task_${input.agentKey}_${taskId || Date.now()}`,
      { taskId: taskId || fallbackJobId, existingTaskId: taskId, input, context },
      {
        jobId: `wf_${taskId || Date.now()}`,
        priority: input.priority || 2,
      },
    );

    // Update queueJobId in DB
    if (taskId && job.id) {
      prisma.aIAgentTask.update({
        where: { id: taskId },
        data: {
          input: {
            prompt: input.prompt,
            queueJobId: job.id,
            queueName: WORKFORCE_QUEUE_NAME,
          } as any,
        },
      }).catch(() => {});
    }

    return { taskId, jobId: job.id || fallbackJobId, queued: true };
  } catch (err: any) {
    console.warn(`[WorkforceQueue] Redis enqueue failed (${err?.message}). Running via asynchronous runner fallback.`);
    setImmediate(async () => {
      try {
        const { WorkforceOrchestrator } = await import("./orchestrator");
        const orchestrator = new WorkforceOrchestrator();
        await orchestrator.execute(input, context, taskId);
      } catch (execErr: any) {
        console.error(`[WorkforceQueueFallback] Execution error for agent ${input.agentKey}:`, execErr);
      }
    });

    return { taskId, jobId: fallbackJobId, queued: true, fallback: true };
  }
}
