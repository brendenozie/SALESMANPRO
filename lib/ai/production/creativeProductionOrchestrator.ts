/**
 * lib/ai/production/creativeProductionOrchestrator.ts
 *
 * Master Creative Production Orchestrator for SalesmanPro & Ghuba.
 * Coordinates multi-deliverable commercial packages from a single natural-language brief:
 * 1. Intent & Context Discovery (Retrieves store facts & brand memory)
 * 2. Creative Concept Generation (Develops 2-3 genuinely distinct directions)
 * 3. Multi-Deliverable Production (Marketplace, Social, WhatsApp, Video Storyboard, Graphics)
 * 4. Dedicated Quality Assurance Engine & Critic Evaluation (0-100 scoring & correction)
 * 5. Complete Package Assembly with Approval & Publishing controls
 */

import { aiService } from "@/lib/ai/aiService";
import { AIExecutionContext, AIPlatformError } from "@/lib/ai/types";
import { brandMemoryService, BrandProfile } from "../brand/brandMemoryService";
import { qaEngine } from "../qa/qualityAssuranceEngine";
import { QAEvaluationResult } from "../qa/types";
import { videoProductionService, VideoProductionPlan } from "./videoProductionService";
import { creditLedger } from "@/lib/ai/creditLedger";
import { PromptGuard } from "../promptGuard";
import prisma from "@/server/db/prismadb";

export interface CreativeConcept {
  id: string;
  name: string;
  angle: "DIRECT_VALUE" | "LIFESTYLE_ASPIRATIONAL" | "URGENCY_COMMERCIAL";
  headline: string;
  hook: string;
  visualMood: string;
  targetAudienceFocus: string;
  coreMessage: string;
  estimatedCreditCost: number;
}

export interface MultiDeliverablePackage {
  packageId: string;
  companyId: string;
  userRequest: string;
  chosenConcept?: CreativeConcept;
  brandProfile: BrandProfile;
  deliverables: {
    marketplaceListing?: {
      title: string;
      highlightSummary: string;
      detailedDescription: string;
      bulletPoints: string[];
      specifications?: Record<string, string>;
      category: string;
      keywords: string[];
      buyerFaq: Array<{ question: string; answer: string }>;
      callToAction: string;
      qaEvaluation: QAEvaluationResult;
      status: "READY_FOR_REVIEW" | "APPROVED" | "PUBLISHED";
    };
    socialMediaCampaign?: {
      campaignTheme: string;
      targetAudience: string;
      platforms: {
        facebook: { copy: string; headline: string; cta: string };
        instagram: { caption: string; hashtags: string[]; visualDescription: string };
        tiktok: { hook: string; audioRecommendation: string; scriptSnippet: string };
      };
      publishingSchedule: Array<{ day: string; platform: string; contentFocus: string }>;
      qaEvaluation: QAEvaluationResult;
      status: "READY_FOR_REVIEW" | "APPROVED" | "PUBLISHED";
    };
    whatsAppBroadcast?: {
      broadcastText: string;
      suggestedQuickReplies: string[];
      callToActionUrl?: string;
      qaEvaluation: QAEvaluationResult;
      status: "READY_FOR_REVIEW" | "APPROVED" | "PUBLISHED";
    };
    promotionalVideoPlan?: VideoProductionPlan & {
      qaEvaluation: QAEvaluationResult;
    };
    promotionalGraphicConcepts?: Array<{
      assetType: "PRODUCT_MOCKUP" | "LIFESTYLE_BANNER" | "STORY_FRAME";
      prompt: string;
      aspectRatio: "1:1" | "9:16" | "16:9";
      overlayText: string;
      brandColorPalette: string[];
    }>;
  };
  overallQualityScore: number;
  allDeliberablesApproved: boolean;
  totalCreditsConsumed: number;
  createdAt: string;
}

