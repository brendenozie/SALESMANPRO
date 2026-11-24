/**
 * lib/ai/aiService.ts
 *
 * Central AI Platform Service Layer for SalesmanPro.
 * The single source of truth for AI generation, tenant credit accounting,
 * provider routing, idempotency, and audit logging across Web and WhatsApp.
 */

import { modelRegistry } from "./modelRegistry";
import { creditLedger } from "./creditLedger";
import { centralOpenAIProvider } from "./providers/openaiProvider";
import { centralGroqProvider } from "./providers/groqProvider";
import { centralGeminiProvider } from "./providers/geminiProvider";
import { centralImageProvider } from "./providers/imageProvider";
import { centralVideoProvider } from "./providers/videoProvider";
import prisma from "@/server/db/prismadb";
import { superAdminAIService } from "./superAdminService";
import { PromptGuard } from "./promptGuard";
import { ActionRegistry } from "./actionRegistry";
import { IntelligentRouter } from "./routing/intelligentRouter";
import { ProviderPricingCalculator } from "./routing/providerPricing";
import {
  AICapability,
  AIModelMetadata,
  AITextGenerationInput,
  AITextGenerationOutput,
  AIImageGenerationInput,
  AIImageGenerationOutput,
  AIVideoGenerationInput,
  AIVideoGenerationOutput,
  AIExecutionContext,
  AIPlatformError,
} from "./types";

