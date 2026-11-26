/**
 * lib/outreach/queue/outreachQueue.ts
 *
 * Asynchronous BullMQ Queue & Worker for Multi-Channel Campaign & Message Execution.
 * Provides resilient background processing, rate limiting, automatic retries,
 * and graceful fallback to inline execution if Redis is unavailable.
 */

import { Queue, Worker, Job } from "bullmq";
import { redisConnection, bullmqRedisConnection, isRedisAvailable } from "@/lib/redis";
import prisma from "@/server/db/prismadb";
import { CommunicationService } from "../communicationService";
import { AudienceResolver } from "../audienceResolver";
import { OutreachChannel } from "../types";

export const OUTREACH_CAMPAIGN_QUEUE = "outreach-campaigns";
export const OUTREACH_MESSAGE_QUEUE = "outreach-messages";

export interface CampaignJobData {
  campaignId: string;
  companyId: string;
}

export interface DirectMessageJobData {
  companyId: string;
  leadId?: string;
  recipient: string;
  recipientName?: string;
  channel: OutreachChannel;
  contentSubject?: string;
  contentBody: string;
  campaignId?: string;
  metadata?: Record<string, any>;
}

export const campaignQueue = new Queue<CampaignJobData>(OUTREACH_CAMPAIGN_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 5000,
    },
    removeOnComplete: 500,
    removeOnFail: 2000,
  },
});

export const directMessageQueue = new Queue<DirectMessageJobData>(OUTREACH_MESSAGE_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 3000,
    },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});

/**
 * Safely enqueues a campaign execution job.
 * Returns true if enqueued to Redis, false if Redis is unavailable.
 */
export async function enqueueCampaignJob(data: CampaignJobData): Promise<boolean> {
  if (!isRedisAvailable()) {
    return false;
  }
  try {
    await campaignQueue.add("execute-campaign", data, {
      jobId: `campaign_${data.campaignId}_${Date.now()}`,
    });
    return true;
  } catch (err: any) {
    console.warn("[OutreachQueue] Failed to enqueue campaign job, falling back:", err.message);
    return false;
  }
}

/**
 * Safely enqueues an individual direct message.
 */
export async function enqueueDirectMessageJob(data: DirectMessageJobData): Promise<boolean> {
  if (!isRedisAvailable()) {
    return false;
  }
  try {
    await directMessageQueue.add("send-direct-message", data, {
      jobId: `msg_${data.companyId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    });
    return true;
  } catch (err: any) {
    console.warn("[OutreachQueue] Failed to enqueue direct message:", err.message);
    return false;
  }
}

/**
 * Creates and starts the BullMQ worker for outreach background jobs.
 */
export function createOutreachWorker() {
  const worker = new Worker<CampaignJobData>(
    OUTREACH_CAMPAIGN_QUEUE,
    async (job: Job<CampaignJobData>) => {
      const { campaignId, companyId } = job.data;
      console.log(`[OutreachWorker] Processing campaign ${campaignId} for company ${companyId}`);

      const campaign = await prisma.outreachCampaign.findFirst({
        where: { id: campaignId, companyId },
      });

      if (!campaign) {
        console.warn(`[OutreachWorker] Campaign ${campaignId} not found, skipping.`);
        return { success: false, reason: "not_found" };
      }

      if (campaign.status === "CANCELLED" || campaign.status === "COMPLETED") {
        return { success: true, status: campaign.status };
      }

      // Mark status as PROCESSING
      await prisma.outreachCampaign.update({
        where: { id: campaignId },
        data: {
          status: "PROCESSING",
          startedAt: campaign.startedAt || new Date(),
        },
      });

      const audience = await AudienceResolver.resolveAudience(
        companyId,
        (campaign.audienceFilter as any) || {}
      );

      // Check existing logs to prevent duplicate sending
      const existingLogs = await prisma.outreachMessageLog.findMany({
        where: { campaignId },
        select: { recipient: true },
      });
      const alreadyContacted = new Set(existingLogs.map((l) => l.recipient));

      let sent = campaign.sentCount;
      let failed = campaign.failedCount;

      for (const member of audience.members) {
        // Check for pause or cancellation mid-flight
        const fresh = await prisma.outreachCampaign.findUnique({
          where: { id: campaignId },
          select: { status: true },
        });

        if (fresh?.status === "PAUSED" || fresh?.status === "CANCELLED") {
          console.log(`[OutreachWorker] Campaign ${campaignId} halted due to status: ${fresh?.status}`);
          break;
        }

        const targetRecipient = campaign.channel === "EMAIL" ? member.email : member.phone;
        if (!targetRecipient || alreadyContacted.has(targetRecipient)) {
          continue;
        }

        // Variable substitution
        const personalizedBody = campaign.contentBody
          .replace(/{name}/gi, member.name || "Customer")
          .replace(/{firstName}/gi, (member.name || "Customer").split(" ")[0])
          .replace(/{channel}/gi, campaign.channel);

        const personalizedSubject = campaign.contentSubject
          ? campaign.contentSubject.replace(/{name}/gi, member.name || "Customer")
          : undefined;

        try {
          const result = await CommunicationService.sendDirectMessage({
            companyId,
            leadId: member.id.startsWith("lead_") ? member.id.replace("lead_", "") : undefined,
            recipient: targetRecipient,
            recipientName: member.name,
            channel: campaign.channel as OutreachChannel,
            contentSubject: personalizedSubject,
            contentBody: personalizedBody,
            campaignId: campaign.id,
            metadata: {
              source: member.sourceType,
              campaignName: campaign.name,
              objective: campaign.objective,
            },
          });

          if (result.success) {
            sent++;
          } else {
            failed++;
          }
        } catch {
          failed++;
        }

        alreadyContacted.add(targetRecipient);

        // Update campaign progress in real time
        await prisma.outreachCampaign.update({
          where: { id: campaignId },
          data: { sentCount: sent, failedCount: failed },
        });

        // Provider rate limit delay (300ms)
        await new Promise((r) => setTimeout(r, 300));
      }

      // Check final state
      const finalState = await prisma.outreachCampaign.findUnique({
        where: { id: campaignId },
        select: { status: true },
      });

      if (finalState?.status === "PROCESSING") {
        await prisma.outreachCampaign.update({
          where: { id: campaignId },
          data: {
            status: "COMPLETED",
            completedAt: new Date(),
          },
        });
      }

      return { success: true, sent, failed };
    },
    {
      connection: bullmqRedisConnection,
      concurrency: 2,
      stalledInterval: 120000,
      drainDelay: 5,
    }
  );

  worker.on("failed", (job, err) => {
    console.error(`[OutreachWorker] Job ${job?.id} failed with error:`, err.message);
  });

  return worker;
}
