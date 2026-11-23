"use strict";
/**
 * lib/ai/routing/agentTaskRegistry.ts
 *
 * Explicit Agent and Task Registry for SalesmanPro.
 * Maps real repository AI agents, capabilities, action contracts, execution stages,
 * deterministic suitability, and default routing policies.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentTaskRegistry = exports.PLATFORM_AGENTS = void 0;
exports.PLATFORM_AGENTS = {
    // 1. WhatsApp Customer AI Concierge
    WHATSAPP_CONCIERGE: {
        agentKey: "WHATSAPP_CONCIERGE",
        name: "WhatsApp Storefront Concierge",
        description: "Inbound customer messaging, catalog inquiries, and order tracking on WhatsApp.",
        domain: "WHATSAPP",
        primaryCapability: "WHATSAPP",
        supportedStages: ["INTENT_CLASSIFICATION", "CONTENT_GENERATION", "VALIDATION_FORMAT"],
        deterministicSuitable: false,
        consequentialAction: false,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "llama-3.3-70b-versatile",
        defaultFallbackModel: "gemini-2.0-flash",
        maxAcceptableLatencyMs: 2500,
        stageConfigs: {
            INTENT_CLASSIFICATION: { preferredMode: "COST_FIRST", deterministicEligible: false },
            CONTENT_GENERATION: { preferredMode: "BALANCED", deterministicEligible: false },
            VALIDATION_FORMAT: { preferredMode: "COST_FIRST", deterministicEligible: false },
        },
    },
    // 2. AI Social Media Manager
    SOCIAL_MEDIA_MANAGER: {
        agentKey: "SOCIAL_MEDIA_MANAGER",
        name: "AI Social Media Content Strategist",
        description: "Multi-platform campaign plans, Instagram/TikTok captions, and posting schedules.",
        domain: "MARKETING",
        primaryCapability: "SOCIAL_MARKETING",
        supportedStages: ["INTENT_CLASSIFICATION", "CONTENT_GENERATION", "VALIDATION_FORMAT"],
        deterministicSuitable: false,
        consequentialAction: true, // Consequential when publishing to live social feeds
        defaultMode: "QUALITY_FIRST",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 4000,
        stageConfigs: {
            INTENT_CLASSIFICATION: { preferredMode: "COST_FIRST", deterministicEligible: false },
            CONTENT_GENERATION: { preferredMode: "QUALITY_FIRST", deterministicEligible: false },
            VALIDATION_FORMAT: { preferredMode: "COST_FIRST", deterministicEligible: false },
        },
    },
    // 3. Autonomous Store Manager Agent
    STORE_MANAGER: {
        agentKey: "STORE_MANAGER",
        name: "Store Operations Manager",
        description: "Autonomous store operations, inventory health, order management, and policy enforcement.",
        domain: "WORKFORCE",
        primaryCapability: "TEXT",
        supportedStages: ["INTENT_CLASSIFICATION", "TOOL_SELECTION", "CONTENT_GENERATION"],
        deterministicSuitable: false,
        consequentialAction: true,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 5000,
        stageConfigs: {
            INTENT_CLASSIFICATION: { preferredMode: "COST_FIRST", deterministicEligible: false },
            TOOL_SELECTION: { preferredMode: "BALANCED", deterministicEligible: false },
            CONTENT_GENERATION: { preferredMode: "BALANCED", deterministicEligible: false },
        },
    },
    // 4. Sales & Conversion Agent
    SALES_AGENT: {
        agentKey: "SALES_AGENT",
        name: "Autonomous Sales Closer",
        description: "High-converting product recommendations, bundle discounts, and cart recovery.",
        domain: "WORKFORCE",
        primaryCapability: "PRODUCT_CONTENT",
        supportedStages: ["INTENT_CLASSIFICATION", "CONTENT_GENERATION"],
        deterministicSuitable: false,
        consequentialAction: false,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 3000,
        stageConfigs: {
            INTENT_CLASSIFICATION: { preferredMode: "COST_FIRST", deterministicEligible: false },
            CONTENT_GENERATION: { preferredMode: "BALANCED", deterministicEligible: false },
        },
    },
    // 5. Customer Support Agent
    CUSTOMER_SUPPORT: {
        agentKey: "CUSTOMER_SUPPORT",
        name: "Customer Support Specialist",
        description: "Customer service, return policies, resolution of disputed transactions, and ticket triage.",
        domain: "WORKFORCE",
        primaryCapability: "WHATSAPP",
        supportedStages: ["INTENT_CLASSIFICATION", "TOOL_SELECTION", "CONTENT_GENERATION"],
        deterministicSuitable: false,
        consequentialAction: true,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "llama-3.3-70b-versatile",
        defaultFallbackModel: "gemini-2.0-flash",
        maxAcceptableLatencyMs: 3000,
        stageConfigs: {
            INTENT_CLASSIFICATION: { preferredMode: "COST_FIRST", deterministicEligible: false },
            CONTENT_GENERATION: { preferredMode: "BALANCED", deterministicEligible: false },
        },
    },
    // 6. Commerce Product Copywriter
    COMMERCE_COPYWRITER: {
        agentKey: "COMMERCE_COPYWRITER",
        name: "eCommerce Copywriter & Merchandiser",
        description: "Produces high-converting titles, descriptions, taglines, and bullet points.",
        domain: "COMMERCE",
        primaryCapability: "PRODUCT_CONTENT",
        supportedStages: ["CONTENT_GENERATION", "VALIDATION_FORMAT"],
        deterministicSuitable: false,
        consequentialAction: false,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 2500,
        stageConfigs: {
            CONTENT_GENERATION: { preferredMode: "BALANCED", deterministicEligible: false },
            VALIDATION_FORMAT: { preferredMode: "COST_FIRST", deterministicEligible: false },
        },
    },
    // 7. Product SEO Specialist
    COMMERCE_SEO: {
        agentKey: "COMMERCE_SEO",
        name: "Product SEO & Meta Architect",
        description: "Generates Google click-through SEO titles, meta descriptions, and keyword clusters.",
        domain: "COMMERCE",
        primaryCapability: "PRODUCT_CONTENT",
        supportedStages: ["DATA_SYNTHESIS", "VALIDATION_FORMAT"],
        deterministicSuitable: false,
        consequentialAction: false,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 2000,
        stageConfigs: {
            DATA_SYNTHESIS: { preferredMode: "BALANCED", deterministicEligible: false },
            VALIDATION_FORMAT: { preferredMode: "COST_FIRST", deterministicEligible: false },
        },
    },
    // 8. Commercial Document Synthesizer
    DOCUMENT_SYNTHESIZER: {
        agentKey: "DOCUMENT_SYNTHESIZER",
        name: "Commercial Invoicing & Quotations Synthesizer",
        description: "Extracts line items, taxes, quantities, and totals into structured invoice records.",
        domain: "DOCUMENTS",
        primaryCapability: "ANALYSIS",
        supportedStages: ["DATA_SYNTHESIS", "VALIDATION_FORMAT"],
        deterministicSuitable: false,
        consequentialAction: true, // Generating financial invoices is consequential
        defaultMode: "BALANCED",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 3000,
        stageConfigs: {
            DATA_SYNTHESIS: { preferredMode: "BALANCED", deterministicEligible: false },
            VALIDATION_FORMAT: { preferredMode: "COST_FIRST", deterministicEligible: false },
        },
    },
    // 9. Educator Curriculum Planner
    SCHOOL_LESSON_PLAN: {
        agentKey: "SCHOOL_LESSON_PLAN",
        name: "School Curriculum & Lesson Architect",
        description: "Curriculum-aligned lesson plans, homework, and assessment rubrics.",
        domain: "SCHOOL",
        primaryCapability: "TEXT",
        supportedStages: ["CONTENT_GENERATION"],
        deterministicSuitable: false,
        consequentialAction: false,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 4000,
        stageConfigs: {
            CONTENT_GENERATION: { preferredMode: "BALANCED", deterministicEligible: false },
        },
    },
    // 10. Platform Mascot & Background Worker
    MASCOT_TASK_PLANNER: {
        agentKey: "MASCOT_TASK_PLANNER",
        name: "Platform Mascot & Autonomous Assistant",
        description: "Translates merchant voice/text commands into verified platform workflow actions.",
        domain: "WORKFORCE",
        primaryCapability: "ANALYSIS",
        supportedStages: ["INTENT_CLASSIFICATION", "TOOL_SELECTION", "CONTENT_GENERATION"],
        deterministicSuitable: false,
        consequentialAction: true,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 3000,
        stageConfigs: {
            INTENT_CLASSIFICATION: { preferredMode: "COST_FIRST", deterministicEligible: false },
            TOOL_SELECTION: { preferredMode: "BALANCED", deterministicEligible: false },
            CONTENT_GENERATION: { preferredMode: "BALANCED", deterministicEligible: false },
        },
    },
    // 11. Real Estate & Property Management AI Advisor
    REAL_ESTATE_ADVISOR: {
        agentKey: "REAL_ESTATE_ADVISOR",
        name: "Real Estate & Property Management Advisor",
        description: "Property discovery, listing copy, viewing qualification, lease/rent analysis, and maintenance triage.",
        domain: "REAL_ESTATE",
        primaryCapability: "TEXT",
        supportedStages: ["INTENT_CLASSIFICATION", "TOOL_SELECTION", "CONTENT_GENERATION", "VALIDATION_FORMAT"],
        deterministicSuitable: false,
        consequentialAction: false,
        defaultMode: "BALANCED",
        defaultPrimaryModel: "gemini-2.0-flash",
        defaultFallbackModel: "llama-3.3-70b-versatile",
        maxAcceptableLatencyMs: 3500,
        stageConfigs: {
            INTENT_CLASSIFICATION: { preferredMode: "COST_FIRST", deterministicEligible: false },
            TOOL_SELECTION: { preferredMode: "BALANCED", deterministicEligible: false },
            CONTENT_GENERATION: { preferredMode: "BALANCED", deterministicEligible: false },
            VALIDATION_FORMAT: { preferredMode: "COST_FIRST", deterministicEligible: false },
        },
    },
};
class AgentTaskRegistry {
    static getAllAgents() {
        return Object.values(exports.PLATFORM_AGENTS);
    }
    static getAgent(key) {
        if (!key)
            return undefined;
        const normalized = key.toUpperCase().replace(/-/g, "_");
        return exports.PLATFORM_AGENTS[key] || exports.PLATFORM_AGENTS[normalized];
    }
    static resolveStageExecution(agentKey, stage) {
        const agent = this.getAgent(agentKey);
        const stageConf = agent?.stageConfigs?.[stage];
        return {
            mode: stageConf?.preferredMode || agent?.defaultMode || "BALANCED",
            allowDeterministic: false,
        };
    }
    static findAgentForAction(actionId, feature) {
        const term = (actionId || feature || "").toUpperCase();
        if (term.includes("WHATSAPP"))
            return exports.PLATFORM_AGENTS.WHATSAPP_CONCIERGE;
        if (term.includes("SOCIAL") || term.includes("CAMPAIGN"))
            return exports.PLATFORM_AGENTS.SOCIAL_MEDIA_MANAGER;
        if (term.includes("SEO"))
            return exports.PLATFORM_AGENTS.COMMERCE_SEO;
        if (term.includes("PRODUCT") || term.includes("DESCRIPTION"))
            return exports.PLATFORM_AGENTS.COMMERCE_COPYWRITER;
        if (term.includes("DOCUMENT") || term.includes("INVOICE"))
            return exports.PLATFORM_AGENTS.DOCUMENT_SYNTHESIZER;
        if (term.includes("SCHOOL") || term.includes("LESSON"))
            return exports.PLATFORM_AGENTS.SCHOOL_LESSON_PLAN;
        if (term.includes("MASCOT"))
            return exports.PLATFORM_AGENTS.MASCOT_TASK_PLANNER;
        if (term.includes("REAL_ESTATE") ||
            term.includes("PROPERTY") ||
            term.includes("LEASE") ||
            term.includes("SHOWING") ||
            term.includes("PMS")) {
            return exports.PLATFORM_AGENTS.REAL_ESTATE_ADVISOR;
        }
        return undefined;
    }
}
exports.AgentTaskRegistry = AgentTaskRegistry;