export class CentralAIService {
  /**
   * Unified Text Generation across all models and providers.
   */
  public async generateText(
    input: AITextGenerationInput,
    context: AIExecutionContext,
    onToken?: (delta: string) => void,
  ): Promise<AITextGenerationOutput> {
    const isAgentFollowUpStep =
      context.actionId === "AGENT_TASK_EXECUTION" && context.stage === "FINAL_SYNTHESIS";
    const isFreeTier = Boolean(
      context.bypassCredits ||
      context.isFirstStore ||
      context.skipCreditAccounting ||
      isAgentFollowUpStep,
    );
    if (!isFreeTier && !context.companyId) {
      throw new AIPlatformError("TENANT_NOT_FOUND", "A valid tenant company ID is required", 400);
    }

    // 0. Enforce Super Admin Global Kill-switch
    const isGlobalKilled = await superAdminAIService.getGlobalKillSwitch().catch(() => false);
    if (isGlobalKilled) {
      throw new AIPlatformError(
        "AI_TEMPORARILY_UNAVAILABLE",
        "Platform AI generation is temporarily suspended by system administration.",
        503,
      );
    }

    // 1. Authoritative Super Admin Intelligent Model Routing Resolution
    // Tenant clients CANNOT override modelId. Super Admin routing configuration is the sole authority.
    const routingDecision = await IntelligentRouter.resolveOptimalModel({
      actionId: context.actionId,
      feature: context.feature,
      capability: context.capability,
      agentKey: context.agentKey,
      stage: context.stage,
      prompt: input.prompt,
      requiresJsonSchema: input.jsonSchema,
      overrideMode: context.routingModeOverride,
    });

    const model = await modelRegistry.resolveModel(routingDecision.selectedModelId);

    // 2. Prompt Injection Defense & Data Isolation
    const { sanitized: sanitizedPrompt } = PromptGuard.sanitizeInput(input.prompt);
    const guardedSystemPrompt = PromptGuard.buildGuardedSystemPrompt(
      input.systemPrompt || "You are an intelligent, helpful enterprise commerce assistant for SalesmanPro.",
      {
        companyName: context.companyId,
        role: context.schoolRole,
        safetyProfile: context.safetyProfile,
      },
    );

    const safeInput: AITextGenerationInput = {
      ...input,
      prompt: sanitizedPrompt,
      systemPrompt: guardedSystemPrompt,
      context: {
        ...(input.context || {}),
        actionId: context.actionId,
        feature: context.feature,
      },
    };

    // 3. Authoritatively resolve tenant credit cost & reserve
    let estimatedCost = 0;
    let reservationId: string | undefined;
    if (!isFreeTier) {
      estimatedCost = await this.resolveTenantCreditCost(context.actionId, model, {
        promptTokens: Math.ceil(safeInput.prompt.length / 4) + (safeInput.systemPrompt ? Math.ceil(safeInput.systemPrompt.length / 4) : 0),
        completionTokens: safeInput.maxTokens ?? 1000,
      });

      const reservation = await creditLedger.reserveCredits({
        companyId: context.companyId,
        userId: context.userId,
        amount: estimatedCost,
        description: `AI Text Generation (${model.displayName})`,
        idempotencyKey: context.idempotencyKey ? `res_${context.idempotencyKey}` : undefined,
        metadata: {
          actionId: context.actionId,
          modelId: model.id,
          provider: model.provider,
          feature: context.feature,
          source: context.source,
          routingMode: routingDecision.routingMode,
          routingReason: routingDecision.reason,
        },
      });
      reservationId = reservation?.reservationId;
    }

    // 4. Resilient Provider Execution with Controlled Fallback
    let output: AITextGenerationOutput | null = null;
    let fallbackOccurred = false;

    const tryExecute = async (targetModel: AIModelMetadata): Promise<AITextGenerationOutput | null> => {
      try {
        let res: AITextGenerationOutput | null = null;
        if (targetModel.provider === "GROQ") {
          const ready = (await centralGroqProvider.isReady?.()) || centralGroqProvider.isConfigured();
          if (ready) {
            res =
              onToken && centralGroqProvider.generateTextStream
                ? await centralGroqProvider.generateTextStream(targetModel, safeInput, onToken)
                : await centralGroqProvider.generateText(targetModel, safeInput);
          }
        } else if (targetModel.provider === "GEMINI") {
          const ready = (await centralGeminiProvider.isReady?.()) || centralGeminiProvider.isConfigured();
          if (ready) {
            res =
              onToken && centralGeminiProvider.generateTextStream
                ? await centralGeminiProvider.generateTextStream(targetModel, safeInput, onToken)
                : await centralGeminiProvider.generateText(targetModel, safeInput);
          }
        } else if (targetModel.provider === "OPENAI") {
          const ready = (await centralOpenAIProvider.isReady?.()) || centralOpenAIProvider.isConfigured();
          if (ready) {
            res =
              onToken && centralOpenAIProvider.generateTextStream
                ? await centralOpenAIProvider.generateTextStream(targetModel, safeInput, onToken)
                : await centralOpenAIProvider.generateText(targetModel, safeInput);
          }
        }

        if (res) {
          IntelligentRouter.recordProviderSuccess(targetModel.provider);
          return res;
        }
      } catch (err: any) {
        IntelligentRouter.recordProviderFailure(targetModel.provider);
        console.warn(`[AI_PROVIDER_WARN] Provider ${targetModel.provider} (${targetModel.id}) execution error:`, err?.message || err);
      }
      return null;
    };

    try {
      const triedProviders = new Set<string>();
      // Step A: Attempt winning model resolved by router
      triedProviders.add(model.provider);
      output = await tryExecute(model);

      // Step B: Iterate through ordered real-LLM fallback chain (skipping providers that already failed in this request)
      if (!output && routingDecision.fallbackChain.length > 0) {
        fallbackOccurred = true;
        for (const fallbackModelId of routingDecision.fallbackChain) {
          if (fallbackModelId === model.id || fallbackModelId === "salesmanpro-deterministic-v1") continue;
          const fallbackModel = await modelRegistry.resolveModel(fallbackModelId);
          // Do not call the exact same provider 4 times in a row when it just failed (e.g. Gemini 429 quota or Groq 401)
          if (triedProviders.has(fallbackModel.provider)) continue;
          triedProviders.add(fallbackModel.provider);
          output = await tryExecute(fallbackModel);
          if (output) break;
        }
      }

      // Step C: If all configured real LLM providers failed or are unconfigured, throw an explicit error
      // so the catch block automatically refunds 100% of reserved tenant credits.
      if (!output) {
        throw new AIPlatformError(
          "AI_PROVIDER_UNAVAILABLE",
          "All configured AI language models (Gemini, Groq, OpenAI) are currently unreachable or unconfigured. Your AI credits were not charged.",
          503,
        );
      }

      // 5. Sanitize output against XSS/scripts
      output.text = PromptGuard.sanitizeOutput(output.text);

      // 6. Calculate real provider fiat cost in USD (separated from tenant credits)
      const providerCostUsd = ProviderPricingCalculator.calculateCostUsd(
        output.model,
        output.promptTokens,
        output.completionTokens,
      );

      // 7. Finalize actual tenant credit charge and persist detailed usage record
      const resolvedOutputModel = output.model === model.id ? model : await modelRegistry.resolveModel(output.model);
      let actualCost = 0;

      const usageMetadata = {
        routingMode: routingDecision.routingMode,
        routingReason: routingDecision.reason,
        stage: context.stage,
        agentKey: context.agentKey,
        fallbackOccurred,
        initialSelectedModel: routingDecision.selectedModelId,
      };

      if (!isFreeTier) {
        actualCost = await this.resolveTenantCreditCost(context.actionId, resolvedOutputModel, {
          promptTokens: output.promptTokens,
          completionTokens: output.completionTokens,
        });

        // If deterministic fallback or failed execution occurred, charge 0 credits and release reservation
        if (
          output.isSuccessful === false ||
          output.isFallback === true ||
          output.model === "salesmanpro-deterministic-v1" ||
          output.provider === "CUSTOM"
        ) {
          actualCost = 0;
        }

        await creditLedger.finalizeCharge({
          companyId: context.companyId,
          userId: context.userId,
          reservedAmount: estimatedCost,
          actualAmount: actualCost,
          description: `AI Text Generation (${resolvedOutputModel.displayName || model.displayName})`,
          idempotencyKey: context.idempotencyKey,
          reservationId,
          usageData: {
            capability: context.capability ?? "TEXT",
            provider: output.provider,
            model: output.model,
            promptTokens: output.promptTokens,
            completionTokens: output.completionTokens,
            totalTokens: output.totalTokens,
            source: context.source ?? "WEB",
            feature: context.feature ?? context.actionId ?? "general_text",
            executionTimeMs: output.executionTimeMs,
            estimatedCost: providerCostUsd, // Fiat provider cost in USD
            metadata: usageMetadata,
          },
        });
      } else if (context.companyId && typeof (prisma as any).aIUsage?.create === "function") {
        // Record telemetry even when credit accounting is skipped by a parent orchestrator
        await prisma.aIUsage
          .create({
            data: {
              companyId: context.companyId,
              userId: context.userId,
              capability: context.capability ?? "TEXT",
              provider: output.provider,
              model: output.model,
              promptTokens: output.promptTokens ?? 0,
              completionTokens: output.completionTokens ?? 0,
              totalTokens: output.totalTokens ?? 0,
              inputUnits: 0,
              outputUnits: 0,
              creditsCost: 0,
              estimatedCost: providerCostUsd,
              source: context.source ?? "WEB",
              feature: context.feature ?? context.actionId ?? "general_text",
              status: output.isSuccessful === false ? "FAILED" : "SUCCESS",
              executionTimeMs: output.executionTimeMs,
              metadata: usageMetadata as any,
              idempotencyKey: context.idempotencyKey,
            },
          })
          .catch(() => null);
      }

      return {
        ...output,
        creditsConsumed: actualCost,
        providerCostUsd,
        routingDecision,
      };
    } catch (error: any) {
      // 7. Refund reserved credits on failure
      if (estimatedCost > 0 && !isFreeTier) {
        await creditLedger.refundCredits({
          companyId: context.companyId,
          userId: context.userId,
          amount: estimatedCost,
          reservationId,
          description: `Refund for failed AI text generation: ${error.message || "Unknown error"}`,
          idempotencyKey: context.idempotencyKey ? `refund_${context.idempotencyKey}` : undefined,
        }).catch(() => { });
      }

      if (error instanceof AIPlatformError) throw error;
      throw new AIPlatformError(
        "GENERATION_FAILED",
        error.message || "Failed to generate text content",
        500,
        error,
      );
    }
  }

