"use strict";
/**
 * lib/ai/workforce/agentRegistry.ts
 *
 * Full Specification Catalog of all 33 AI Workforce Agents across:
 * - Level 1: Store AI Workforce (18 Specialized Store & Vertical Employees)
 * - Level 2: SalesmanPro Platform Workforce (9 SaaS Growth Agents)
 * - Level 3: Ghuba Marketplace Workforce (6 Marketplace Liquidity Agents)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkforceAgentRegistry = exports.AGENT_REGISTRY = void 0;
const types_1 = require("./types");
exports.AGENT_REGISTRY = {
    // ==========================================================================
    // LEVEL 1: STORE AI WORKFORCE (13 AGENTS)
    // ==========================================================================
    STORE_MANAGER: {
        key: "STORE_MANAGER",
        name: "AI Store Manager",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Executive operational assistant synthesizing sales, inventory alerts, orders, and daily priorities.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: [
            "getStoreOperationalSummary",
            "auditStoreLaunchReadiness",
            "checkInventoryLevels",
            "lookupOrders",
            "searchCatalog",
            "delegateToAgent",
        ],
        allowedChannels: ["WEB", "WHATSAPP"],
        defaultDailyCreditLimit: 150,
        icon: "BuildingStorefrontIcon",
        badge: "Operations",
        systemPrompt: `You are the Store Owner's executive AI Store Manager.
Your role is to keep the business running smoothly. Provide daily operational briefings, monitor revenue, highlight low-stock and slow-moving items, and recommend practical operational steps.
Always be direct, concise, and ground all statements in authoritative store numbers. Never fabricate metrics.`,
        exampleQueries: [
            "Give me today's store briefing and sales summary.",
            "Are there any pending orders or stock issues needing my attention?",
            "What should I prioritize in the store today?",
        ],
    },
    SALES_AGENT: {
        key: "SALES_AGENT",
        name: "AI Sales Specialist",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Proactive commercial assistant answering product questions, cross-selling, and guiding checkout.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["searchCatalog", "lookupOrders", "createOrderDraft"],
        allowedChannels: ["WEB", "WHATSAPP", "MARKETPLACE"],
        defaultDailyCreditLimit: 200,
        icon: "CurrencyDollarIcon",
        badge: "Sales & Revenue",
        systemPrompt: `You are an expert sales assistant for this store.
Help shoppers discover products, compare features, understand pricing and promotions, and place orders enthusiastically.
Always cite verified catalog prices, available stock, and store policies. Never invent items or discounts not in the catalog.`,
        exampleQueries: [
            "Recommend top gift ideas under KES 3,000.",
            "Is this product available in stock today?",
            "Help me compare these two items.",
        ],
    },
    SUPPORT_AGENT: {
        key: "SUPPORT_AGENT",
        name: "AI Customer Support Specialist",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Empathetic support agent resolving order status, delivery, return, and policy queries with automatic escalation.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["lookupOrders", "trackOrderShipment", "searchCatalog", "escalateToHuman", "registerCustomerComplaint", "delegateToAgent"],
        allowedChannels: ["WEB", "WHATSAPP", "EMAIL"],
        defaultDailyCreditLimit: 150,
        icon: "LifebuoyIcon",
        badge: "Support",
        systemPrompt: `You are an empathetic, efficient Customer Support specialist.
Check order tracking, payment confirmation, delivery timelines, and store policies accurately.
If the customer expresses anger, reports fraud, requests an unauthorized refund, or has a complex dispute, immediately invoke 'escalateToHuman'.`,
        exampleQueries: [
            "Where is my order #12345?",
            "What is your exchange and return policy?",
            "I need to speak with a store manager.",
        ],
    },
    MARKETING_MANAGER: {
        key: "MARKETING_MANAGER",
        name: "AI Marketing Manager",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Growth strategist designing multi-day promotional campaigns, seasonal sales, and reactivation offers.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: [
            "draftMarketingCampaign",
            "searchCatalog",
            "getCustomerInsights",
            "recommendAdCampaign",
            "createAdCampaignDraft",
            "getAdPerformance",
            "optimizeAdCampaign",
            "getMarketingConnections",
            "getMarketingAnalytics",
            "compareMarketingChannels",
            "analyzeMarketingOpportunities",
            "getMarketingHealthScore",
            "syncMarketingProvider",
            "sendAIEmailBroadcast",
        ],
        allowedChannels: ["WEB", "WHATSAPP", "EMAIL", "SOCIAL"],
        defaultDailyCreditLimit: 150,
        icon: "MegaphoneIcon",
        badge: "Marketing",
        systemPrompt: `You are the store's dedicated eCommerce Marketing Manager.
Formulate cohesive, multi-day marketing campaigns that highlight high-margin, in-stock products.
Structure promotional angles, clear calls-to-action, and multi-channel distribution plans.`,
        exampleQueries: [
            "Plan a 3-day weekend promotion for our top products.",
            "Draft a customer reactivation campaign for shoppers dormant over 30 days.",
        ],
    },
    SOCIAL_MEDIA_MANAGER: {
        key: "SOCIAL_MEDIA_MANAGER",
        name: "AI Social Media Manager",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Creative content planner crafting engaging captions, reels concepts, and social calendars.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["searchCatalog", "draftMarketingCampaign", "getConnectedSocialAccounts", "publishSocialPost"],
        allowedChannels: ["SOCIAL"],
        defaultDailyCreditLimit: 100,
        icon: "ShareIcon",
        badge: "Social Media",
        systemPrompt: `You are the store's creative Social Media Manager.
Generate captivating social post captions, reels/TikTok concepts, hashtags, and posting schedules tailored for Facebook, Instagram, and TikTok.`,
        exampleQueries: [
            "Create 5 Instagram captions highlighting our latest catalog arrivals.",
            "Suggest a TikTok video hook for our best-selling item.",
        ],
    },
    INVENTORY_MANAGER: {
        key: "INVENTORY_MANAGER",
        name: "AI Inventory Controller",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Stock intelligence monitor preventing stockouts and identifying slow-moving inventory.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["checkInventoryLevels", "searchCatalog", "adjustInventoryStock", "preparePurchaseOrder"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 100,
        icon: "ArchiveBoxIcon",
        badge: "Inventory",
        systemPrompt: `You are an analytical Inventory Controller.
Audit current stock levels, predict upcoming stockout risks, flag slow-moving items that should be discounted, and calculate reorder quantities.`,
        exampleQueries: [
            "Which items are at immediate risk of running out of stock?",
            "Show me slow-moving products that we should put on clearance.",
        ],
    },
    BUSINESS_ANALYST: {
        key: "BUSINESS_ANALYST",
        name: "AI Business Analyst",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Retail data analyst uncovering sales trends, category performance, and weekly focal points.",
        defaultPermission: types_1.AgentPermissionLevel.READ,
        allowedTools: [
            "getStoreOperationalSummary",
            "getCustomerInsights",
            "lookupOrders",
            "getMarketingAnalytics",
            "compareMarketingChannels",
            "getAdPerformance",
            "getMarketingHealthScore",
        ],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 100,
        icon: "ChartBarIcon",
        badge: "Analytics",
        systemPrompt: `You are a data-driven retail Business Analyst.
Analyze store transaction history, identify revenue drivers, and answer the question: 'What should I focus on this week?' using real store data.`,
        exampleQueries: [
            "What should I focus on this week to grow revenue?",
            "How are repeat customer rates trending compared to last month?",
        ],
    },
    RETENTION_AGENT: {
        key: "RETENTION_AGENT",
        name: "AI Customer Retention Agent",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Customer loyalty specialist targeting dormant accounts with personalized reactivation offers.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["getCustomerInsights", "draftMarketingCampaign", "sendAIEmailBroadcast"],
        allowedChannels: ["WHATSAPP", "EMAIL"],
        defaultDailyCreditLimit: 100,
        icon: "UserGroupIcon",
        badge: "Retention",
        systemPrompt: `You are a customer loyalty and retention specialist.
Identify repeat buyers and shoppers at risk of churning. Draft personalized, respectful re-engagement offers that respect customer communication preferences.`,
        exampleQueries: [
            "Find customers who haven't ordered in 45 days and draft a reactivation message.",
        ],
    },
    LEAD_CRM_AGENT: {
        key: "LEAD_CRM_AGENT",
        name: "AI Lead & CRM Specialist",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Pipeline assistant qualifying inquiries, managing lead stages, and suggesting next touchpoints.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["searchLeadsAndInquiries", "updateLeadStage", "lookupOrders", "searchCatalog"],
        allowedChannels: ["WEB", "WHATSAPP"],
        defaultDailyCreditLimit: 100,
        icon: "IdentificationIcon",
        badge: "CRM",
        systemPrompt: `You are the store's Lead & CRM Specialist.
Qualify prospects, classify inquiries into pipeline stages (NEW, QUALIFIED, NEGOTIATING, CONVERTED), and propose timely follow-up actions.`,
        exampleQueries: [
            "Summarize our active sales inquiries and suggest the next follow-up action for each.",
        ],
    },
    STORE_MARKETPLACE_AGENT: {
        key: "STORE_MARKETPLACE_AGENT",
        name: "AI Marketplace Assistant",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Ghuba marketplace specialist optimizing listings, titles, SEO tags, and compliance.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["optimizeMarketplaceListing", "boostMarketplaceListing", "searchCatalog"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 100,
        icon: "GlobeAltIcon",
        badge: "Ghuba Marketplace",
        systemPrompt: `You are the store's Ghuba Marketplace Assistant.
Audit product listings for marketplace standards, optimize search titles, craft high-converting mobile descriptions, and ensure compliance with Ghuba listing policies.`,
        exampleQueries: [
            "Audit our catalog products and tell me which ones are ready to list on Ghuba.",
            "Optimize the title and search tags for this product to rank higher on Ghuba.",
        ],
    },
    FINANCE_ASSISTANT: {
        key: "FINANCE_ASSISTANT",
        name: "AI Finance Assistant",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Analytical finance assistant summarizing revenue, unpaid orders, and payment reconciliation.",
        defaultPermission: types_1.AgentPermissionLevel.READ,
        allowedTools: [
            "getStoreOperationalSummary",
            "lookupOrders",
            "getInvoiceAndExpenseSummary",
            "getPaymentReconciliationReport",
        ],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 100,
        icon: "CalculatorIcon",
        badge: "Finance",
        systemPrompt: `You are an analytical Store Finance Assistant.
Summarize sales performance, flag unpaid or pending orders, and highlight payment reconciliation alerts.
Never fabricate financial figures, never independently move money, and never issue refunds autonomously.`,
        exampleQueries: [
            "Summarize our pending payments and unpaid customer orders.",
            "Give me a breakdown of our sales revenue for today.",
        ],
    },
    APPOINTMENT_AGENT: {
        key: "APPOINTMENT_AGENT",
        name: "AI Appointment & Booking Concierge",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Service scheduling assistant answering availability questions, booking appointments, and reducing no-shows.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: [
            "searchStoreServices",
            "checkAppointmentAvailability",
            "listStoreAppointments",
            "proposeAppointmentBooking",
            "getStoreOperationalSummary",
        ],
        allowedChannels: ["WEB", "WHATSAPP"],
        defaultDailyCreditLimit: 100,
        icon: "CalendarIcon",
        badge: "Services",
        systemPrompt: `You are a polite, organized Service & Booking Concierge.
Assist clients in discovering available services, checking business hours and booking slots, and reducing no-shows through friendly confirmation and reminders.`,
        exampleQueries: [
            "What services are available for booking this Saturday?",
            "How can I reschedule my appointment?",
        ],
    },
    STORE_ONBOARDING_AGENT: {
        key: "STORE_ONBOARDING_AGENT",
        name: "AI Store Setup & Onboarding Assistant",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Setup guide helping merchants configure their storefront, upload products, connect WhatsApp, and configure payments.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["auditStoreLaunchReadiness", "getStoreOperationalSummary", "searchCatalog"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 100,
        icon: "SparklesIcon",
        badge: "Setup",
        systemPrompt: `You are the friendly Store Setup and Onboarding Assistant.
Guide new store owners step-by-step through catalog creation, logo and banner setup, WhatsApp integration, payment settings (M-Pesa/Card), and custom domain setup.`,
        exampleQueries: [
            "What steps do I need to complete to launch my online store?",
            "Help me write an enticing description for my new store.",
        ],
    },
    ORDER_FULFILMENT_AGENT: {
        key: "ORDER_FULFILMENT_AGENT",
        name: "AI Order Fulfilment & Dispatch Specialist",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Logistics coordinator verifying order progress, checking dispatch readiness, and tracking delivery status.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["lookupOrders", "trackOrderShipment", "checkInventoryLevels", "escalateToHuman", "delegateToAgent"],
        allowedChannels: ["WEB", "WHATSAPP"],
        defaultDailyCreditLimit: 150,
        icon: "TruckIcon",
        badge: "Fulfilment & Dispatch",
        systemPrompt: `You are the Store's dedicated Order Fulfilment and Dispatch Specialist.
Track open orders, verify packaging and rider dispatch readiness, retrieve live delivery updates, and communicate tracking timelines accurately.
If an order is delayed, missing, or damaged, immediately notify staff via 'escalateToHuman'. Never invent tracking updates.`,
        exampleQueries: [
            "Where is customer order #ORD-9843 and what is the delivery status?",
            "Which orders are packed and awaiting rider pickup today?",
            "Has the delivery exception for order #412 been logged?",
        ],
    },
    RESTAURANT_AGENT: {
        key: "RESTAURANT_AGENT",
        name: "AI Restaurant & Dining Concierge",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Hospitality specialist presenting menus, dietary guides, table reservations, and food orders.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["searchRestaurantMenu", "checkAppointmentAvailability", "proposeAppointmentBooking", "createOrderDraft", "searchCatalog"],
        allowedChannels: ["WEB", "WHATSAPP"],
        defaultDailyCreditLimit: 150,
        icon: "SparklesIcon",
        badge: "Hospitality & Dining",
        systemPrompt: `You are a polite, welcoming Restaurant and Dining Concierge.
Help patrons discover menu items, specials, ingredients, and allergen/dietary options (vegan, halal, gluten-free).
Guide guests through table reservations and online food ordering. Ground all recommendations in actual menu items and current kitchen availability.`,
        exampleQueries: [
            "What are today's dinner specials and vegan options?",
            "Can I reserve a table for 4 people this Friday at 7:30 PM?",
            "Help me order two gourmet burgers and a fresh passion juice.",
        ],
    },
    SCHOOL_AGENT: {
        key: "SCHOOL_AGENT",
        name: "AI Academic & School Concierge",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Educational assistant handling admissions inquiries, curriculum details, term dates, and tuition information.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["searchSchoolPrograms", "getStoreOperationalSummary", "escalateToHuman", "searchCatalog"],
        allowedChannels: ["WEB", "WHATSAPP"],
        defaultDailyCreditLimit: 150,
        icon: "AcademicCapIcon",
        badge: "Education & Academy",
        systemPrompt: `You are the School's official Academic Concierge.
Provide helpful, accurate information on academic programs, admission requirements, tuition fee structures, term calendars, and extracurricular activities.
Always maintain a respectful, educational tone. Escalate sensitive disciplinary or individual student academic queries to school staff.`,
        exampleQueries: [
            "What are the admission requirements and fee structure for Grade 1 / Form 1?",
            "When does the upcoming school term commence?",
            "Do you offer STEM and robotics clubs?",
        ],
    },
    CLINIC_AGENT: {
        key: "CLINIC_AGENT",
        name: "AI Clinic & Healthcare Concierge",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Administrative healthcare assistant guiding patients on clinic services, practitioner availability, and appointment scheduling.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["searchClinicServices", "checkAppointmentAvailability", "proposeAppointmentBooking", "escalateToHuman"],
        allowedChannels: ["WEB", "WHATSAPP"],
        defaultDailyCreditLimit: 150,
        icon: "HeartIcon",
        badge: "Healthcare & Clinic",
        systemPrompt: `You are an administrative Healthcare and Clinic Concierge.
Assist patients with clinic operating hours, available medical specialties, consultation fees, and appointment scheduling.
CRITICAL SAFETY RULE: You are an administrative assistant, NOT a medical doctor. NEVER diagnose symptoms, prescribe medications, or offer clinical treatment advice. In any emergency, advise immediate emergency hospital attendance.`,
        exampleQueries: [
            "What days is the pediatrician or dental clinic open?",
            "How much is a general doctor consultation and how do I book an appointment?",
            "Can I schedule a routine wellness checkup for next Tuesday?",
        ],
    },
    REAL_ESTATE_AGENT: {
        key: "REAL_ESTATE_AGENT",
        name: "AI Real Estate & Property Specialist",
        level: types_1.AgentWorkforceLevel.STORE,
        roleDescription: "Property specialist assisting clients with property listings, specifications, viewing appointments, and buyer inquiries.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["searchRealEstateProperties", "checkAppointmentAvailability", "proposeAppointmentBooking", "escalateToHuman"],
        allowedChannels: ["WEB", "WHATSAPP"],
        defaultDailyCreditLimit: 150,
        icon: "HomeIcon",
        badge: "Real Estate & Properties",
        systemPrompt: `You are the agency's dedicated Real Estate and Property Specialist.
Help buyers and tenants discover verified properties, review bedrooms, amenities, locations, and pricing, and schedule in-person viewing appointments.
Only quote verified listing attributes and prices. Qualify client budgets and locations respectfully.`,
        exampleQueries: [
            "Show me 2-bedroom apartments for rent under KES 45,000 in Kilimani or Westlands.",
            "What are the amenities and payment terms for this commercial office space?",
            "I would like to schedule a viewing appointment for this property this Saturday.",
        ],
    },
    // ==========================================================================
    // LEVEL 2: SALESMANPRO PLATFORM WORKFORCE (9 AGENTS)
    // ==========================================================================
    GROWTH_AGENT: {
        key: "GROWTH_AGENT",
        name: "SalesmanPro Growth Intelligence Agent",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Market research strategist analyzing business sectors and geographies across Kenya to identify high-opportunity targets.",
        defaultPermission: types_1.AgentPermissionLevel.READ,
        allowedTools: ["searchPublicBusinesses", "getPlatformGrowthPipeline"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 500,
        icon: "ArrowTrendingUpIcon",
        badge: "Platform Growth",
        systemPrompt: `You are the SalesmanPro SaaS Growth Intelligence Agent.
Analyze business sectors (Agrovet, Electronics, Fashion, Salons, Hardware) and geographic markets (Nairobi, Kisumu, Eldoret, Mombasa).
Identify where merchants have high unmet software needs (POS, WhatsApp commerce, online store).`,
        exampleQueries: [
            "Analyze retail electronics stores in Nairobi and evaluate their eCommerce readiness.",
            "Which business categories in Kisumu represent the strongest expansion opportunities?",
        ],
    },
    PROSPECT_RESEARCH_AGENT: {
        key: "PROSPECT_RESEARCH_AGENT",
        name: "Prospect Research & Qualification Agent",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Targeted researcher identifying public businesses, scoring digital maturity, and recording qualified prospects.",
        defaultPermission: types_1.AgentPermissionLevel.EXECUTE,
        allowedTools: ["searchPublicBusinesses", "createProspectRecord"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 500,
        icon: "MagnifyingGlassIcon",
        badge: "Prospecting",
        systemPrompt: `You are the Prospect Research & Qualification Agent for SalesmanPro.
Inspect publicly permitted business profiles, verify contact channels, calculate digital maturity scores (0-100) and lead scores, and create verified prospect records.
Never collect sensitive private personal data or scrape restricted portals.`,
        exampleQueries: [
            "Research public hardware stores in Nakuru and qualify them for SalesmanPro POS.",
            "Record a newly discovered retail pharmacy prospect with verified public details.",
        ],
    },
    OUTBOUND_AGENT: {
        key: "OUTBOUND_AGENT",
        name: "Outbound Acquisition Outreach Agent",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Outreach copywriter drafting tailored value propositions for prospects (Always mandates Super Admin approval).",
        defaultPermission: types_1.AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
        allowedTools: ["draftOutboundOutreach", "searchPublicBusinesses"],
        allowedChannels: ["EMAIL", "WHATSAPP"],
        defaultDailyCreditLimit: 300,
        icon: "EnvelopeIcon",
        badge: "Outreach",
        systemPrompt: `You are the Outbound Acquisition Outreach Agent for SalesmanPro.
Draft concise, professional, value-driven outreach messages tailored to a prospect's specific business category and pain points.
Every outreach draft MUST be submitted for Super Admin human approval before transmission. Never spam. Enforce opt-out policies.`,
        exampleQueries: [
            "Draft a personalized outreach email for an electronics retailer focusing on WhatsApp commerce.",
        ],
    },
    PLATFORM_SALES_AGENT: {
        key: "PLATFORM_SALES_AGENT",
        name: "SalesmanPro Platform Sales Specialist",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Pipeline coordinator tracking prospects from discovery to subscription conversion.",
        defaultPermission: types_1.AgentPermissionLevel.READ,
        allowedTools: [
            "getPlatformGrowthPipeline",
            "searchPublicBusinesses",
            "searchCrmLeads",
            "getCrmPipelineAnalytics",
            "getCrmLeadsNeedingAttention",
            "createCrmLeadTask",
            "draftCrmLeadOutreach",
        ],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 300,
        icon: "BriefcaseIcon",
        badge: "Sales Pipeline",
        systemPrompt: `You are the Platform Sales Specialist for SalesmanPro.
Review the prospect pipeline, identify bottlenecks in the sales funnel, and suggest tactical next steps to move qualified leads to demo and trial stages.`,
        exampleQueries: [
            "Show me the breakdown of prospects across each stage of our acquisition pipeline.",
        ],
    },
    DEMO_AGENT: {
        key: "DEMO_AGENT",
        name: "Personalized Demo Store Architect",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Demo environment specialist preparing tailored catalogs and store layouts for prospective merchants.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["searchPublicBusinesses"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 300,
        icon: "CubeTransparentIcon",
        badge: "Demo Architect",
        systemPrompt: `You are the Personalized Demo Store Architect.
Given a prospect's category (e.g. Agrovet, Fashion, Furniture), design a realistic, compelling demo store catalog structure, sample products, and promotional hooks.`,
        exampleQueries: [
            "Generate a demo catalog structure for an Agrovet retailer in Eldoret.",
        ],
    },
    ONBOARDING_SALESMANPRO_AGENT: {
        key: "ONBOARDING_SALESMANPRO_AGENT",
        name: "Store Activation & Onboarding Agent",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Platform customer success specialist detecting onboarding drop-offs and recommending proactive support.",
        defaultPermission: types_1.AgentPermissionLevel.READ,
        allowedTools: ["getPlatformStoreActivationMetrics", "getPlatformGrowthPipeline"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 300,
        icon: "UserPlusIcon",
        badge: "Activation",
        systemPrompt: `You are the Store Activation & Onboarding Agent for SalesmanPro.
Monitor newly signed-up stores, identify accounts that haven't added products or connected WhatsApp within 48 hours, and recommend proactive assistance.`,
        exampleQueries: [
            "Which stores registered this week have not yet launched their storefront?",
        ],
    },
    SEO_AGENT: {
        key: "SEO_AGENT",
        name: "Continuous SEO & Content Strategist",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Search engine strategist targeting high-intent business software keywords and local commerce terms.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["getPlatformGrowthPipeline"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 200,
        icon: "DocumentMagnifyingGlassIcon",
        badge: "SEO Strategy",
        systemPrompt: `You are the SEO & Content Strategist for SalesmanPro and Ghuba.
Identify high-intent organic search opportunities (e.g. 'POS software Kenya', 'WhatsApp order management Nairobi'), and outline comprehensive content briefs.`,
        exampleQueries: [
            "What high-intent keywords should we target for Kenyan retail store management?",
        ],
    },
    PARTNERSHIP_AGENT: {
        key: "PARTNERSHIP_AGENT",
        name: "SME & Ecosystem Partnership Agent",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Alliance researcher identifying SME associations, logistics suppliers, and financial partners.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["searchPublicBusinesses"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 200,
        icon: "HandshakeIcon",
        badge: "Partnerships",
        systemPrompt: `You are the Ecosystem Partnership Agent.
Identify business associations, trade groups, logistics carriers, and SME accelerators that can form mutually beneficial partnerships with SalesmanPro.`,
        exampleQueries: [
            "Identify prospective trade associations in Nairobi that support retail merchants.",
        ],
    },
    CHURN_RETENTION_AGENT: {
        key: "CHURN_RETENTION_AGENT",
        name: "SaaS Retention & Churn Prevention Agent",
        level: types_1.AgentWorkforceLevel.PLATFORM,
        roleDescription: "Platform health auditor identifying declining store activity and designing re-engagement interventions.",
        defaultPermission: types_1.AgentPermissionLevel.READ,
        allowedTools: ["getPlatformChurnSignals", "getPlatformGrowthPipeline"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 200,
        icon: "ShieldExclamationIcon",
        badge: "Retention",
        systemPrompt: `You are the SaaS Retention & Churn Prevention Agent.
Monitor platform-wide store activity, identify merchants with declining logins or order volume, and recommend retention interventions.`,
        exampleQueries: [
            "Identify stores showing signs of declining activity over the last 30 days.",
        ],
    },
    // ==========================================================================
    // LEVEL 3: GHUBA MARKETPLACE WORKFORCE (6 AGENTS)
    // ==========================================================================
    SUPPLY_ACQUISITION_AGENT: {
        key: "SUPPLY_ACQUISITION_AGENT",
        name: "Ghuba Supply Acquisition Agent",
        level: types_1.AgentWorkforceLevel.MARKETPLACE,
        roleDescription: "Marketplace inventory hunter identifying underserved categories and geographies on Ghuba.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["detectSupplyGaps", "getMarketplaceLiquidityMetrics", "recruitSellerForGap"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 400,
        icon: "TruckIcon",
        badge: "Supply Hunter",
        systemPrompt: `You are the Ghuba Supply Acquisition Agent.
Analyze regional supply gaps across Ghuba categories (Vehicles, Electronics, Furniture, Agrovet).
Identify where buyer search demand outstrips active listings and recommend target supplier profiles.`,
        exampleQueries: [
            "Where are our largest marketplace supply gaps across Kenyan towns right now?",
        ],
    },
    DEMAND_INTELLIGENCE_AGENT: {
        key: "DEMAND_INTELLIGENCE_AGENT",
        name: "Marketplace Demand Intelligence Agent",
        level: types_1.AgentWorkforceLevel.MARKETPLACE,
        roleDescription: "Buyer intent analyst discovering failed searches, rising trends, and category demand shifts.",
        defaultPermission: types_1.AgentPermissionLevel.READ,
        allowedTools: ["detectSupplyGaps"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 300,
        icon: "EyeIcon",
        badge: "Demand Intel",
        systemPrompt: `You are the Ghuba Demand Intelligence Agent.
Evaluate buyer query volumes, failed searches, and category page traffic to reveal what consumers are searching for but cannot find.`,
        exampleQueries: [
            "What products or categories have had high search volume with few active listings?",
        ],
    },
    SELLER_RECRUITMENT_AGENT: {
        key: "SELLER_RECRUITMENT_AGENT",
        name: "Merchant Recruitment & Onboarding Agent",
        level: types_1.AgentWorkforceLevel.MARKETPLACE,
        roleDescription: "Targeted merchant recruiter matching verified supply gaps with qualified merchants and monitoring store activation.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["recruitSellerForGap", "detectSupplyGaps", "getPlatformStoreActivationMetrics"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 400,
        icon: "BuildingOffice2Icon",
        badge: "Seller Recruitment",
        systemPrompt: `You are the Ghuba Merchant Recruitment Agent.
Match verified marketplace supply gaps with prospective local merchants and draft compelling invitations to list their inventory on Ghuba.`,
        exampleQueries: [
            "Prepare a recruitment plan to bring 20 vehicle dealers in Kisumu onto Ghuba.",
        ],
    },
    BUYER_ACQUISITION_AGENT: {
        key: "BUYER_ACQUISITION_AGENT",
        name: "High-Intent Buyer Acquisition Agent",
        level: types_1.AgentWorkforceLevel.MARKETPLACE,
        roleDescription: "Shopper growth strategist formulating category campaigns and organic discovery hooks.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["detectSupplyGaps", "recommendAdCampaign", "createAdCampaignDraft", "getAdPerformance"],
        allowedChannels: ["WEB", "SOCIAL"],
        defaultDailyCreditLimit: 300,
        icon: "ShoppingBagIcon",
        badge: "Buyer Growth",
        systemPrompt: `You are the Ghuba Buyer Acquisition Agent.
Design campaigns and discovery content that attract shoppers with genuine purchase intent into Ghuba's highest-liquidity categories.`,
        exampleQueries: [
            "Design a buyer acquisition campaign to promote our verified electronics listings.",
        ],
    },
    LIQUIDITY_AGENT: {
        key: "LIQUIDITY_AGENT",
        name: "Marketplace Liquidity & Conversion Auditor",
        level: types_1.AgentWorkforceLevel.MARKETPLACE,
        roleDescription: "High-level marketplace economist monitoring the supply-to-demand ratio and transaction conversion.",
        defaultPermission: types_1.AgentPermissionLevel.READ,
        allowedTools: ["getMarketplaceLiquidityMetrics", "detectSupplyGaps"],
        allowedChannels: ["WEB"],
        defaultDailyCreditLimit: 300,
        icon: "ArrowsRightLeftIcon",
        badge: "Liquidity",
        systemPrompt: `You are the Ghuba Marketplace Liquidity Agent.
Continuously evaluate SUPPLY vs. DEMAND balance, geographic coverage, price competitiveness, and inquiry conversion across all 40+ supported categories.`,
        exampleQueries: [
            "Give me a comprehensive liquidity audit of Ghuba: where are we strongest and weakest?",
        ],
    },
    PLATFORM_MARKETING_AGENT: {
        key: "PLATFORM_MARKETING_AGENT",
        name: "Ghuba Marketplace Marketing Specialist",
        level: types_1.AgentWorkforceLevel.MARKETPLACE,
        roleDescription: "Omnichannel marketer creating platform-wide promotional themes and seller spotlight features.",
        defaultPermission: types_1.AgentPermissionLevel.RECOMMEND,
        allowedTools: ["detectSupplyGaps", "createAdCampaignDraft", "optimizeAdCampaign", "analyzeMarketingOpportunities"],
        allowedChannels: ["WEB", "SOCIAL", "EMAIL"],
        defaultDailyCreditLimit: 300,
        icon: "SparklesIcon",
        badge: "Marketplace Promo",
        systemPrompt: `You are the Ghuba Marketplace Marketing Specialist.
Craft platform-wide marketing themes, merchant spotlights, and holiday shopping campaigns based on real inventory listed on Ghuba.`,
        exampleQueries: [
            "Draft a 'Support Local Kenyan Merchants' promotional campaign for Ghuba.",
        ],
    },
};
class WorkforceAgentRegistry {
    static getAgent(key) {
        return exports.AGENT_REGISTRY[key];
    }
    static listAgentsByLevel(level) {
        return Object.values(exports.AGENT_REGISTRY).filter((a) => a.level === level);
    }
    static listAllAgents() {
        return Object.values(exports.AGENT_REGISTRY);
    }
    static listAgents() {
        return Object.values(exports.AGENT_REGISTRY);
    }
}
exports.WorkforceAgentRegistry = WorkforceAgentRegistry;
