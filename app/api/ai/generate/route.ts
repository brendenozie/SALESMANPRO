import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/generate/route.ts
 *
 * POST /api/ai/generate
 * Unified AI Generation Endpoint.
 * Supports section-scoped store onboarding & editing assistance with strict
 * Zod output normalization, first-store onboarding support, and deterministic
 * non-AI fallback when AI providers are unavailable.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { aiService } from "@/lib/ai/aiService";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";
import {
  buildDeterministicSectionFallback,
  normalizeAiSectionOutput,
  SUPPORTED_AI_SECTIONS,
} from "@/lib/stores/ai-section-normalizer";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();

export async function POST(req: Request) {
  const _clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (
    !rateLimit(
      `rl:ai:${_clientIp}`,
      TIER_LIMITS.standard.limit,
      TIER_LIMITS.standard.windowMs
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Too many requests. Please slow down." },
      { status: 429 }
    );
  }

  try {
    const auth = await resolveAIAuth(req);

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    let {
      prompt,
      systemPrompt,
      model,
      modelId = model,
      temperature = 0.7,
      maxTokens = 1500,
      jsonSchema,
      conversationHistory,
      feature = "legacy_generate",
      idempotencyKey,
      section,
      name,
      category,
      variant,
      currentDescription,
      contactEmail,
      tone = "professional",
    } = body;

    const isSafeOnboardingSection =
      typeof section === "string" && SUPPORTED_AI_SECTIONS.has(section);

    // Non-section raw prompt generation requires an existing store & AI Studio plan.
    // Section-scoped onboarding assistance is allowed for first-time store creators.
    if (
      auth.isFirstStore ||
      auth.companyId === "first_store_onboarding" ||
      !/^[0-9a-fA-F]{24}$/.test(auth.companyId)
    ) {
      if (!isSafeOnboardingSection) {
        return NextResponse.json(
          {
            success: false,
            error: "Please create or select a store before using AI generation.",
          },
          { status: 403 }
        );
      }
    } else {
      // --- Subscription Plan Enforcement: AI Studio Feature Gate ---
      const aiCheck = await enforceAiStudioAccess(auth.companyId);
      if (!aiCheck.allowed) {
        return NextResponse.json(
          {
            success: false,
            error: aiCheck.message,
            upgradeRequired: aiCheck.upgradeRequired,
          },
          { status: 403 }
        );
      }
    }

    // Handle section-based store creation & editing copilot calls from CreateStoreForm
    if (!prompt && section) {
      feature = `store_create_${section}`;
      jsonSchema = true;
      const toneGuidance: Record<string, string> = {
        professional: "Use a clear, trustworthy, modern business tone.",
        luxury: "Use an elevated, refined, premium editorial tone.",
        friendly: "Use a warm, approachable, conversational tone.",
        local_kenyan: "Use an authentic, welcoming Kenyan/East African business tone (mentioning M-Pesa/local convenience naturally where appropriate).",
      };
      const resolvedToneInstruction =
        toneGuidance[String(tone || "professional").toLowerCase()] ||
        toneGuidance.professional;
      systemPrompt = `You are SalesmanPro's Business Onboarding Architect. ${resolvedToneInstruction} Generate accurate, tailored store content strictly for the requested section. Do not invent fake addresses, phone numbers, or unrelated business details. Return strictly valid JSON with no markdown wrapping.`;

      const storeName = name?.trim() || "this business";
      const storeCat = category?.trim() || "Retail";
      const storeVariant = variant?.trim() ? ` (${variant.trim()})` : "";
      const currDesc = currentDescription?.trim() || "";

      if (section === "basic") {
        prompt = `Generate a concise brand tagline (under 12 words, plain text without markdown asterisks) and a professional business description (2 concise paragraphs, plain text) for "${storeName}" in the "${storeCat}${storeVariant}" industry. ${currDesc ? `Existing context to preserve and refine: ${currDesc}` : ""}\nReturn JSON with exact keys: {"tagline": "...", "description": "..."}`;
      } else if (section === "seo") {
        prompt = `Generate practical SEO metadata for "${storeName}" in the "${storeCat}${storeVariant}" industry. ${currDesc ? `Business description: ${currDesc}` : ""}\nReturn JSON with exact keys: {"title": "...", "description": "...", "keywords": ["...", "..."]}`;
      } else if (section === "pricing") {
        prompt = `Generate 3 realistic pricing tiers for "${storeName}" in the "${storeCat}${storeVariant}" industry. Return JSON with exact key: {"pricingTiers": [{"name": "Standard", "price": 1500, "description": "...", "features": ["..."], "duration": "monthly"}]}`;
      } else if (section === "marketing") {
        prompt = `Generate 2 marketing hero slides and 2 promotional offers for "${storeName}" in "${storeCat}${storeVariant}".\nReturn JSON with exact keys: {"heroSlides": [{"headline": "...", "subline": "...", "ctaText": "..."}], "promotions": [{"title": "...", "description": "..."}]}`;
      } else if (section === "faqs") {
        prompt = `Generate 4 frequently asked questions with clear, helpful answers for "${storeName}" in "${storeCat}${storeVariant}".\nReturn JSON with exact key: {"faqs": [{"question": "...", "answer": "..."}]}`;
      } else if (section === "policies") {
        prompt = `Draft concise, editable policy templates for "${storeName}" in "${storeCat}${storeVariant}". Return JSON with exact key: {"policies": [{"type": "TERMS", "title": "Terms & Conditions", "content": "..."}]}`;
      } else {
        prompt = `Generate store content for "${storeName}" in "${storeCat}" for section ${section}.\nReturn JSON format.`;
      }
    }

    if (!prompt) {
      return NextResponse.json(
        { success: false, error: "Prompt is required" },
        { status: 400 }
      );
    }

    let actionId = body.actionId;
    if (!actionId && section) {
      if (section === "seo") actionId = "PRODUCT_SEO";
      else if (section === "marketing") actionId = "MARKETING_CAMPAIGN";
      else actionId = "PRODUCT_DESCRIPTION";
    }

    let result: any = null;
    let parsedSectionData: Record<string, any> = {};
    let isFallback = false;

    const sectionCtx = {
      name,
      category,
      variant,
      currentDescription,
      contactEmail,
    };

    try {
      result = await aiService.generateText(
        {
          prompt,
          systemPrompt,
          temperature,
          maxTokens,
          jsonSchema,
          conversationHistory,
        },
        {
          companyId: auth.companyId,
          userId: auth.userId,
          source: "WEB",
          feature,
          actionId: actionId || "GENERAL_TEXT",
          idempotencyKey,
          bypassCredits: auth.isFirstStore && isSafeOnboardingSection,
        }
      );

      // Strictly validate and normalize structured section responses
      if (section) {
        try {
          const rawCandidate =
            result.json && typeof result.json === "object"
              ? result.json
              : JSON.parse(
                  (result.text || "").replace(/```json\n?|\n?```/g, "").trim()
                );
          const normalized = normalizeAiSectionOutput(section, rawCandidate);
          if (normalized) {
            parsedSectionData = normalized;
          } else {
            console.warn(
              "[SECTION_SCHEMA_WARN] AI output failed strict schema validation; using deterministic fallback"
            );
            parsedSectionData = buildDeterministicSectionFallback(
              section,
              sectionCtx
            );
            isFallback = true;
          }
        } catch (err) {
          console.warn(
            "[SECTION_JSON_PARSE_WARN] Falling back to deterministic category defaults",
            err
          );
          parsedSectionData = buildDeterministicSectionFallback(
            section,
            sectionCtx
          );
          isFallback = true;
        }
      }
    } catch (aiErr: any) {
      console.warn(
        "[AI_GENERATE_ERROR] AI service unavailable; using deterministic fallback:",
        aiErr?.message || aiErr
      );
      if (section) {
        parsedSectionData = buildDeterministicSectionFallback(
          section,
          sectionCtx
        );
        isFallback = true;
        result = {
          text: JSON.stringify(parsedSectionData),
          json: parsedSectionData,
          model: "salesmanpro-deterministic-fallback",
          provider: "PLATFORM",
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          creditsConsumed: 0,
          executionTimeMs: 5,
        };
      } else {
        throw aiErr;
      }
    }

    return NextResponse.json({
      success: true,
      isFallback,
      source: isFallback ? "FALLBACK" : "AI",
      text: result.text,
      json: isFallback ? parsedSectionData : result.json || parsedSectionData,
      ...parsedSectionData,
      data: result,
      creditsConsumed: result.creditsConsumed,
      model: result.model,
    });
  } catch (error: any) {
    console.error("[AI_GENERATE_ROUTE_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: "AI generation failed",
        code: error.code || "GENERATION_FAILED",
      },
      { status: error.statusCode || 500 }
    );
  }
}
