/**
 * lib/ai/providers/openaiProvider.ts
 *
 * Server-side OpenAI Provider Adapter for SalesmanPro Central AI.
 * Handles Chat Completions, Structured JSON, Vision analysis, and DALL-E 3.
 */

import OpenAI from "openai";
import { IAIProvider } from "./providerInterface";
import { superAdminAIService } from "../superAdminService";
import {
  AITextGenerationInput,
  AITextGenerationOutput,
  AIImageGenerationInput,
  AIImageGenerationOutput,
  AIModelMetadata,
  AIPlatformError,
} from "../types";

const PROVIDER_TIMEOUT_MS = 45_000;

export class CentralOpenAIProvider implements IAIProvider {
  public name = "OPENAI" as const;
  private static cooldownUntil = 0;

  private async getClient(): Promise<OpenAI> {
    const dbKey = await superAdminAIService.getDecryptedApiKey("OPENAI").catch(() => null);
    const apiKey = dbKey || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new AIPlatformError(
        "PROVIDER_ERROR",
        "OpenAI API key is not configured in Super Admin or server environment",
        500,
      );
    }
    return new OpenAI({ apiKey, timeout: PROVIDER_TIMEOUT_MS });
  }

  public isConfigured(): boolean {
    if (Date.now() < CentralOpenAIProvider.cooldownUntil) return false;
    return Boolean(process.env.OPENAI_API_KEY);
  }

  public async isReady(): Promise<boolean> {
    if (Date.now() < CentralOpenAIProvider.cooldownUntil) return false;
    if (this.isConfigured()) return true;
    const dbKey = await superAdminAIService.getDecryptedApiKey("OPENAI").catch(() => null);
    return Boolean(dbKey);
  }

  public async generateText(
    model: AIModelMetadata,
    input: AITextGenerationInput,
  ): Promise<AITextGenerationOutput> {
    const startTime = Date.now();
    const openai = await this.getClient();

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];

    if (input.systemPrompt) {
      messages.push({
        role: "system",
        content: input.systemPrompt,
      });
    }

    if (input.conversationHistory && input.conversationHistory.length > 0) {
      for (const msg of input.conversationHistory) {
        messages.push({
          role: msg.role,
          content: msg.content,
        });
      }
    }

    messages.push({
      role: "user",
      content: input.prompt,
    });

    const targetModel = model.id || process.env.OPENAI_MODEL || "gpt-4o-mini";
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);

    const normalizeOpenAiParams = (raw: Record<string, any> | undefined) => {
      if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) {
        return { type: "object", properties: {} };
      }
      if ((raw.type === "object" || raw.type === "OBJECT") && raw.properties) {
        return raw;
      }
      const properties: Record<string, any> = {};
      const required: string[] = [];
      for (const [k, def] of Object.entries<any>(raw)) {
        if (!def || typeof def !== "object") continue;
        const t = String(def.type || "string").toLowerCase();
        properties[k] = {
          type: ["string", "number", "integer", "boolean", "array", "object"].includes(t) ? t : "string",
          description: def.description || k,
          ...(Array.isArray(def.enum) ? { enum: def.enum } : {}),
        };
        if (def.required === true) required.push(k);
      }
      return {
        type: "object",
        properties,
        ...(required.length > 0 ? { required } : {}),
      };
    };

    const openAiTools = input.tools && input.tools.length > 0
      ? input.tools.map((t) => ({
        type: "function" as const,
        function: {
          name: t.name,
          description: t.description,
          parameters: normalizeOpenAiParams(t.parameters as Record<string, any>),
        },
      }))
      : undefined;

    try {
      const response = await Promise.race([
        openai.chat.completions.create({
          model: targetModel,
          messages,
          temperature: input.temperature ?? 0.7,
          max_tokens: input.maxTokens ?? 2048,
          response_format: input.jsonSchema && !openAiTools ? { type: "json_object" } : undefined,
          tools: openAiTools,
        }),
        new Promise<never>((_, reject) =>
          controller.signal.addEventListener("abort", () =>
            reject(new Error(`OpenAI request timed out after ${PROVIDER_TIMEOUT_MS}ms`)),
          ),
        ),
      ]);

      const choice = response.choices[0];
      const rawText = choice?.message?.content ?? "";

      const nativeToolCalls = choice?.message?.tool_calls?.map((tc: any) => {
        let args: Record<string, unknown> = {};
        const fn = tc?.type === "function" ? tc.function : (tc as any)?.function;
        if (fn?.arguments) {
          try {
            args = JSON.parse(fn.arguments);
          } catch {
            args = {};
          }
        }
        return {
          id: tc.id,
          name: fn?.name ?? (tc as any).name ?? "",
          arguments: args,
        };
      });

      let json: Record<string, unknown> | undefined;
      if (nativeToolCalls && nativeToolCalls.length > 0) {
        json = {
          thought: "Native tool invoked",
          action: nativeToolCalls[0].name,
          actionInput: nativeToolCalls[0].arguments,
        };
      } else if (input.jsonSchema && rawText) {
        try {
          json = JSON.parse(rawText);
        } catch {
          // fallback if not strictly valid json
        }
      }

      const promptTokens = response.usage?.prompt_tokens ?? Math.ceil(input.prompt.length / 4);
      const completionTokens = response.usage?.completion_tokens ?? Math.ceil(rawText.length / 4);
      const totalTokens = response.usage?.total_tokens ?? promptTokens + completionTokens;

      const inputCost = (promptTokens / 1000) * model.inputCreditCost;
      const outputCost = (completionTokens / 1000) * model.outputCreditCost;
      const creditsConsumed = Math.max(model.minimumCredits, Math.ceil(inputCost + outputCost));

      return {
        text: rawText,
        json,
        toolCalls: nativeToolCalls,
        model: targetModel,
        provider: "OPENAI",
        promptTokens,
        completionTokens,
        totalTokens,
        creditsConsumed,
        executionTimeMs: Date.now() - startTime,
      };
    } catch (error: any) {
      const errMsg = String(error?.message || "");
      const status = error?.status || error?.statusCode;
      if (
        status === 429 ||
        errMsg.includes("429") ||
        errMsg.toLowerCase().includes("no credits remaining") ||
        errMsg.toLowerCase().includes("quota")
      ) {
        CentralOpenAIProvider.cooldownUntil = Date.now() + 5 * 60_000;
      } else if (status === 401 || errMsg.includes("401") || errMsg.toLowerCase().includes("invalid api key")) {
        CentralOpenAIProvider.cooldownUntil = Date.now() + 10 * 60_000;
      }
      console.error("[OPENAI_PROVIDER_ERROR]", errMsg || error);
      throw new AIPlatformError(
        "GENERATION_FAILED",
        error.message || "OpenAI generation failed",
        502,
        error,
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * True token-level streaming via OpenAI Chat Completions (`stream: true`).
   * Emits tokens incrementally to `onToken` while returning the final usage & text payload.
   */
  public async generateTextStream(
    model: AIModelMetadata,
    input: AITextGenerationInput,
    onToken: (delta: string) => void,
  ): Promise<AITextGenerationOutput> {
    if (input.tools && input.tools.length > 0) {
      const res = await this.generateText(model, input);
      if (res.text) onToken(res.text);
      return res;
    }

    const startTime = Date.now();
    const openai = await this.getClient();
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];
    if (input.systemPrompt) messages.push({ role: "system", content: input.systemPrompt });
    if (input.conversationHistory?.length) {
      for (const msg of input.conversationHistory) {
        messages.push({ role: msg.role, content: msg.content });
      }
    }
    messages.push({ role: "user", content: input.prompt });

    const targetModel = model.id || process.env.OPENAI_MODEL || "gpt-4o-mini";
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);

    try {
      const stream = await openai.chat.completions.create(
        {
          model: targetModel,
          messages,
          temperature: input.temperature ?? 0.7,
          max_tokens: input.maxTokens ?? 2048,
          stream: true,
          stream_options: { include_usage: true },
        },
        { signal: controller.signal },
      );

      let rawText = "";
      let promptTokens = Math.ceil(input.prompt.length / 4);
      let completionTokens = 0;

      for await (const chunk of stream) {
        const delta = chunk.choices?.[0]?.delta?.content;
        if (delta) {
          rawText += delta;
          onToken(delta);
        }
        if (chunk.usage) {
          promptTokens = chunk.usage.prompt_tokens ?? promptTokens;
          completionTokens = chunk.usage.completion_tokens ?? completionTokens;
        }
      }

      if (!completionTokens) completionTokens = Math.ceil(rawText.length / 4);
      const totalTokens = promptTokens + completionTokens;
      const inputCost = (promptTokens / 1000) * model.inputCreditCost;
      const outputCost = (completionTokens / 1000) * model.outputCreditCost;
      const creditsConsumed = Math.max(model.minimumCredits, Math.ceil(inputCost + outputCost));

      return {
        text: rawText,
        model: targetModel,
        provider: "OPENAI",
        promptTokens,
        completionTokens,
        totalTokens,
        creditsConsumed,
        executionTimeMs: Date.now() - startTime,
      };
    } catch (error: any) {
      const errMsg = String(error?.message || "");
      const status = error?.status || error?.statusCode;
      if (status === 429 || errMsg.includes("429") || errMsg.toLowerCase().includes("quota")) {
        CentralOpenAIProvider.cooldownUntil = Date.now() + 5 * 60_000;
      } else if (status === 401 || errMsg.includes("401")) {
        CentralOpenAIProvider.cooldownUntil = Date.now() + 10 * 60_000;
      }
      throw new AIPlatformError("GENERATION_FAILED", error.message || "OpenAI streaming failed", 502, error);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  public async generateImage(
    model: AIModelMetadata,
    input: AIImageGenerationInput,
  ): Promise<AIImageGenerationOutput> {
    const startTime = Date.now();
    const openai = await this.getClient();

    const targetModel = model.id === "dall-e-2" ? "dall-e-2" : "dall-e-3";
    const quality = input.quality ?? "standard";
    const quantity = targetModel === "dall-e-3" ? 1 : Math.min(input.quantity ?? 1, 4);

    let size: "1024x1024" | "1792x1024" | "1024x1792" | "512x512" = "1024x1024";
    if (input.size) {
      size = input.size;
    } else if (input.aspectRatio === "16:9") {
      size = "1792x1024";
    } else if (input.aspectRatio === "9:16") {
      size = "1024x1792";
    }

    try {
      const response = await openai.images.generate({
        model: targetModel,
        prompt: input.prompt,
        n: quantity,
        size: targetModel === "dall-e-2" ? "512x512" : size,
        quality: targetModel === "dall-e-3" ? quality : undefined,
        style: targetModel === "dall-e-3" ? input.style ?? "vivid" : undefined,
      });

      const images = (response.data || []).map((img) => ({
        url: img.url || "",
        mimeType: "image/png",
        width: size === "1792x1024" ? 1792 : 1024,
        height: size === "1024x1792" ? 1792 : 1024,
      }));

      let costPerImage = model.imageCreditCost ?? 20;
      if (quality === "hd") costPerImage = Math.round(costPerImage * 1.5);
      const creditsConsumed = images.length * costPerImage;

      return {
        images,
        model: targetModel,
        provider: "OPENAI",
        creditsConsumed,
        status: "COMPLETED",
        executionTimeMs: Date.now() - startTime,
      };
    } catch (error: any) {
      console.error("[OPENAI_IMAGE_ERROR]", error);
      throw new AIPlatformError(
        "GENERATION_FAILED",
        error.message || "Image generation failed with OpenAI",
        502,
        error,
      );
    }
  }
}

export const centralOpenAIProvider = new CentralOpenAIProvider();
