/**
 * lib/ai/providers/geminiProvider.ts
 *
 * Server-side Google Gemini Provider Adapter for SalesmanPro Central AI.
 * Handles Gemini 2.0 Flash / 1.5 Pro multimodal and text reasoning.
 */

import { IAIProvider } from "./providerInterface";
import { superAdminAIService } from "../superAdminService";
import {
  AITextGenerationInput,
  AITextGenerationOutput,
  AIModelMetadata,
  AIPlatformError,
} from "../types";

export class CentralGeminiProvider implements IAIProvider {
  public name = "GEMINI" as const;

  private async getApiKey(): Promise<string> {
    const envKey = process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY;
    if (envKey) return envKey;
    const dbKey = await superAdminAIService.getDecryptedApiKey("GEMINI").catch(() => null);
    const key = dbKey;
    if (!key) {
      throw new AIPlatformError(
        "PROVIDER_ERROR",
        "Google Gemini API key is not configured in Super Admin or server environment",
        500,
      );
    }
    return key;
  }

  public isConfigured(): boolean {
    return Boolean(process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY);
  }

  public async isReady(): Promise<boolean> {
    if (this.isConfigured()) return true;
    const dbKey = await superAdminAIService.getDecryptedApiKey("GEMINI").catch(() => null);
    return Boolean(dbKey);
  }

  public async generateText(
    model: AIModelMetadata,
    input: AITextGenerationInput,
  ): Promise<AITextGenerationOutput> {
    const startTime = Date.now();
    const apiKey = await this.getApiKey();

    let targetModel = model.id || "gemini-3.8-flash";
    if (
      targetModel === "gemini-2.0-flash" ||
      targetModel === "gemini-2.5-flash" ||
      targetModel === "gemini-1.5-flash" ||
      targetModel === "gemini-1.5-pro"
    ) {
      targetModel = "gemini-3.8-flash";
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent`;

    const contents: any[] = [];

    if (input.conversationHistory && input.conversationHistory.length > 0) {
      for (const msg of input.conversationHistory) {
        contents.push({
          role: msg.role === "assistant" ? "model" : "user",
          parts: [{ text: msg.content }],
        });
      }
    }

    contents.push({
      role: "user",
      parts: [{ text: input.prompt }],
    });

    const systemInstruction = input.systemPrompt
      ? {
          parts: [{ text: input.systemPrompt }],
        }
      : undefined;

    const generationConfig: any = {
      temperature: input.temperature ?? 0.7,
      maxOutputTokens: input.maxTokens ?? 2048,
    };

    const geminiTools = input.tools && input.tools.length > 0
      ? [{
          functionDeclarations: input.tools.map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters as Record<string, any>,
          })),
        }]
      : undefined;

    if (input.jsonSchema && !geminiTools) {
      generationConfig.responseMimeType = "application/json";
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 45_000);

    const requestBody: Record<string, any> = {
      contents,
      systemInstruction,
      generationConfig,
    };
    if (geminiTools) {
      requestBody.tools = geminiTools;
    }

    try {
      let response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errMsg = errorData.error?.message || "";
        if (errMsg.includes("high demand") && targetModel !== "gemini-flash-latest") {
          console.warn(`[GEMINI] ${targetModel} experiencing high demand, falling back to gemini-flash-latest...`);
          const fallbackEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent`;
          const fallbackRes = await fetch(fallbackEndpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            signal: controller.signal,
            body: JSON.stringify(requestBody),
          });
          if (fallbackRes.ok) {
            response = fallbackRes;
          } else {
            throw new Error(errMsg || `Gemini API error status: ${response.status}`);
          }
        } else {
          throw new Error(errMsg || `Gemini API error status: ${response.status}`);
        }
      }

      const data = await response.json();
      const parts = data.candidates?.[0]?.content?.parts || [];
      let rawText = "";
      const nativeToolCalls: any[] = [];

      for (const part of parts) {
        if (part.text) rawText += part.text;
        if (part.functionCall) {
          nativeToolCalls.push({
            name: part.functionCall.name,
            arguments: part.functionCall.args || {},
          });
        }
      }

      let json: Record<string, unknown> | undefined;
      if (nativeToolCalls.length > 0) {
        json = {
          thought: "Native tool invoked",
          action: nativeToolCalls[0].name,
          actionInput: nativeToolCalls[0].arguments,
        };
      } else if (input.jsonSchema && rawText) {
        try {
          json = JSON.parse(rawText);
        } catch {
          // fallback
        }
      }

      const usage = data.usageMetadata;
      const promptTokens = usage?.promptTokenCount ?? Math.ceil(input.prompt.length / 4);
      const completionTokens = usage?.candidatesTokenCount ?? Math.ceil(rawText.length / 4);
      const totalTokens = usage?.totalTokenCount ?? promptTokens + completionTokens;

      const inputCost = (promptTokens / 1000) * model.inputCreditCost;
      const outputCost = (completionTokens / 1000) * model.outputCreditCost;
      const creditsConsumed = Math.max(model.minimumCredits, Math.ceil(inputCost + outputCost));

      return {
        text: rawText,
        json,
        toolCalls: nativeToolCalls.length > 0 ? nativeToolCalls : undefined,
        model: targetModel,
        provider: "GEMINI",
        promptTokens,
        completionTokens,
        totalTokens,
        creditsConsumed,
        executionTimeMs: Date.now() - startTime,
      };
    } catch (error: any) {
      console.error("[GEMINI_PROVIDER_ERROR]", error);
      throw new AIPlatformError(
        "GENERATION_FAILED",
        error.message || "Gemini generation failed",
        502,
        error,
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export const centralGeminiProvider = new CentralGeminiProvider();
