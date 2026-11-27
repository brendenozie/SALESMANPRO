"use strict";
/**
 * lib/crm/leadAiService.ts
 *
 * AI Lead Intelligence, Campaign Compliance Review & Interactive Lead Assistant.
 * Reuses the authoritative SalesmanPro `aiService` + `creditLedger` pipeline.
 * Grounded strictly in `VERIFIED_CAPABILITY_CATALOG` so AI NEVER hallucinates features.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeadAiService = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const aiService_1 = require("@/lib/ai/aiService");
const capabilityCatalog_1 = require("./capabilityCatalog");
const acquisitionTemplates_1 = require("./acquisitionTemplates");
const leadService_1 = require("./leadService");
class LeadAiService {
    /**
     * Analyzes a single lead, distinguishing verified facts from missing data,
     * recommending verified SalesmanPro capabilities and next best action.
     */
    static async analyzeLead(params) {
        const profile = await leadService_1.LeadService.getLeadProfile(params.leadId, params.companyId, params.crmScope);
        if (!profile)
            throw new Error("Lead not found");
        const verifiedCaps = (0, capabilityCatalog_1.getCapabilitiesForVertical)(profile.businessType);
        const capabilityContext = (0, capabilityCatalog_1.buildVerifiedCapabilityPromptContext)(profile.businessType);
        const verifiedFacts = [
            profile.businessName || profile.name ? `Name: ${profile.businessName || profile.name}` : null,
            profile.email ? `Email: ${profile.email} (valid: ${profile.computedScore.emailValid})` : "Email: missing",
            profile.phone ? `Phone: ${profile.phone}` : "Phone: missing",
            profile.businessType ? `Business Category: ${profile.businessType}` : "Business Category: UNKNOWN",
            profile.city || profile.location ? `Location: ${profile.city || profile.location}` : "Location: UNKNOWN",
            profile.website ? `Website: ${profile.website}` : "Website: UNKNOWN",
            `Stage: ${profile.stage}`,
            `Score: ${profile.computedScore.score}/100 (${profile.computedScore.tier})`,
            `Activities: ${profile.activities.length}, Messages sent: ${profile.outreachLogs.length}`,
        ]
            .filter(Boolean)
            .join("\n");
        const systemPrompt = `You are the SalesmanPro CRM Lead Intelligence Agent.
STRICT RULES:
1. Distinguish clearly between VERIFIED facts from the record and UNKNOWN/missing data. Never invent business details, revenue, or problems.
2. Only recommend SalesmanPro features listed in the Verified Capabilities below.
3. Keep recommendations practical, concise, and conversion-focused.

${capabilityContext}

OUTPUT STRICT JSON ONLY:
{
  "summary": "2-3 sentence factual summary of this lead and current pipeline position",
  "verifiedFacts": ["fact 1", "fact 2"],
  "missingInformation": ["missing field 1", "missing field 2"],
  "recommendedSegment": "e.g. Retail & Ecommerce or General SME (Needs Qualification)",
  "recommendedFeatures": ["Feature 1", "Feature 2", "Feature 3"],
  "nextBestAction": "Specific, actionable next step for the sales rep",
  "recommendedFollowUpDays": 3,
  "recommendedChannel": "EMAIL"
}`;
        let parsed = null;
        try {
            const res = await aiService_1.aiService.generateText({
                prompt: `Analyze this ${params.crmScope} CRM lead:\n${verifiedFacts}`,
                systemPrompt,
                jsonSchema: true,
                temperature: 0.3,
            }, {
                companyId: params.companyId,
                userId: params.userId,
                source: "WEB",
                feature: "crm_lead_intelligence",
                actionId: "CRM_LEAD_ANALYSIS",
            });
            parsed = res.json || (res.text ? JSON.parse(res.text) : null);
        }
        catch (err) {
            console.warn("[LeadAiService] AI analysis fallback:", err?.message);
        }
        if (!parsed || !parsed.summary) {
            const segment = (0, acquisitionTemplates_1.getSegmentUseCaseCopy)(profile.businessType);
            const missing = [];
            if (!profile.businessType)
                missing.push("Business category");
            if (!profile.city && !profile.location)
                missing.push("City / location");
            if (!profile.website)
                missing.push("Website URL");
            parsed = {
                summary: `${profile.businessName || profile.name || "Prospect"} is currently at stage "${profile.stage}" with a score of ${profile.computedScore.score}/100. Contact details are ${profile.computedScore.emailValid ? "email-verified" : "incomplete"}.`,
                verifiedFacts: [
                    profile.email ? `Email: ${profile.email}` : "No email on file",
                    profile.phone ? `Phone: ${profile.phone}` : "No phone on file",
                    profile.businessType ? `Category: ${profile.businessType}` : "Category unverified",
                ],
                missingInformation: missing,
                recommendedSegment: profile.businessType || "General Growing Business (Needs Qualification)",
                recommendedFeatures: verifiedCaps.slice(0, 3).map((c) => c.name),
                nextBestAction: profile.outreachLogs.length === 0
                    ? "Send introductory Email 1 highlighting core website, POS, and M-Pesa capabilities."
                    : "Follow up on previous outreach and invite lead to explore a workspace setup.",
                recommendedFollowUpDays: 3,
                recommendedChannel: profile.computedScore.emailValid ? "EMAIL" : "WHATSAPP",
                fallbackUsed: true,
            };
        }
        // Persist AI summary & recommendations onto Lead
        await prismadb_1.default.lead.update({
            where: { id: profile.id },
            data: {
                aiSummary: String(parsed.summary).slice(0, 1000),
                aiRecommendedFeatures: Array.isArray(parsed.recommendedFeatures)
                    ? parsed.recommendedFeatures.slice(0, 6).map(String)
                    : [],
                aiNextAction: String(parsed.nextBestAction || "").slice(0, 500),
                aiLastAnalyzedAt: new Date(),
            },
        });
        await leadService_1.LeadService.logActivity({
            companyId: params.companyId,
            leadId: profile.id,
            crmScope: params.crmScope,
            type: "AI_ANALYZED",
            title: "AI Lead Intelligence Updated",
            description: parsed.nextBestAction,
            channel: "INTERNAL",
            actorUserId: params.userId,
        });
        return parsed;
    }
    /**
     * Drafts a personalized email or reply for a specific lead grounded in verified capabilities.
     */
    static async draftLeadEmail(params) {
        const profile = await leadService_1.LeadService.getLeadProfile(params.leadId, params.companyId, params.crmScope);
        if (!profile)
            throw new Error("Lead not found");
        const firstName = (0, acquisitionTemplates_1.extractSafeFirstName)(profile.contactName || profile.name);
        const capabilityContext = (0, capabilityCatalog_1.buildVerifiedCapabilityPromptContext)(profile.businessType);
        const segment = (0, acquisitionTemplates_1.getSegmentUseCaseCopy)(profile.businessType);
        const recentContext = profile.outreachLogs
            .slice(0, 3)
            .map((m) => `[${m.direction} ${m.channel}] ${m.contentSubject || ""}: ${m.contentBody.slice(0, 140)}`)
            .join("\n");
        const systemPrompt = `You are a professional SalesmanPro acquisition specialist writing a 1-to-1 email.
TONE: Human, respectful, conversational, Kenyan/East African & international business context. Never robotic, never hypey, never pushy.
RULES:
- Do NOT say "I researched your business" or invent facts about the recipient.
- If business category is unknown, keep the email naturally broad and practical.
- ONLY reference verified capabilities below.
- Include a clear, low-pressure CTA.

${capabilityContext}

OUTPUT STRICT JSON ONLY:
{
  "subject": "Clear, natural subject line",
  "previewText": "Short inbox preview text",
  "body": "Multi-paragraph plain/markdown email body",
  "ctaLabel": "Explore SalesmanPro",
  "ctaUrl": "${acquisitionTemplates_1.DEFAULT_LANDING_PAGE_URL}"
}`;
        const userPrompt = `Draft an email for:
- Recipient First Name: ${firstName || "(unknown — use 'Hello,')"}
- Business Name: ${profile.businessName || "(unknown)"}
- Business Category: ${profile.businessType || "(unknown)"}
- Location: ${profile.city || "(unknown)"}
- Current Stage: ${profile.stage}
- Purpose: ${params.purpose || "Introduction & value proposition"}
- Recent Messages:\n${recentContext || "None yet"}`;
        let draft = null;
        try {
            const res = await aiService_1.aiService.generateText({
                prompt: userPrompt,
                systemPrompt,
                jsonSchema: true,
                temperature: 0.5,
            }, {
                companyId: params.companyId,
                userId: params.userId,
                source: "WEB",
                feature: "crm_email_draft",
                actionId: "MARKETING_EMAIL",
            });
            draft = res.json || (res.text ? JSON.parse(res.text) : null);
        }
        catch (err) {
            console.warn("[LeadAiService] Email draft fallback:", err?.message);
        }
        if (!draft || !draft.body) {
            const greeting = firstName ? `Hi ${firstName},` : "Hello,";
            draft = {
                subject: "One workspace for your website, sales, and customers",
                previewText: "Website, POS, M-Pesa payments, and customer management in one place.",
                body: `${greeting}\n\n${segment.useCaseParagraph}\n\nIf you'd like to see how SalesmanPro works or want help setting up a workspace for your business, feel free to explore the link below or simply reply to this email.`,
                ctaLabel: "Explore SalesmanPro",
                ctaUrl: acquisitionTemplates_1.DEFAULT_LANDING_PAGE_URL,
                fallbackUsed: true,
            };
        }
        return draft;
    }
    /**
     * Interactive AI Lead Assistant inside the Lead Profile drawer.
     */
    static async askLeadAssistant(params) {
        const profile = await leadService_1.LeadService.getLeadProfile(params.leadId, params.companyId, params.crmScope);
        if (!profile)
            throw new Error("Lead not found");
        const capabilityContext = (0, capabilityCatalog_1.buildVerifiedCapabilityPromptContext)(profile.businessType);
        const systemPrompt = `You are the SalesmanPro AI Lead Assistant helping a sales representative or store admin work with a specific lead.
Answer concisely, practically, and honestly based ONLY on the verified lead record and verified SalesmanPro capabilities below.
If data is missing, state that it is missing rather than guessing.

${capabilityContext}`;
        const leadSummary = JSON.stringify({
            name: profile.name,
            businessName: profile.businessName,
            email: profile.email,
            emailValid: profile.computedScore.emailValid,
            phone: profile.phone,
            businessType: profile.businessType,
            city: profile.city,
            stage: profile.stage,
            score: profile.computedScore.score,
            scoreTier: profile.computedScore.tier,
            scoreFactors: profile.computedScore.factors,
            consentStatus: profile.consentStatus,
            doNotContact: profile.doNotContact,
            recentActivities: profile.activities.slice(0, 8).map((a) => ({
                type: a.type,
                title: a.title,
                date: a.createdAt,
            })),
            openTasks: profile.tasks.filter((t) => t.status === "OPEN").map((t) => t.title),
        });
        try {
            const res = await aiService_1.aiService.generateText({
                prompt: `Lead Record:\n${leadSummary}\n\nUser Question: ${params.question}`,
                systemPrompt,
                temperature: 0.4,
            }, {
                companyId: params.companyId,
                userId: params.userId,
                source: "WEB",
                feature: "crm_lead_assistant",
                actionId: "CRM_ASSISTANT_QUERY",
            });
            return { answer: res.text || "Unable to generate a response right now." };
        }
        catch {
            const segment = (0, acquisitionTemplates_1.getSegmentUseCaseCopy)(profile.businessType);
            return {
                answer: `Based on this lead's current stage (${profile.stage}, score ${profile.computedScore.score}/100): relevant verified features include ${segment.relevantFeatures.join(", ")}. Recommended next step: ${profile.aiNextAction || "Send a concise, personalized introduction email or schedule a follow-up task."}`,
                fallbackUsed: true,
            };
        }
    }
    /**
     * Reviews campaign copy for exaggerated claims, tone issues, or unverified features.
     */
    static reviewCampaignCompliance(params) {
        const warnings = [];
        const text = `${params.subject} ${params.body}`.toLowerCase();
        const hypePhrases = [
            "revolutionize your business",
            "10x your revenue",
            "guaranteed sales",
            "act now before it's too late",
            "once in a lifetime",
            "free money",
            "miracle",
        ];
        for (const phrase of hypePhrases) {
            if (text.includes(phrase)) {
                warnings.push(`Avoid exaggerated promotional phrase: "${phrase}".`);
            }
        }
        const fakeResearchPhrases = [
            "i noticed on your website",
            "i checked your store yesterday",
            "congratulations on your recent growth",
        ];
        for (const phrase of fakeResearchPhrases) {
            if (text.includes(phrase)) {
                warnings.push(`Avoid unverified personalization claim: "${phrase}".`);
            }
        }
        if (params.subject.length > 75) {
            warnings.push("Subject line exceeds 75 characters — consider shortening for mobile inboxes.");
        }
        if (params.body.length > 2200) {
            warnings.push("Email body is quite long — concise paragraphs improve readability and replies.");
        }
        return {
            passed: warnings.length === 0,
            warnings,
        };
    }
}
exports.LeadAiService = LeadAiService;