  /**
   * Unified Image Generation across all models and providers.
   */
  public async generateImage(
    input: AIImageGenerationInput,
    context: AIExecutionContext,
  ): Promise<AIImageGenerationOutput> {
    if (!context.companyId) {
      throw new AIPlatformError("TENANT_NOT_FOUND", "A valid tenant company ID is required", 400);
    }

    const isGlobalKilled = await superAdminAIService.getGlobalKillSwitch().catch(() => false);
    if (isGlobalKilled) {
      throw new AIPlatformError(
        "AI_TEMPORARILY_UNAVAILABLE",
        "Platform AI generation is temporarily suspended by system administration.",
        503,
      );
    }

    const model = modelRegistry.getModel(input.modelId || "dall-e-3");
    if (!model.enabled) {
      throw new AIPlatformError("MODEL_DISABLED", `Model '${model.displayName}' is disabled`, 400);
    }

    const estimatedCost = modelRegistry.calculateEstimatedCreditCost(model, {
      imageCount: input.quantity ?? 1,
      quality: input.quality,
    });

    const reservation = await creditLedger.reserveCredits({
      companyId: context.companyId,
      userId: context.userId,
      amount: estimatedCost,
      description: `AI Image Generation (${model.displayName})`,
      idempotencyKey: context.idempotencyKey ? `res_${context.idempotencyKey}` : undefined,
      metadata: {
        prompt: input.prompt,
        action: input.action,
        productId: input.productId,
      },
    });

    try {
      const output = await centralImageProvider.execute(model, input, {
        companyId: context.companyId,
        userId: context.userId,
      });

      await creditLedger.finalizeCharge({
        companyId: context.companyId,
        userId: context.userId,
        reservedAmount: estimatedCost,
        actualAmount: output.creditsConsumed,
        description: `AI Image Generation (${model.displayName})`,
        idempotencyKey: context.idempotencyKey,
        reservationId: reservation?.reservationId,
        usageData: {
          capability: "IMAGE",
          provider: output.provider,
          model: output.model,
          inputUnits: output.images.length,
          outputUnits: output.images.length,
          source: context.source ?? "WEB",
          feature: input.action || "generate_image",
          executionTimeMs: output.executionTimeMs,
        },
      });

      return output;
    } catch (error: any) {
      await creditLedger.refundCredits({
        companyId: context.companyId,
        userId: context.userId,
        amount: estimatedCost,
        reservationId: reservation?.reservationId,
        description: `Refund for failed image generation: ${error.message || "Error"}`,
        idempotencyKey: context.idempotencyKey ? `refund_${context.idempotencyKey}` : undefined,
      });

      if (error instanceof AIPlatformError) throw error;
      throw new AIPlatformError(
        "GENERATION_FAILED",
        error.message || "Failed to generate image",
        500,
        error,
      );
    }
  }

