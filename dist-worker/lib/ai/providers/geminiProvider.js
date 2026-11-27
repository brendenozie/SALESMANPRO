"use strict";
/**
 * lib/ai/providers/geminiProvider.ts
 *
 * Server-side Google Gemini Provider Adapter for SalesmanPro Central AI.
 * Handles Gemini 2.0 Flash / 1.5 Pro multimodal and text reasoning.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.centralGeminiProvider = exports.CentralGeminiProvider = void 0;
const superAdminService_1 = require("../superAdminService");
const types_1 = require("../types");
function normalizeGeminiToolParameters(rawParams) {
    if (!rawParams || typeof rawParams !== "object" || Object.keys(rawParams).length === 0) {
        return { type: "OBJECT", properties: {} };
    }
    // If already a JSON Schema with type: "object" / "OBJECT" and properties
    if ((rawParams.type === "object" || rawParams.type === "OBJECT") &&
        rawParams.properties &&
        typeof rawParams.properties === "object") {
        const cleanProps = {};
        const reqList = Array.isArray(rawParams.required) ? [...rawParams.required] : [];
        for (const [k, v] of Object.entries(rawParams.properties)) {
            if (!v || typeof v !== "object")
                continue;
            if (v.required === true && !reqList.includes(k))
                reqList.push(k);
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
    const properties = {};
    const required = [];
    for (const [key, def] of Object.entries(rawParams)) {
        if (!def || typeof def !== "object")
            continue;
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
class CentralGeminiProvider {
    name = "GEMINI";
    static cooldownUntil = 0;
    async getApiKey() {
        const envKey = process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY;
        if (envKey)
            return envKey;
        const dbKey = await superAdminService_1.superAdminAIService.getDecryptedApiKey("GEMINI").catch(() => null);
        const key = dbKey;
        if (!key) {
            throw new types_1.AIPlatformError("PROVIDER_ERROR", "Google Gemini API key is not configured in Super Admin or server environment", 500);
        }
        return key;
    }
    isConfigured() {
        if (Date.now() < CentralGeminiProvider.cooldownUntil)
            return false;
        return Boolean(process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY);
    }
    async isReady() {
        if (Date.now() < CentralGeminiProvider.cooldownUntil)
            return false;
        if (this.isConfigured())
            return true;
        const dbKey = await superAdminService_1.superAdminAIService.getDecryptedApiKey("GEMINI").catch(() => null);
        return Boolean(dbKey);
    }
    async generateText(model, input) {
        const startTime = Date.now();
        const apiKey = await this.getApiKey();
        let targetModel = model.id || "gemini-3.8-flash";
        if (targetModel === "gemini-2.0-flash" ||
            targetModel === "gemini-2.5-flash" ||
            targetModel === "gemini-1.5-pro") {
            targetModel = "gemini-3.8-flash";
        }
        else if (targetModel === "gemini-1.5-flash") {
            targetModel = "gemini-3.5-flash-lite";
        }
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent`;
        const contents = [];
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
        const generationConfig = {
            temperature: input.temperature ?? 0.7,
            maxOutputTokens: input.maxTokens ?? 2048,
        };
        const geminiTools = input.tools && input.tools.length > 0
            ? [{
                    functionDeclarations: input.tools.map((t) => ({
                        name: t.name,
                        description: t.description,
                        parameters: normalizeGeminiToolParameters(t.parameters),
                    })),
                }]
            : undefined;
        if (input.jsonSchema && !geminiTools) {
            generationConfig.responseMimeType = "application/json";
        }
        const requestBody = {
            contents,
            systemInstruction,
            generationConfig,
        };
        if (geminiTools) {
            requestBody.tools = geminiTools;
        }
        const fetchWithTimeout = async (url, timeoutMs) => {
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
            }
            finally {
                clearTimeout(timer);
            }
        };
        try {
            let response = null;
            let initErrMsg = "";
            try {
                response = await fetchWithTimeout(endpoint, 10_000);
            }
            catch (err) {
                initErrMsg = String(err?.message || "timeout");
            }
            if (!response || !response.ok) {
                const errorData = response ? await response.json().catch(() => ({})) : {};
                const errMsg = errorData.error?.message || initErrMsg || "";
                const isTransientOverload = !response ||
                    response.status === 503 ||
                    errMsg.includes("high demand") ||
                    errMsg.includes("overloaded") ||
                    errMsg.includes("UNAVAILABLE") ||
                    errMsg.includes("aborted") ||
                    errMsg.includes("timeout");
                if (isTransientOverload) {
                    const fallbackModels = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-latest"].filter((m) => m !== targetModel);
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
                }
                else {
                    throw new Error(errMsg || `Gemini API error status: ${response.status}`);
                }
            }
            const data = await response.json();
            const parts = data.candidates?.[0]?.content?.parts || [];
            let rawText = "";
            const nativeToolCalls = [];
            for (const part of parts) {
                if (part.text)
                    rawText += part.text;
                if (part.functionCall) {
                    nativeToolCalls.push({
                        name: part.functionCall.name,
                        arguments: part.functionCall.args || {},
                    });
                }
            }
            let json;
            if (nativeToolCalls.length > 0) {
                json = {
                    thought: "Native tool invoked",
                    action: nativeToolCalls[0].name,
                    actionInput: nativeToolCalls[0].arguments,
                };
            }
            else if (input.jsonSchema && rawText) {
                try {
                    json = JSON.parse(rawText);
                }
                catch {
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
        }
        catch (error) {
            const errMsg = String(error?.message || "");
            if (errMsg.includes("exceeded your current quota") ||
                errMsg.includes("Quota exceeded") ||
                errMsg.includes("status: 429")) {
                // Cooldown quota-exhausted provider for 3 minutes so chat turns don't wait on failing HTTP calls
                CentralGeminiProvider.cooldownUntil = Date.now() + 3 * 60_000;
            }
            else if (errMsg.includes("API key not valid") || errMsg.includes("status: 401") || errMsg.includes("status: 403")) {
                CentralGeminiProvider.cooldownUntil = Date.now() + 10 * 60_000;
            }
            console.error("[GEMINI_PROVIDER_ERROR]", errMsg || error);
            throw new types_1.AIPlatformError("GENERATION_FAILED", error.message || "Gemini generation failed", 502, error);
        }
    }
    /**
     * True token-level streaming via Gemini `streamGenerateContent?alt=sse`.
     */
    async generateTextStream(model, input, onToken) {
        if (input.tools && input.tools.length > 0) {
            const res = await this.generateText(model, input);
            if (res.text)
                onToken(res.text);
            return res;
        }
        const startTime = Date.now();
        const apiKey = await this.getApiKey();
        let targetModel = model.id || "gemini-3.8-flash";
        if (targetModel === "gemini-2.0-flash" ||
            targetModel === "gemini-2.5-flash" ||
            targetModel === "gemini-1.5-pro") {
            targetModel = "gemini-3.8-flash";
        }
        else if (targetModel === "gemini-1.5-flash") {
            targetModel = "gemini-3.5-flash-lite";
        }
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:streamGenerateContent?alt=sse`;
        const contents = [];
        if (input.conversationHistory?.length) {
            for (const msg of input.conversationHistory) {
                contents.push({
                    role: msg.role === "assistant" ? "model" : "user",
                    parts: [{ text: msg.content }],
                });
            }
        }
        contents.push({ role: "user", parts: [{ text: input.prompt }] });
        const requestBody = {
            contents,
            systemInstruction: input.systemPrompt ? { parts: [{ text: input.systemPrompt }] } : undefined,
            generationConfig: {
                temperature: input.temperature ?? 0.7,
                maxOutputTokens: input.maxTokens ?? 2048,
            },
        };
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 20_000);
        try {
            const res = await fetch(endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey,
                },
                signal: ctrl.signal,
                body: JSON.stringify(requestBody),
            });
            if (!res.ok || !res.body) {
                const errText = await res.text().catch(() => `HTTP ${res.status}`);
                if (res.status === 429)
                    CentralGeminiProvider.cooldownUntil = Date.now() + 3 * 60_000;
                else if (res.status === 401 || res.status === 403)
                    CentralGeminiProvider.cooldownUntil = Date.now() + 10 * 60_000;
                throw new Error(`Gemini streaming failed (${res.status}): ${errText.slice(0, 180)}`);
            }
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let rawText = "";
            let promptTokens = Math.ceil(input.prompt.length / 4);
            let completionTokens = 0;
            while (true) {
                const { value, done } = await reader.read();
                if (done)
                    break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() || "";
                for (const rawLine of lines) {
                    const line = rawLine.trim();
                    if (!line.startsWith("data:"))
                        continue;
                    const jsonStr = line.slice(5).trim();
                    if (!jsonStr || jsonStr === "[DONE]")
                        continue;
                    try {
                        const parsed = JSON.parse(jsonStr);
                        const parts = parsed?.candidates?.[0]?.content?.parts;
                        if (Array.isArray(parts)) {
                            for (const part of parts) {
                                if (typeof part?.text === "string" && part.text.length > 0) {
                                    rawText += part.text;
                                    onToken(part.text);
                                }
                            }
                        }
                        if (parsed?.usageMetadata) {
                            promptTokens = parsed.usageMetadata.promptTokenCount ?? promptTokens;
                            completionTokens = parsed.usageMetadata.candidatesTokenCount ?? completionTokens;
                        }
                    }
                    catch {
                        // ignore partial SSE JSON frames
                    }
                }
            }
            if (!completionTokens)
                completionTokens = Math.ceil(rawText.length / 4);
            const totalTokens = promptTokens + completionTokens;
            const inputCost = (promptTokens / 1000) * model.inputCreditCost;
            const outputCost = (completionTokens / 1000) * model.outputCreditCost;
            const creditsConsumed = Math.max(model.minimumCredits, Math.ceil(inputCost + outputCost));
            return {
                text: rawText,
                model: targetModel,
                provider: "GEMINI",
                promptTokens,
                completionTokens,
                totalTokens,
                creditsConsumed,
                executionTimeMs: Date.now() - startTime,
            };
        }
        catch (error) {
            throw new types_1.AIPlatformError("GENERATION_FAILED", error.message || "Gemini streaming failed", 502, error);
        }
        finally {
            clearTimeout(timer);
        }
    }
}
exports.CentralGeminiProvider = CentralGeminiProvider;
exports.centralGeminiProvider = new CentralGeminiProvider();
