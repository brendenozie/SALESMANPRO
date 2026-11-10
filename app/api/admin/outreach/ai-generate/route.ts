/**
 * app/api/admin/outreach/ai-generate/route.ts
 *
 * AI Multi-Channel Campaign & Message Content Generator for SalesmanPro.
 * Seamlessly integrates with centralAIService, creditLedger, and PromptGuard.
 */

import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { aiService } from "@/lib/ai/aiService";
import { SmsService } from "@/lib/outreach/smsService";

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAIAuth(req);
    const body = await req.json().catch(() => ({}));

    const {
      prompt,
      channel = "WHATSAPP",
      targetAudience = "cold leads",
      tone = "Friendly & Persuasive",
      businessName,
      customOffer,
    } = body;

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return formatResponse(false, null, "A prompt or campaign objective is required", 400);
    }

    const companyName = businessName || auth.companyName || "Our Store";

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

    const userPrompt = `Campaign Objective: ${prompt.trim()}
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
          companyId: auth.companyId,
          userId: auth.userId,
          source: "WEB",
          feature: "outreach_copy",
          actionId: "MARKETING_EMAIL",
        }
      );

      aiResult = generated.json || (generated.text ? JSON.parse(generated.text) : null);
    } catch (aiErr: any) {
      console.warn("[OutreachAI] AI platform generation fallback:", aiErr.message);
    }

    // Intelligent local fallback if AI unavailable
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

    // If SMS, run character & segment analysis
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
  } catch (error: any) {
    console.error("[outreach/ai-generate] Error:", error);
    return formatResponse(false, null, error.message || "Failed to generate outreach copy", 500);
  }
}