  /**
   * Unified Video Generation (Asynchronous).
   */
  public async generateVideo(
    input: AIVideoGenerationInput,
    context: AIExecutionContext,
  ): Promise<AIVideoGenerationOutput> {
    if (!context.companyId) {
      throw new AIPlatformError("TENANT_NOT_FOUND", "A valid tenant company ID is required", 400);
    }

    const isGlobalKilled = await superAdminAIService.getGlobalKillSwitch().catch(() => false);
    if (isGlobalKilled) {
      throw new AIPlatformError(
        "AI_TEMPORARILY_UNAVAILABLE",
        "Platform AI generation is temporarily suspended by system administration.",
        503,
      );
    }

    const model = modelRegistry.getModel(input.modelId || "salesman-video-v1");
    if (!model.enabled) {
      throw new AIPlatformError("MODEL_DISABLED", `Video model '${model.displayName}' is disabled`, 400);
    }

    const estimatedCost = modelRegistry.calculateEstimatedCreditCost(model, {
      videoDurationSeconds: input.durationSeconds ?? 5,
    });

    const reservation = await creditLedger.reserveCredits({
      companyId: context.companyId,
      userId: context.userId,
      amount: estimatedCost,
      description: `AI Video Generation Job (${model.displayName})`,
      idempotencyKey: context.idempotencyKey ? `res_${context.idempotencyKey}` : undefined,
      metadata: {
        prompt: input.prompt,
        productId: input.productId,
      },
    });

    try {
      const output = await centralVideoProvider.createVideoJob(
        model,
        input,
        {
          companyId: context.companyId,
          userId: context.userId,
          idempotencyKey: context.idempotencyKey,
        },
        estimatedCost,
      );

      return output;
    } catch (error: any) {
      await creditLedger.refundCredits({
        companyId: context.companyId,
        userId: context.userId,
        amount: estimatedCost,
        reservationId: reservation?.reservationId,
        description: `Refund for failed video job setup: ${error.message || "Error"}`,
        idempotencyKey: context.idempotencyKey ? `refund_${context.idempotencyKey}` : undefined,
      });

      if (error instanceof AIPlatformError) throw error;
      throw new AIPlatformError(
        "GENERATION_FAILED",
        error.message || "Failed to queue video generation job",
        500,
        error,
      );
    }
  }