export class CreativeProductionOrchestrator {
  /**
   * Stage 3: Generates 2-3 distinct creative concepts before expensive generation.
   */
  public async generateCreativeConcepts(
    request: string,
    context: AIExecutionContext,
    productId?: string
  ): Promise<CreativeConcept[]> {
    const brand = await brandMemoryService.getBrandProfile(context.companyId);

    let productInfo = "";
    if (productId && /^[0-9a-fA-F]{24}$/.test(productId)) {
      const product = await prisma.product.findFirst({ where: { id: productId, companyId: context.companyId } }).catch(() => null);
      if (product) {
        productInfo = `Product: "${product.name}", Price: ${product.sellingPrice}, Desc: "${product.description || ""}"`;
      }
    }

    const systemPrompt = PromptGuard.buildFactuallyGroundedSystemPrompt(
      `You are an Executive Creative Director at a premier global brand and commerce agency.
Given a commercial brief, propose 3 genuinely distinct, creative angles.
Concept 1: Direct Value & Functional Superiority (Focus on quality, utility, verified specs).
Concept 2: Aspirational & Lifestyle Storytelling (Focus on emotion, status, belonging).
Concept 3: Limited Edition & High-Urgency Offer (Focus on momentum, seasonal drop, reward).`,
      {
        companyName: brand.brandName,
        verifiedFacts: productInfo ? { productInfo } : undefined,
      }
    );

    const userPrompt = `Develop 3 creative concepts for this request: "${request}".
Brand: "${brand.brandName}", Tone: "${brand.toneOfVoice}".

Return strictly valid JSON with key "concepts" as an array of 3 objects with:
- "id": ("concept-1", "concept-2", "concept-3")
- "name": (creative title)
- "angle": ("DIRECT_VALUE" | "LIFESTYLE_ASPIRATIONAL" | "URGENCY_COMMERCIAL")
- "headline": (catchy commercial headline)
- "hook": (3-second hook for social & video)
- "visualMood": (lighting, aesthetic, color palette description)
- "targetAudienceFocus": (specific buyer sub-segment)
- "coreMessage": (single compelling reason to buy)`;

    const result = await aiService.generateText(
      {
        prompt: userPrompt,
        systemPrompt,
        jsonSchema: true,
        temperature: 0.8,
      },
      {
        ...context,
        feature: "creative_concept_selection",
        actionId: "CREATIVE_CONCEPT_SELECTION",
        routingModeOverride: "BALANCED",
      }
    );

    const parsed = result.json || JSON.parse(result.text.replace(/```json\n?|\n?```/g, "").trim());
    const rawConcepts: any[] = Array.isArray(parsed.concepts) ? parsed.concepts : [];

    return rawConcepts.map((c, i) => ({
      id: c.id || `concept-${i + 1}`,
      name: c.name || `Creative Direction ${i + 1}`,
      angle: c.angle || (i === 0 ? "DIRECT_VALUE" : i === 1 ? "LIFESTYLE_ASPIRATIONAL" : "URGENCY_COMMERCIAL"),
      headline: c.headline || "Elevate Your Everyday Standard",
      hook: c.hook || "Experience the difference firsthand.",
      visualMood: c.visualMood || "Crisp clean studio lighting with warm accents",
      targetAudienceFocus: c.targetAudienceFocus || brand.targetAudience,
      coreMessage: c.coreMessage || "Premium craftsmanship delivered direct to you.",
      estimatedCreditCost: 15,
    }));
  }

