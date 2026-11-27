"use strict";
/**
 * lib/ai/providers/groqProvider.ts
 *
 * Server-side Groq Provider Adapter for SalesmanPro Central AI.
 * Ultra-fast structured JSON inference, high-throughput chat & agent reasoning.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.centralGroqProvider = exports.CentralGroqProvider = void 0;
const groq_sdk_1 = __importDefault(require("groq-sdk"));
const superAdminService_1 = require("../superAdminService");
const types_1 = require("../types");
const PROVIDER_TIMEOUT_MS = 12_000;
class CentralGroqProvider {
    name = "GROQ";
    static cooldownUntil = 0;
    static preferEnvKey = false;
    async getClient(preferEnv = CentralGroqProvider.preferEnvKey) {
        const dbKey = preferEnv ? null : await superAdminService_1.superAdminAIService.getDecryptedApiKey("GROQ").catch(() => null);
        const apiKey = dbKey || process.env.GROQ_API_KEY;
        if (!apiKey) {
            throw new types_1.AIPlatformError("PROVIDER_ERROR", "Groq API key is not configured in Super Admin or server environment", 500);
        }
        return new groq_sdk_1.default({ apiKey, timeout: PROVIDER_TIMEOUT_MS });
    }
    isConfigured() {
        if (Date.now() < CentralGroqProvider.cooldownUntil)
            return false;
        return Boolean(process.env.GROQ_API_KEY);
    }
    async isReady() {
        if (Date.now() < CentralGroqProvider.cooldownUntil)
            return false;
        if (this.isConfigured())
            return true;
        const dbKey = await superAdminService_1.superAdminAIService.getDecryptedApiKey("GROQ").catch(() => null);
        return Boolean(dbKey);
    }
    async generateText(model, input) {
        const startTime = Date.now();
        const groq = await this.getClient();
        const messages = [];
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
        const targetModel = model.id || process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
        try {
            const response = await Promise.race([
                groq.chat.completions.create({
                    model: targetModel,
                    messages,
                    temperature: input.temperature ?? 0.3,
                    max_tokens: input.maxTokens ?? 2048,
                    response_format: input.jsonSchema ? { type: "json_object" } : undefined,
                }),
                new Promise((_, reject) => controller.signal.addEventListener("abort", () => reject(new Error(`Groq request timed out after ${PROVIDER_TIMEOUT_MS}ms`)))),
            ]);
            const choice = response.choices[0];
            const rawText = choice?.message?.content ?? "";
            let json;
            if (input.jsonSchema && rawText) {
                try {
                    json = JSON.parse(rawText);
                }
                catch {
                    // fallback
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
                model: targetModel,
                provider: "GROQ",
                promptTokens,
                completionTokens,
                totalTokens,
                creditsConsumed,
                executionTimeMs: Date.now() - startTime,
            };
        }
        catch (error) {
            const errMsg = String(error?.message || "");
            const status = error?.status || error?.statusCode;
            if (status === 401 || errMsg.includes("401") || errMsg.toLowerCase().includes("invalid api key")) {
                // If DB key failed and env key exists and hasn't been tried yet, switch to env key
                if (!CentralGroqProvider.preferEnvKey && process.env.GROQ_API_KEY) {
                    CentralGroqProvider.preferEnvKey = true;
                }
                // Cooldown dead key for 10 minutes so chat requests don't stall on every message
                CentralGroqProvider.cooldownUntil = Date.now() + 10 * 60_000;
            }
            else if (status === 429 || errMsg.includes("429") || errMsg.toLowerCase().includes("rate limit")) {
                CentralGroqProvider.cooldownUntil = Date.now() + 2 * 60_000;
            }
            console.error("[GROQ_PROVIDER_ERROR]", errMsg || error);
            throw new types_1.AIPlatformError("GENERATION_FAILED", error.message || "Groq generation failed", 502, error);
        }
        finally {
            clearTimeout(timeoutId);
        }
    }
    /**
     * True token-level streaming via Groq Chat Completions (`stream: true`).
     */
    async generateTextStream(model, input, onToken) {
        const startTime = Date.now();
        const groq = await this.getClient();
        const messages = [];
        if (input.systemPrompt)
            messages.push({ role: "system", content: input.systemPrompt });
        if (input.conversationHistory?.length) {
            for (const msg of input.conversationHistory) {
                messages.push({ role: msg.role, content: msg.content });
            }
        }
        messages.push({ role: "user", content: input.prompt });
        const targetModel = model.id || process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
        try {
            const stream = await groq.chat.completions.create({
                model: targetModel,
                messages,
                temperature: input.temperature ?? 0.3,
                max_tokens: input.maxTokens ?? 2048,
                stream: true,
            }, { signal: controller.signal });
            let rawText = "";
            for await (const chunk of stream) {
                const delta = chunk.choices?.[0]?.delta?.content;
                if (delta) {
                    rawText += delta;
                    onToken(delta);
                }
            }
            const promptTokens = Math.ceil(input.prompt.length / 4);
            const completionTokens = Math.ceil(rawText.length / 4);
            const totalTokens = promptTokens + completionTokens;
            const inputCost = (promptTokens / 1000) * model.inputCreditCost;
            const outputCost = (completionTokens / 1000) * model.outputCreditCost;
            const creditsConsumed = Math.max(model.minimumCredits, Math.ceil(inputCost + outputCost));
            return {
                text: rawText,
                model: targetModel,
                provider: "GROQ",
                promptTokens,
                completionTokens,
                totalTokens,
                creditsConsumed,
                executionTimeMs: Date.now() - startTime,
            };
        }
        catch (error) {
            const errMsg = String(error?.message || "");
            const status = error?.status || error?.statusCode;
            if (status === 401 || errMsg.includes("401")) {
                CentralGroqProvider.cooldownUntil = Date.now() + 10 * 60_000;
            }
            else if (status === 429 || errMsg.includes("429")) {
                CentralGroqProvider.cooldownUntil = Date.now() + 2 * 60_000;
            }
            throw new types_1.AIPlatformError("GENERATION_FAILED", error.message || "Groq streaming failed", 502, error);
        }
        finally {
            clearTimeout(timeoutId);
        }
    }
}
exports.CentralGroqProvider = CentralGroqProvider;
exports.centralGroqProvider = new CentralGroqProvider();