  /**
   * True token-level streaming text generation with full PromptGuard, IntelligentRouter,
   * and single-charge credit settlement guarantees.
   */
  public async generateTextStream(
    input: AITextGenerationInput,
    context: AIExecutionContext,
    onToken: (delta: string) => void,
  ): Promise<AITextGenerationOutput> {
    return this.generateText(input, context, onToken);
  }

  /**
   * Unified SSE / ReadableStream Text Generation (P2.1).
   * Streams upstream LLM tokens progressively as they arrive while preserving full PromptGuard,
   * IntelligentRouter, and single-charge credit settlement guarantees.
   */
  public async streamText(
    input: AITextGenerationInput,
    context: AIExecutionContext,
  ): Promise<ReadableStream<Uint8Array>> {
    const encoder = new TextEncoder();

    return new ReadableStream<Uint8Array>({
            start: async (controller) => {
              try {
                const result = await this.generateTextStream(input, context, (delta) => {
                  try {
                    const payload = JSON.stringify({ type: "delta", delta });
                    controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
                  } catch {
                    // stream aborted
                  }
                });
                const donePayload = JSON.stringify({
                  type: "done",
                  creditsConsumed: result.creditsConsumed,
                  model: result.model,
                  provider: result.provider,
                });
                controller.enqueue(encoder.encode(`data: ${donePayload}\n\n`));
              } catch (err: any) {
                const errPayload = JSON.stringify({
                  type: "error",
                  error: err?.message || "Streaming generation failed",
                });
                try {
                  controller.enqueue(encoder.encode(`data: ${errPayload}\n\n`));
                } catch { }
              } finally {
                try {
                  controller.close();
                } catch { }
              }
            },
          });
        }

  /**
   * Authoritatively resolves tenant credit cost according to hierarchy:
   * 0. Deterministic / Custom local fallback models always cost 0 credits
   * 1. Super Admin DB override (PlatformAIServiceConfig.creditCost)
   * 2. Action Registry defaultCreditCost
   * 3. Model Registry token-based estimation fallback
   */
  public async resolveTenantCreditCost(
          actionId: string | undefined,
          model: AIModelMetadata,
          tokens: { promptTokens: number; completionTokens: number },
        ): Promise<number> {
        if (model.id === "salesmanpro-deterministic-v1" || model.provider === "CUSTOM") {
          return 0;
        }

        if (actionId) {
          try {
            const config = await (prisma as any).platformAIServiceConfig.findUnique({
              where: { serviceKey: actionId },
              select: { creditCost: true, enabled: true },
            });
            if (config && typeof config.creditCost === "number") {
              return Math.max(0, config.creditCost);
            }
          } catch (err) {
            // Fallback to ActionRegistry if DB check fails
          }

          const actionDef = ActionRegistry.getAction(actionId);
          if (actionDef && typeof actionDef.defaultCreditCost === "number") {
            return Math.max(0, actionDef.defaultCreditCost);
          }
        }

        return modelRegistry.calculateActualCreditCost(model, tokens);
      }

  /**
   * Polls the status of an asynchronous AI generation job.
   */
  public async getGenerationJob(jobId: string, companyId: string) {
        const job = await prisma.aIGenerationJob.findUnique({
          where: { id: jobId },
          include: {
            company: { select: { id: true, name: true } },
          },
        });

        if (!job || job.companyId !== companyId) {
          throw new AIPlatformError("INVALID_REQUEST", "Generation job not found or unauthorized", 404);
        }

        return job;
      }

  /**
   * Lists generation jobs for a tenant.
   */
  public async listGenerationJobs(params: {
        companyId: string;
        capability?: AICapability;
        page?: number;
        limit?: number;
      }) {
        const { companyId, capability, page = 1, limit = 20 } = params;
        const skip = (page - 1) * limit;

        const where: any = { companyId };
        if (capability) where.capability = capability;

        const [jobs, total] = await Promise.all([
          prisma.aIGenerationJob.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip,
            take: limit,
          }),
          prisma.aIGenerationJob.count({ where }),
        ]);

        return {
          jobs,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        };
      }
    }

export const aiService = new CentralAIService();
    export const centralAIService = aiService;
