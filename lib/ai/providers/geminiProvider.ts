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

function normalizeGeminiToolParameters(rawParams: Record<string, any> | undefined): Record<string, any> {
  if (!rawParams || typeof rawParams !== "object" || Object.keys(rawParams).length === 0) {
    return { type: "OBJECT", properties: {} };
  }

  // If already a JSON Schema with type: "object" / "OBJECT" and properties
  if (
    (rawParams.type === "object" || rawParams.type === "OBJECT") &&
    rawParams.properties &&
    typeof rawParams.properties === "object"
  ) {
    const cleanProps: Record<string, any> = {};
    const reqList: string[] = Array.isArray(rawParams.required) ? [...rawParams.required] : [];
    for (const [k, v] of Object.entries<any>(rawParams.properties)) {
      if (!v || typeof v !== "object") continue;
      if (v.required === true && !reqList.includes(k)) reqList.push(k);
      const rawType = String(v.type || "STRING").toUpperCase();
      cleanProps[k] = {
        type: ["STRING", "NUMBER", "INTEGER", "BOOLEAN", "ARRAY", "OBJECT"].includes(rawType)
          ? rawType
          : "STRING",
        description: v.description || k,
        ...(Array.isArray(v.enum) ? { enum: v.enum } : {}),
      };
    }
    return {
      type: "OBJECT",
      properties: cleanProps,
      ...(reqList.length > 0 ? { required: reqList } : {}),
    };
  }

  // Flat map of { paramName: { type: "string", description: "...", required?: boolean } }
  const properties: Record<string, any> = {};
  const required: string[] = [];

  for (const [key, def] of Object.entries<any>(rawParams)) {
    if (!def || typeof def !== "object") continue;
    const rawType = String(def.type || "STRING").toUpperCase();
    const mappedType = ["STRING", "NUMBER", "INTEGER", "BOOLEAN", "ARRAY", "OBJECT"].includes(rawType)
      ? rawType
      : "STRING";
    properties[key] = {
      type: mappedType,
      description: def.description || key,
      ...(Array.isArray(def.enum) ? { enum: def.enum } : {}),
      ...(mappedType === "ARRAY" ? { items: { type: "STRING" } } : {}),
    };
    if (def.required === true) {
      required.push(key);
    }
  }

  return {
    type: "OBJECT",
    properties,
    ...(required.length > 0 ? { required } : {}),
  };
}

export class CentralGeminiProvider implements IAIProvider {
  public name = "GEMINI" as const;
  private static cooldownUntil = 0;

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
    if (Date.now() < CentralGeminiProvider.cooldownUntil) return false;
    return Boolean(process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY);
  }

  public async isReady(): Promise<boolean> {
    if (Date.now() < CentralGeminiProvider.cooldownUntil) return false;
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
      targetModel === "gemini-1.5-pro"
    ) {
      targetModel = "gemini-3.8-flash";
    } else if (targetModel === "gemini-1.5-flash") {
      targetModel = "gemini-3.5-flash-lite";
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
          parameters: normalizeGeminiToolParameters(t.parameters as Record<string, any>),
        })),
      }]
      : undefined;

    if (input.jsonSchema && !geminiTools) {
      generationConfig.responseMimeType = "application/json";
    }

    const requestBody: Record<string, any> = {
      contents,
      systemInstruction,
      generationConfig,
    };
    if (geminiTools) {
      requestBody.tools = geminiTools;
    }

    const fetchWithTimeout = async (url: string, timeoutMs: number): Promise<Response> => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        return await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          signal: ctrl.signal,
          body: JSON.stringify(requestBody),
        });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let response: Response | null = null;
      let initErrMsg = "";
      try {
        response = await fetchWithTimeout(endpoint, 10_000);
      } catch (err: any) {
        initErrMsg = String(err?.message || "timeout");
      }

      if (!response || !response.ok) {
        const errorData = response ? await response.json().catch(() => ({})) : {};
        const errMsg = errorData.error?.message || initErrMsg || "";
        const isTransientOverload =
          !response ||
          response.status === 503 ||
          errMsg.includes("high demand") ||
          errMsg.includes("overloaded") ||
          errMsg.includes("UNAVAILABLE") ||
          errMsg.includes("aborted") ||
          errMsg.includes("timeout");

        if (isTransientOverload) {
          const fallbackModels = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-latest"].filter(
            (m) => m !== targetModel,
          );
          let recovered = false;
          for (const fbModel of fallbackModels) {
            console.warn(`[GEMINI] ${targetModel} experiencing high demand/timeout, falling back to ${fbModel}...`);
            const fallbackEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${fbModel}:generateContent`;
            const fallbackRes = await fetchWithTimeout(fallbackEndpoint, 12_000).catch(() => null);
            if (fallbackRes && fallbackRes.ok) {
              response = fallbackRes;
              targetModel = fbModel;
              recovered = true;
              break;
            }
          }
          if (!recovered || !response) {
            throw new Error(errMsg || `Gemini API error status: ${response?.status || 503}`);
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
      const errMsg = String(error?.message || "");
      if (
        errMsg.includes("exceeded your current quota") ||
        errMsg.includes("Quota exceeded") ||
        errMsg.includes("status: 429")
      ) {
        // Cooldown quota-exhausted provider for 3 minutes so chat turns don't wait on failing HTTP calls
        CentralGeminiProvider.cooldownUntil = Date.now() + 3 * 60_000;
      } else if (errMsg.includes("API key not valid") || errMsg.includes("status: 401") || errMsg.includes("status: 403")) {
        CentralGeminiProvider.cooldownUntil = Date.now() + 10 * 60_000;
      }
      console.error("[GEMINI_PROVIDER_ERROR]", errMsg || error);
      throw new AIPlatformError(
        "GENERATION_FAILED",
        error.message || "Gemini generation failed",
        502,
        error,
      );
    }
  }
}

export const centralGeminiProvider = new CentralGeminiProvider();
