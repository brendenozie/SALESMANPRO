/**
 * lib/blog/aiEditorialService.ts
 *
 * AI-Powered Editorial Assistant for SalesmanPro.
 * Uses central AI infrastructure (aiService, enforceAiStudioAccess, creditLedger).
 * Governance rules:
 * - Requires authenticated editorial permission (USE_AI_ASSIST)
 * - Respects tenant AI Studio plan limits & credit balance
 * - Never auto-publishes; always returns draft suggestions marked aiAssisted = true
 */

import { aiService } from "@/lib/ai/aiService";
import { enforceAiStudioAccess } from "@/lib/subscriptions/enforce-limits";

export type EditorialAITask =
  | "OUTLINE"
  | "DRAFT"
  | "HEADLINES"
  | "SUMMARY"
  | "PROOFREAD"
  | "SEO_META"
  | "SOCIAL_CAPTIONS"
  | "ALT_TEXT"
  | "TRANSLATE";

export interface EditorialAIRequest {
  companyId: string;
  userId: string;
  task: EditorialAITask;
  title?: string;
  content?: string;
  topic?: string;
  targetLanguage?: string;
  tone?: string;
  modelId?: string;
}

const TASK_PROMPTS: Record<EditorialAITask, (req: EditorialAIRequest) => string> = {
  OUTLINE: (r) =>
    `Create a structured, SEO-friendly article outline with H2 and H3 headings for the topic: "${r.topic || r.title}". Tone: ${r.tone || "professional and engaging"}.`,
  DRAFT: (r) =>
    `Write a well-structured, informative article draft in clean HTML (<p>, <h2>, <h3>, <ul>, <blockquote>) for title: "${r.title || r.topic}". Tone: ${r.tone || "professional"}.`,
  HEADLINES: (r) =>
    `Suggest 5 compelling, clear, non-clickbait headlines for this article:\nTitle: ${r.title || ""}\nExcerpt/Content: ${(r.content || r.topic || "").slice(0, 1200)}`,
  SUMMARY: (r) =>
    `Write a concise 2-sentence executive summary / excerpt (under 240 characters) for:\n${(r.content || r.title || "").slice(0, 2000)}`,
  PROOFREAD: (r) =>
    `Proofread and suggest grammar, clarity, and readability improvements for the following content. Return bulleted suggestions and a revised version:\n${(r.content || "").slice(0, 4000)}`,
  SEO_META: (r) =>
    `Generate JSON with keys "metaTitle" (max 60 chars), "metaDescription" (max 155 chars), and "keywords" (array of 5-8 relevant keywords) for:\nTitle: ${r.title || ""}\nContent: ${(r.content || "").slice(0, 2000)}`,
  SOCIAL_CAPTIONS: (r) =>
    `Generate platform-adapted social media promotional captions in JSON with keys "linkedin", "x", "facebook", "instagram", "whatsapp" for:\nTitle: ${r.title || ""}\nSummary: ${(r.content || r.topic || "").slice(0, 1200)}`,
  ALT_TEXT: (r) =>
    `Write a concise, descriptive, accessible image alt text (under 125 characters) for an image associated with: "${r.title || r.topic}".`,
  TRANSLATE: (r) =>
    `Translate the following article title and content into ${r.targetLanguage || "Swahili"} while preserving HTML structure:\nTitle: ${r.title || ""}\nContent: ${(r.content || "").slice(0, 4000)}`,
};

export async function runEditorialAIAssist(req: EditorialAIRequest) {
  const gate = await enforceAiStudioAccess(req.companyId);
  if (!gate.allowed) {
    throw new Error(gate.message || "AI Studio access is not enabled for this plan");
  }

  const promptBuilder = TASK_PROMPTS[req.task];
  if (!promptBuilder) {
    throw new Error(`Unsupported editorial AI task: ${req.task}`);
  }

  const prompt = promptBuilder(req);
  const result = await aiService.generateText(
    {
      prompt,
      systemPrompt:
        "You are a senior digital publishing editor. Produce accurate, clear, accessible editorial suggestions. Never fabricate citations or statistics.",
      modelId: req.modelId,
      temperature: 0.5,
      maxTokens: 1500,
    },
    {
      companyId: req.companyId,
      userId: req.userId,
      feature: "BLOG_CMS",
      actionId: `BLOG_AI_${req.task}`,
    }
  );

  return {
    task: req.task,
    output: result.text,
    modelUsed: result.model || req.modelId || "default",
    aiAssisted: true,
    requiresHumanReview: true,
  };
}

