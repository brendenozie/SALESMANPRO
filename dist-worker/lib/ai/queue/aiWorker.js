"use strict";
/**
 * lib/ai/queue/aiWorker.ts
 *
 * BullMQ Worker implementation for processing AI image & video generation jobs.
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
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAIJobWorker = void 0;
const bullmq_1 = require("bullmq");
const redis_1 = require("@/lib/redis");
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const aiQueue_1 = require("./aiQueue");
const imageProvider_1 = require("../providers/imageProvider");
const modelRegistry_1 = require("../modelRegistry");
const creditLedger_1 = require("../creditLedger");
function createAIJobWorker() {
    const worker = new bullmq_1.Worker(aiQueue_1.AI_JOB_QUEUE_NAME, async (job) => {
        const { jobId, companyId, userId, capability, action, prompt, options, inputAssets } = job.data;
        console.log(`[AI_WORKER_JOB_START] Job ${jobId} (${capability}/${action}) for company ${companyId}`);
        const dbJob = await prismadb_1.default.aIGenerationJob.findUnique({
            where: { id: jobId },
        });
        if (!dbJob) {
            throw new Error(`AIGenerationJob ${jobId} not found`);
        }
        await prismadb_1.default.aIGenerationJob.update({
            where: { id: jobId },
            data: {
                status: "PROCESSING",
                progress: 15,
                startedAt: new Date(),
            },
        });
        try {
            if (capability === "VIDEO") {
                await job.updateProgress(25);
                // 1. Generate full professional video production plan & storyboard
                const { videoProductionService } = await Promise.resolve().then(() => __importStar(require("@/lib/ai/production/videoProductionService")));
                const videoPlan = await videoProductionService.planVideoProduction({
                    userPrompt: prompt,
                    productId: inputAssets?.productId,
                    aspectRatio: options?.aspectRatio || "9:16",
                    targetDuration: options?.durationSeconds || 15,
                }, {
                    companyId,
                    userId,
                    source: "WORKER",
                });
                await job.updateProgress(65);
                // 2. Accurately record production deliverables in AIGenerationJob
                await prismadb_1.default.aIGenerationJob.update({
                    where: { id: jobId },
                    data: {
                        status: "COMPLETED",
                        progress: 100,
                        completedAt: new Date(),
                        outputAssets: {
                            type: "VIDEO_PRODUCTION_PACKAGE",
                            productionStatus: videoPlan.productionStatus,
                            plan: videoPlan,
                            scenes: videoPlan.scenes,
                            voiceoverScript: videoPlan.voiceoverScript,
                            captionCues: videoPlan.captionCues,
                            audioDirection: videoPlan.audioDirection,
                        },
                    },
                });
                // 3. Finalize ledger charge authoritatively
                await creditLedger_1.creditLedger.finalizeCharge({
                    companyId,
                    userId,
                    reservedAmount: dbJob.creditsReserved,
                    actualAmount: dbJob.creditsReserved,
                    description: `Completed AI Video Production Planning (${dbJob.model})`,
                    referenceId: jobId,
                    usageData: {
                        capability: "VIDEO",
                        provider: dbJob.provider,
                        model: dbJob.model,
                        inputUnits: videoPlan.totalDurationSeconds,
                        outputUnits: 1,
                        source: "WORKER",
                        feature: action,
                    },
                });
                await job.updateProgress(100);
                console.log(`[AI_WORKER_VIDEO_COMPLETED] Production plan ${videoPlan.productionId} completed for job ${jobId}`);
            }
            else if (capability === "IMAGE") {
                await job.updateProgress(40);
                const model = modelRegistry_1.modelRegistry.getModel(dbJob.model);
                const imageResult = await imageProvider_1.centralImageProvider.execute(model, {
                    prompt,
                    aspectRatio: options?.aspectRatio || "1:1",
                    style: options?.style || "vivid",
                    action: action,
                    productId: inputAssets?.productId,
                    marketplaceListingId: inputAssets?.marketplaceListingId,
                }, { companyId, userId });
                await job.updateProgress(80);
                const firstImg = imageResult.images[0];
                await prismadb_1.default.aIGenerationJob.update({
                    where: { id: jobId },
                    data: {
                        status: "COMPLETED",
                        progress: 100,
                        completedAt: new Date(),
                        mediaAssetId: firstImg?.mediaAssetId,
                        outputAssets: {
                            images: imageResult.images,
                        },
                    },
                });
                await creditLedger_1.creditLedger.finalizeCharge({
                    companyId,
                    userId,
                    reservedAmount: dbJob.creditsReserved,
                    actualAmount: imageResult.creditsConsumed,
                    description: `Completed AI Image Generation (${dbJob.model})`,
                    referenceId: jobId,
                    usageData: {
                        capability: "IMAGE",
                        provider: dbJob.provider,
                        model: dbJob.model,
                        inputUnits: imageResult.images.length,
                        outputUnits: imageResult.images.length,
                        source: "WORKER",
                        feature: action,
                    },
                });
                await job.updateProgress(100);
                console.log(`[AI_WORKER_IMAGE_COMPLETED] Image job ${jobId} completed`);
            }
        }
        catch (error) {
            console.error(`[AI_WORKER_JOB_ERROR] Job ${jobId} failed:`, error);
            await prismadb_1.default.aIGenerationJob.update({
                where: { id: jobId },
                data: {
                    status: "FAILED",
                    error: error.message || "Worker processing error",
                },
            });
            // Refund reserved credits
            await creditLedger_1.creditLedger.refundCredits({
                companyId,
                userId,
                amount: dbJob.creditsReserved,
                description: `Refund for failed AI generation job ${jobId}: ${error.message || "Error"}`,
                referenceId: jobId,
            });
            throw error;
        }
    }, {
        connection: redis_1.bullmqRedisConnection,
        concurrency: 3,
    });
    worker.on("error", (err) => {
        console.error("[AI_WORKER_REDIS_ERROR] BullMQ worker connection error:", err.message);
    });
    worker.on("failed", (job, err) => {
        console.error(`[AI_WORKER_FAILED] Job ${job?.id} error:`, err);
    });
    return worker;
}
exports.createAIJobWorker = createAIJobWorker;
