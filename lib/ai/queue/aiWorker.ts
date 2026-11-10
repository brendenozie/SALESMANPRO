/**
 * lib/ai/queue/aiWorker.ts
 *
 * BullMQ Worker implementation for processing AI image & video generation jobs.
 */

import { Worker, Job } from "bullmq";
import { bullmqRedisConnection } from "@/lib/redis";
import prisma from "@/server/db/prismadb";
import { AI_JOB_QUEUE_NAME, AIJobData } from "./aiQueue";
import { centralVideoProvider } from "../providers/videoProvider";
import { centralImageProvider } from "../providers/imageProvider";
import { modelRegistry } from "../modelRegistry";
import { creditLedger } from "../creditLedger";

export function createAIJobWorker() {
  const worker = new Worker<AIJobData>(
    AI_JOB_QUEUE_NAME,
    async (job: Job<AIJobData>) => {
      const { jobId, companyId, userId, capability, action, prompt, options, inputAssets } = job.data;

      console.log(`[AI_WORKER_JOB_START] Job ${jobId} (${capability}/${action}) for company ${companyId}`);

      const dbJob = await prisma.aIGenerationJob.findUnique({
        where: { id: jobId },
      });

      if (!dbJob) {
        throw new Error(`AIGenerationJob ${jobId} not found`);
      }

      await prisma.aIGenerationJob.update({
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

          // 1. Generate full professional video production plan & storyboard (and playable render if available)
          const { videoProductionService } = await import("@/lib/ai/production/videoProductionService");
          const videoInput = {
            userPrompt: prompt,
            productId: inputAssets?.productId as string,
            aspectRatio: (options?.aspectRatio as any) || "9:16",
            targetDuration: (options?.durationSeconds as number) || 15,
          };
          const videoContext = {
            companyId,
            userId,
            source: "WORKER" as const,
            skipCreditAccounting: true,
          };

          const videoPlan: any =
            typeof (videoProductionService as any).renderPlayableVideo === "function"
              ? await (videoProductionService as any).renderPlayableVideo(videoInput, videoContext)
              : await videoProductionService.planVideoProduction(videoInput, videoContext);

          await job.updateProgress(65);

          // 2. Accurately record production deliverables in AIGenerationJob (and MediaAsset/Video if playable URL rendered)
          if (videoPlan?.videoUrl) {
            await centralVideoProvider
              .completeVideoJob({
                jobId,
                videoUrl: videoPlan.videoUrl,
                thumbnailUrl: videoPlan.thumbnailUrl,
                duration: videoPlan.totalDurationSeconds || (options?.durationSeconds as number) || 15,
                title: (options?.title as string) || undefined,
              })
              .catch(async () => {
                await prisma.aIGenerationJob.update({
                  where: { id: jobId },
                  data: {
                    status: "COMPLETED",
                    progress: 100,
                    completedAt: new Date(),
                    outputAssets: {
                      type: "VIDEO_PRODUCTION_PACKAGE",
                      videoUrl: videoPlan.videoUrl,
                      thumbnailUrl: videoPlan.thumbnailUrl,
                      productionStatus: videoPlan.productionStatus,
                      plan: videoPlan,
                      scenes: videoPlan.scenes,
                      voiceoverScript: videoPlan.voiceoverScript,
                      captionCues: videoPlan.captionCues,
                      audioDirection: videoPlan.audioDirection,
                    } as any,
                  },
                });
              });
          } else {
            await prisma.aIGenerationJob.update({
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
                } as any,
              },
            });
          }

          // 3. Finalize ledger charge authoritatively
          await creditLedger.finalizeCharge({
            companyId,
            userId,
            reservedAmount: dbJob.creditsReserved,
            actualAmount: dbJob.creditsReserved,
            description: `Completed AI Video Production (${dbJob.model})`,
            referenceId: jobId,
            idempotencyKey: `fin_job_${jobId}`,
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
        } else if (capability === "IMAGE") {
          await job.updateProgress(40);
          const model = modelRegistry.getModel(dbJob.model);

          const imageResult = await centralImageProvider.execute(
            model,
            {
              prompt,
              aspectRatio: (options?.aspectRatio as any) || "1:1",
              style: (options?.style as any) || "vivid",
              action: action as any,
              productId: inputAssets?.productId as string,
              marketplaceListingId: inputAssets?.marketplaceListingId as string,
            },
            { companyId, userId },
          );

          await job.updateProgress(80);

          const firstImg = imageResult.images[0];

          await prisma.aIGenerationJob.update({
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

          await creditLedger.finalizeCharge({
            companyId,
            userId,
            reservedAmount: dbJob.creditsReserved,
            actualAmount: imageResult.creditsConsumed,
            description: `Completed AI Image Generation (${dbJob.model})`,
            referenceId: jobId,
            idempotencyKey: `fin_job_${jobId}`,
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
      } catch (error: any) {
        console.error(`[AI_WORKER_JOB_ERROR] Job ${jobId} failed:`, error);

        const maxAttempts = job.opts?.attempts ?? 1;
        const isFinalAttempt = (job.attemptsMade ?? 0) + 1 >= maxAttempts;

        if (isFinalAttempt) {
          await prisma.aIGenerationJob.update({
            where: { id: jobId },
            data: {
              status: "FAILED",
              error: error.message || "Worker processing error",
              creditsReserved: 0,
            },
          });

          if (dbJob.creditsReserved > 0) {
            await creditLedger.refundCredits({
              companyId,
              userId,
              amount: dbJob.creditsReserved,
              description: `Refund for failed AI generation job ${jobId}: ${error.message || "Error"}`,
              referenceId: jobId,
              idempotencyKey: `refund_job_${jobId}`,
            });
          }
        }

        throw error;
      }
    },
    {
      connection: bullmqRedisConnection,
      concurrency: 3,
    },
  );

  worker.on("error", (err) => {
    console.error("[AI_WORKER_REDIS_ERROR] BullMQ worker connection error:", err.message);
  });

  worker.on("failed", (job, err) => {
    console.error(`[AI_WORKER_FAILED] Job ${job?.id} error:`, err);
  });

  return worker;
}