  /**
   * Stage 4-6: Executes the complete Multi-Deliverable Production pipeline.
   */
  public async producePackage(params: {
    userRequest: string;
    chosenConcept?: CreativeConcept;
    productId?: string;
    includeVideoStoryboard?: boolean;
    includeSocialCampaign?: boolean;
    includeWhatsApp?: boolean;
    includeMarketplaceListing?: boolean;
  }, context: AIExecutionContext): Promise<MultiDeliverablePackage> {
    const { companyId, userId } = context;
    if (!companyId) {
      throw new AIPlatformError("TENANT_NOT_FOUND", "Company tenant ID is required", 400);
    }

    const brand = await brandMemoryService.getBrandProfile(companyId);

    let verifiedProductRecord: any = null;
    if (params.productId && /^[0-9a-fA-F]{24}$/.test(params.productId)) {
      verifiedProductRecord = await prisma.product.findUnique({
        where: { id: params.productId },
      }).catch(() => null);
    }

    const verifiedFacts = {
      companyId,
      companyName: brand.brandName,
      productName: verifiedProductRecord?.name,
      price: verifiedProductRecord?.sellingPrice,
      currency: "KES",
      category: verifiedProductRecord?.category,
      brandColors: [brand.primaryColor || "#3B82F6", brand.secondaryColor || "#1E40AF"],
      brandTone: brand.toneOfVoice,
    };

    // Calculate bundle credit estimate and reserve
    const estimatedCredits = 12.0;
    const reservation = await creditLedger.reserveCredits({
      companyId,
      userId,
      amount: estimatedCredits,
      description: `Comprehensive AI Creative Production Package (${brand.brandName})`,
      idempotencyKey: context.idempotencyKey ? `pkg_${context.idempotencyKey}` : undefined,
    });

    const internalContext: AIExecutionContext = {
      ...context,
      skipCreditAccounting: true,
    };

    try {
      const deliverables: MultiDeliverablePackage["deliverables"] = {};
      let totalScoreSum = 0;
      let scoreCount = 0;

      // 1. MARKETPLACE LISTING GENERATION & QA
      if (params.includeMarketplaceListing !== false) {
        const listingPrompt = `Generate a complete, high-converting eCommerce and Ghuba marketplace listing for:
Request: "${params.userRequest}"
${params.chosenConcept ? `Creative Direction: "${params.chosenConcept.name}" (${params.chosenConcept.headline})` : ""}
${verifiedProductRecord ? `Verified Product: "${verifiedProductRecord.name}", Price: ${verifiedProductRecord.sellingPrice}, Desc: "${verifiedProductRecord.description || ""}"` : ""}

Return strictly valid JSON with:
- "title": (High CTR title, 60-80 chars)
- "highlightSummary": (2-sentence mobile card hook)
- "detailedDescription": (Complete listing description with rich formatting)
- "bulletPoints": (5 bullet points covering features, build, and warranty)
- "category": (Accurate marketplace category)
- "keywords": (8-10 marketplace search tags)
- "buyerFaq": (3 buyer questions and helpful answers)
- "callToAction": (Persuasive purchase instruction)`;

        const listingRes = await aiService.generateText(
          {
            prompt: listingPrompt,
            systemPrompt: PromptGuard.buildFactuallyGroundedSystemPrompt(
              "You are the Master Marketplace Merchandiser for SalesmanPro and Ghuba.",
              { companyName: brand.brandName, verifiedFacts }
            ),
            jsonSchema: true,
            temperature: 0.6,
          },
          { ...internalContext, feature: "production_marketplace_listing" }
        );

        const listingContent = listingRes.json || JSON.parse(listingRes.text.replace(/```json\n?|\n?```/g, "").trim());

        // QA Audit
        let listingQA = await qaEngine.evaluateDeliverable(
          {
            deliverableType: "MARKETPLACE_LISTING",
            userRequest: params.userRequest,
            generatedContent: listingContent,
            verifiedFacts,
          },
          internalContext
        );

        // Automated bounded correction if score < 85
        let finalListingContent = listingContent;
        if (!listingQA.accepted) {
          const corrected = await qaEngine.attemptCorrection(
            {
              deliverableType: "MARKETPLACE_LISTING",
              userRequest: params.userRequest,
              generatedContent: listingContent,
              verifiedFacts,
            },
            listingQA,
            internalContext
          );
          finalListingContent = corrected.correctedContent;
          listingQA = corrected.finalEvaluation;
        }

        deliverables.marketplaceListing = {
          title: finalListingContent.title || "Premium Commercial Product",
          highlightSummary: finalListingContent.highlightSummary || "Superior quality and performance designed for everyday reliability.",
          detailedDescription: finalListingContent.detailedDescription || finalListingContent.description || "",
          bulletPoints: finalListingContent.bulletPoints || finalListingContent.keyHighlights || [],
          specifications: finalListingContent.specifications,
          category: finalListingContent.category || "General Retail",
          keywords: finalListingContent.keywords || finalListingContent.tags || [],
          buyerFaq: finalListingContent.buyerFaq || [],
          callToAction: finalListingContent.callToAction || "Order Now for Swift Delivery",
          qaEvaluation: listingQA,
          status: "READY_FOR_REVIEW",
        };

        totalScoreSum += listingQA.overallScore;
        scoreCount++;
      }

      // 2. SOCIAL MEDIA CAMPAIGN GENERATION & QA
      if (params.includeSocialCampaign !== false) {
        const socialPrompt = `Generate an integrated social media campaign adapted specifically for each platform:
Request: "${params.userRequest}"
Concept: "${params.chosenConcept?.name || "Direct Value"}" - "${params.chosenConcept?.headline || ""}"
Brand: "${brand.brandName}"

Return strictly valid JSON with:
- "campaignTheme": (string)
- "targetAudience": (string)
- "platforms": {
    "facebook": { "headline": "string", "copy": "string", "cta": "string" },
    "instagram": { "caption": "string with emojis and hashtags", "hashtags": ["string"], "visualDescription": "string" },
    "tiktok": { "hook": "string", "audioRecommendation": "string", "scriptSnippet": "string" }
  },
- "publishingSchedule": [
    { "day": "Day 1", "platform": "Instagram", "contentFocus": "Product Launch Reel" },
    { "day": "Day 3", "platform": "Facebook", "contentFocus": "Customer Value & Features" },
    { "day": "Day 5", "platform": "TikTok", "contentFocus": "Behind the scenes / Unboxing" }
  ]`;

        const socialRes = await aiService.generateText(
          {
            prompt: socialPrompt,
            systemPrompt: PromptGuard.buildFactuallyGroundedSystemPrompt(
              "You are a Senior Social Media Strategist and Growth Director.",
              { companyName: brand.brandName, verifiedFacts }
            ),
            jsonSchema: true,
            temperature: 0.7,
          },
          { ...internalContext, feature: "production_social_campaign" }
        );

        const socialContent = socialRes.json || JSON.parse(socialRes.text.replace(/```json\n?|\n?```/g, "").trim());

        const socialQA = await qaEngine.evaluateDeliverable(
          {
            deliverableType: "MARKETING_CAMPAIGN",
            userRequest: params.userRequest,
            generatedContent: socialContent,
            verifiedFacts,
          },
          internalContext
        );

        deliverables.socialMediaCampaign = {
          campaignTheme: socialContent.campaignTheme || "Authentic Excellence",
          targetAudience: socialContent.targetAudience || brand.targetAudience,
          platforms: socialContent.platforms || {
            facebook: { headline: "Discover Exceptional Craft", copy: "Upgrade your standard today.", cta: "Shop Now" },
            instagram: { caption: "Designed for those who appreciate true quality.", hashtags: ["#ShopSmart", "#QualityFirst"], visualDescription: "Clean product showcase" },
            tiktok: { hook: "Stop scrolling if you need dependable quality.", audioRecommendation: "Trending Ambient Chill", scriptSnippet: "Check this out..." },
          },
          publishingSchedule: socialContent.publishingSchedule || [],
          qaEvaluation: socialQA,
          status: "READY_FOR_REVIEW",
        };

        totalScoreSum += socialQA.overallScore;
        scoreCount++;
      }

      // 3. WHATSAPP CONVERSATIONAL BROADCAST GENERATION
      if (params.includeWhatsApp !== false) {
        const waPrompt = `Generate a high-converting WhatsApp business message for:
Request: "${params.userRequest}"
Brand: "${brand.brandName}"
Phone: "${brand.whatsappContact || "Our Store WhatsApp"}"
${verifiedProductRecord ? `Item: "${verifiedProductRecord.name}", Price: ${verifiedProductRecord.sellingPrice}` : ""}

Requirements:
- Warm, polite, conversational tone.
- Friendly greeting and clear value proposition.
- Bulleted key highlights.
- Clear action options for customer to reply with.
- Valid JSON with keys: "broadcastText", "suggestedQuickReplies", "callToActionUrl"`;

        const waRes = await aiService.generateText(
          {
            prompt: waPrompt,
            systemPrompt: PromptGuard.buildFactuallyGroundedSystemPrompt(
              "You are a WhatsApp Business Concierge and Direct Sales Copywriter.",
              { companyName: brand.brandName, verifiedFacts }
            ),
            jsonSchema: true,
            temperature: 0.6,
          },
          { ...internalContext, feature: "production_whatsapp_broadcast" }
        );

        const waContent = waRes.json || JSON.parse(waRes.text.replace(/```json\n?|\n?```/g, "").trim());

        const waQA = await qaEngine.evaluateDeliverable(
          {
            deliverableType: "GENERAL_CREATIVE",
            userRequest: params.userRequest,
            generatedContent: waContent,
            verifiedFacts,
          },
          internalContext
        );

        deliverables.whatsAppBroadcast = {
          broadcastText: waContent.broadcastText || `Hello! We're excited to introduce our latest collection at ${brand.brandName}. Reply to place an order or inquire about availability!`,
          suggestedQuickReplies: waContent.suggestedQuickReplies || ["View Price & Details", "Place an Order", "Talk to Sales"],
          callToActionUrl: waContent.callToActionUrl,
          qaEvaluation: waQA,
          status: "READY_FOR_REVIEW",
        };

        totalScoreSum += waQA.overallScore;
        scoreCount++;
      }

      // 4. PROMOTIONAL VIDEO STORYBOARD PRODUCTION
      if (params.includeVideoStoryboard !== false) {
        const videoPlan = await videoProductionService.planVideoProduction(
          {
            userPrompt: params.userRequest,
            productId: params.productId,
            aspectRatio: "9:16",
            targetDuration: 15,
            creativeDirection: params.chosenConcept?.name,
          },
          internalContext
        );

        const videoQA = await qaEngine.evaluateDeliverable(
          {
            deliverableType: "PROMOTIONAL_VIDEO",
            userRequest: params.userRequest,
            generatedContent: videoPlan as any,
            verifiedFacts,
          },
          internalContext
        );

        deliverables.promotionalVideoPlan = {
          ...videoPlan,
          qaEvaluation: videoQA,
        };

        totalScoreSum += videoQA.overallScore;
        scoreCount++;
      }

      // 5. PROMOTIONAL GRAPHIC PROMPTS
      deliverables.promotionalGraphicConcepts = [
        {
          assetType: "PRODUCT_MOCKUP",
          prompt: `Professional commercial studio product photography of ${verifiedProductRecord?.name || params.userRequest}, isolated clean white background, soft reflection, 8k resolution, crisp edge detail.`,
          aspectRatio: "1:1",
          overlayText: `${brand.brandName} - Verified Quality`,
          brandColorPalette: [brand.primaryColor || "#3B82F6", brand.accentColor || "#F59E0B"],
        },
        {
          assetType: "LIFESTYLE_BANNER",
          prompt: `Modern lifestyle commercial setting showing ${verifiedProductRecord?.name || params.userRequest} in everyday use, warm natural morning window light, high-end interior, cinematic depth of field.`,
          aspectRatio: "16:9",
          overlayText: params.chosenConcept?.headline || "Designed for Modern Living",
          brandColorPalette: [brand.primaryColor || "#3B82F6", brand.secondaryColor || "#1E40AF"],
        },
        {
          assetType: "STORY_FRAME",
          prompt: `Vertical mobile advertisement poster for ${verifiedProductRecord?.name || params.userRequest}, bold typography area, dynamic angle, vibrant color accents, premium editorial look.`,
          aspectRatio: "9:16",
          overlayText: params.chosenConcept?.hook || "Tap to Order Online",
          brandColorPalette: [brand.primaryColor || "#3B82F6", brand.accentColor || "#F59E0B"],
        },
      ];

      const overallQualityScore = scoreCount > 0 ? Math.round(totalScoreSum / scoreCount) : 90;

      // Finalize credit ledger charge for the production package
      const actualCredits = 10.0;
      await creditLedger.finalizeCharge({
        companyId,
        userId,
        reservedAmount: estimatedCredits,
        actualAmount: actualCredits,
        reservationId: reservation?.reservationId,
        description: `Completed AI Multi-Deliverable Production Package (${brand.brandName})`,
        usageData: {
          capability: "PRODUCT_CONTENT",
          provider: "PLATFORM_ORCHESTRATOR",
          model: "creative-production-suite-v1",
          inputUnits: scoreCount,
          outputUnits: scoreCount,
          source: "WEB",
          feature: "multi_deliverable_production",
          metadata: {
            overallQualityScore,
            deliverableCount: scoreCount,
            conceptUsed: params.chosenConcept?.name,
          },
        },
      });

      return {
        packageId: `pkg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        companyId,
        userRequest: params.userRequest,
        chosenConcept: params.chosenConcept,
        brandProfile: brand,
        deliverables,
        overallQualityScore,
        allDeliberablesApproved: false,
        totalCreditsConsumed: actualCredits,
        createdAt: new Date().toISOString(),
      };
    } catch (error: any) {
      await creditLedger
        .refundCredits({
          companyId,
          userId,
          amount: estimatedCredits,
          reservationId: reservation?.reservationId,
          idempotencyKey: reservation?.reservationId ? `refund_${reservation.reservationId}` : undefined,
          description: `Refund for failed Creative Production Package: ${error?.message || "Unknown error"}`,
        })
        .catch(() => { });
      throw error;
    }
  }
}

export const creativeProductionOrchestrator = new CreativeProductionOrchestrator();
