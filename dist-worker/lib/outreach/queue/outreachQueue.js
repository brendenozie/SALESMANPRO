"use strict";
/**
 * lib/outreach/queue/outreachQueue.ts
 *
 * Asynchronous BullMQ Queue & Worker for Multi-Channel Campaign & Message Execution.
 * Provides resilient background processing, rate limiting, automatic retries,
 * and graceful fallback to inline execution if Redis is unavailable.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOutreachWorker = exports.enqueueDirectMessageJob = exports.enqueueCampaignJob = exports.directMessageQueue = exports.campaignQueue = exports.OUTREACH_MESSAGE_QUEUE = exports.OUTREACH_CAMPAIGN_QUEUE = void 0;
const bullmq_1 = require("bullmq");
const redis_1 = require("@/lib/redis");
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const communicationService_1 = require("../communicationService");
const audienceResolver_1 = require("../audienceResolver");
exports.OUTREACH_CAMPAIGN_QUEUE = "outreach-campaigns";
exports.OUTREACH_MESSAGE_QUEUE = "outreach-messages";
exports.campaignQueue = new bullmq_1.Queue(exports.OUTREACH_CAMPAIGN_QUEUE, {
    connection: redis_1.redisConnection,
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
exports.directMessageQueue = new bullmq_1.Queue(exports.OUTREACH_MESSAGE_QUEUE, {
    connection: redis_1.redisConnection,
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
async function enqueueCampaignJob(data) {
    if (!(0, redis_1.isRedisAvailable)()) {
        return false;
    }
    try {
        await exports.campaignQueue.add("execute-campaign", data, {
            jobId: `campaign_${data.campaignId}_${Date.now()}`,
        });
        return true;
    }
    catch (err) {
        console.warn("[OutreachQueue] Failed to enqueue campaign job, falling back:", err.message);
        return false;
    }
}
exports.enqueueCampaignJob = enqueueCampaignJob;
/**
 * Safely enqueues an individual direct message.
 */
async function enqueueDirectMessageJob(data) {
    if (!(0, redis_1.isRedisAvailable)()) {
        return false;
    }
    try {
        await exports.directMessageQueue.add("send-direct-message", data, {
            jobId: `msg_${data.companyId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        });
        return true;
    }
    catch (err) {
        console.warn("[OutreachQueue] Failed to enqueue direct message:", err.message);
        return false;
    }
}
exports.enqueueDirectMessageJob = enqueueDirectMessageJob;
/**
 * Creates and starts the BullMQ worker for outreach background jobs.
 */
function createOutreachWorker() {
    const worker = new bullmq_1.Worker(exports.OUTREACH_CAMPAIGN_QUEUE, async (job) => {
        const { campaignId, companyId } = job.data;
        console.log(`[OutreachWorker] Processing campaign ${campaignId} for company ${companyId}`);
        const campaign = await prismadb_1.default.outreachCampaign.findFirst({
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
        await prismadb_1.default.outreachCampaign.update({
            where: { id: campaignId },
            data: {
                status: "PROCESSING",
                startedAt: campaign.startedAt || new Date(),
            },
        });
        const audience = await audienceResolver_1.AudienceResolver.resolveAudience(companyId, campaign.audienceFilter || {});
        // Check existing logs to prevent duplicate sending
        const existingLogs = await prismadb_1.default.outreachMessageLog.findMany({
            where: { campaignId },
            select: { recipient: true },
        });
        const alreadyContacted = new Set(existingLogs.map((l) => l.recipient));
        let sent = campaign.sentCount;
        let failed = campaign.failedCount;
        for (const member of audience.members) {
            // Check for pause or cancellation mid-flight
            const fresh = await prismadb_1.default.outreachCampaign.findUnique({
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
                const result = await communicationService_1.CommunicationService.sendDirectMessage({
                    companyId,
                    leadId: member.id.startsWith("lead_") ? member.id.replace("lead_", "") : undefined,
                    recipient: targetRecipient,
                    recipientName: member.name,
                    channel: campaign.channel,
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
                }
                else {
                    failed++;
                }
            }
            catch {
                failed++;
            }
            alreadyContacted.add(targetRecipient);
            // Update campaign progress in real time
            await prismadb_1.default.outreachCampaign.update({
                where: { id: campaignId },
                data: { sentCount: sent, failedCount: failed },
            });
            // Provider rate limit delay (300ms)
            await new Promise((r) => setTimeout(r, 300));
        }
        // Check final state
        const finalState = await prismadb_1.default.outreachCampaign.findUnique({
            where: { id: campaignId },
            select: { status: true },
        });
        if (finalState?.status === "PROCESSING") {
            await prismadb_1.default.outreachCampaign.update({
                where: { id: campaignId },
                data: {
                    status: "COMPLETED",
                    completedAt: new Date(),
                },
            });
        }
        return { success: true, sent, failed };
    }, {
        connection: redis_1.redisConnection,
        concurrency: 2,
    });
    worker.on("failed", (job, err) => {
        console.error(`[OutreachWorker] Job ${job?.id} failed with error:`, err.message);
    });
    return worker;
}
exports.createOutreachWorker = createOutreachWorker;
