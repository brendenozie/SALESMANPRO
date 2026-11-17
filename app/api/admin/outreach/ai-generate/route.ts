/**
 * app/api/admin/outreach/ai-generate/route.ts
 *
 * AI Multi-Channel Campaign & Message Content Generator for SalesmanPro.
 * Seamlessly integrates with centralAIService, creditLedger, and PromptGuard.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { aiService } from "@/lib/ai/aiService";
import { SmsService } from "@/lib/outreach/smsService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const aiGenerateSchema = z.object({
  prompt: z.string().trim().min(1, "A prompt or campaign objective is required"),
  channel: z.string().trim().optional().default("WHATSAPP"),
  targetAudience: z.string().trim().optional().default("cold leads"),
  tone: z.string().trim().optional().default("Friendly & Persuasive"),
  businessName: z.string().trim().optional(),
  customOffer: z.string().trim().optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      const userId = context.user?.id;
      if (!companyId || !userId) {
        return formatResponse(false, null, "Unauthorized", 401);
      }

      const parsed = await parseJsonBody(req, aiGenerateSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { prompt, channel, targetAudience, tone, businessName, customOffer } = parsed.data;

      let companyName = businessName;
      if (!companyName) {
        const company = await prisma.company.findUnique({
          where: { id: companyId },
          select: { name: true },
        });
        companyName = company?.name || "Our Store";
      }

      const systemPrompt = `You are the elite AI Copywriter and Communication Strategist for ${companyName} on the SALESmanPRO platform.
Your objective is to generate high-converting, personalized outreach content for the selected channel (${channel}).

CRITICAL INSTRUCTIONS:
1. Always use '{{name}}' or '{{businessName}}' placeholder for personalization.
2. Channel specific nuances:
   - For EMAIL: provide compelling subject lines (3 options), headline, badge text, clear multi-paragraph body, and CTA.
   - For WHATSAPP: write punchy, conversational copy with natural emojis and clear CTA. Include a pre-approved HSM opening and a casual follow-up option.
   - For SMS: write ultra-concise, high-impact copy strictly under 160 characters (or max 300 for 2 segments) with an opt-out mention ("Reply STOP to opt out").
3. Tone: ${tone}.
4. Target Audience: ${targetAudience}.

OUTPUT STRICT JSON ONLY:
{
  "channel": "${channel}",
  "subject": "Main email subject or headline",
  "subjectOptions": ["Option 1", "Option 2", "Option 3"],
  "headline": "Main headline or WhatsApp hook",
  "badgeText": "Optional badge text (e.g. FLASH OFFER)",
  "body": "The complete message body with {{name}}",
  "ctaLabel": "Action button text or prompt reply",
  "ctaUrl": "https://example.com/shop",
  "channelRecommendations": "Brief advice on sending time and segment targeting"
}`;

      const userPrompt = `Campaign Objective: ${prompt}
Channel: ${channel}
Target Audience: ${targetAudience}
Special Offer / Details: ${customOffer || "None"}
Company Name: ${companyName}`;

      let aiResult: any = null;

      try {
        const generated = await aiService.generateText(
          {
            prompt: userPrompt,
            systemPrompt,
            jsonSchema: true,
            temperature: 0.7,
          },
          {
            companyId,
            userId,
            source: "WEB",
            feature: "outreach_copy",
            actionId: "MARKETING_EMAIL",
          }
        );

        aiResult = generated.json || (generated.text ? JSON.parse(generated.text) : null);
      } catch (aiErr: any) {
        console.warn("[OutreachAI] AI platform generation fallback:", aiErr?.message);
      }

      if (!aiResult || !aiResult.body) {
        aiResult = {
          channel,
          subject: `Exclusive update for {{name}} from ${companyName}`,
          subjectOptions: [
            `Special invitation for {{name}}`,
            `Quick question regarding your business`,
            `New tools available for ${companyName}`,
          ],
          headline: `Hello {{name}}! 👋`,
          badgeText: "EXCLUSIVE NOTICE",
          body:
            channel === "SMS"
              ? `Hi {{name}}, discover our exclusive offers at ${companyName}. Order online today! Reply STOP to opt out.`
              : `Hello {{name}}! 👋 Hope business is moving great today. We have prepared an exclusive update tailored for your needs at ${companyName}. Would you be open to a quick 2-minute overview?`,
          ctaLabel: channel === "SMS" ? "Reply YES" : "Learn More",
          ctaUrl: `https://salesmanpro.com`,
          channelRecommendations: "Recommended dispatch during business hours (9:00 AM - 5:00 PM).",
        };
      }

      let smsAnalysis = null;
      if (channel === "SMS" || aiResult.body) {
        smsAnalysis = SmsService.analyzeMessage(aiResult.body);
      }

      return formatResponse(
        true,
        {
          content: aiResult,
          smsAnalysis,
        },
        "Outreach content generated successfully",
        200
      );
    } catch (error) {
      console.error("[outreach/ai-generate] Error:", error);
      return formatResponse(false, null, "Failed to generate outreach copy", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
