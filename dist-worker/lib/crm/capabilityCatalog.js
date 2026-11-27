"use strict";
/**
 * lib/crm/capabilityCatalog.ts
 *
 * Verified SalesmanPro Platform Capability Catalog.
 * Strictly grounded in actually implemented modules verified in the codebase.
 *
 * Governance Rule:
 * Outbound marketing copy and AI agents MUST ONLY present `OPERATIONAL`
 * capabilities as guaranteed benefits, and MUST accurately qualify
 * `OPERATIONAL_WITH_LIMITATIONS` or `BETA` capabilities. Never fabricate
 * unavailable features, testimonials, or case studies.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERIFIED_CAPABILITY_CATALOG = void 0;
exports.getCapabilitiesForVertical = getCapabilitiesForVertical;
exports.buildVerifiedCapabilityPromptContext = buildVerifiedCapabilityPromptContext;
exports.VERIFIED_CAPABILITY_CATALOG = [
    // 1. Business Management
    {
        id: "business_dashboard_analytics",
        category: "BUSINESS_MANAGEMENT",
        name: "Unified Business Dashboard & Analytics",
        status: "OPERATIONAL",
        verifiedPaths: ["app/admin/[slug]/analytics", "app/admin/[slug]/analytics-pro"],
        marketingSummary: "Track daily sales, orders, inventory health, customer activity, and business performance from one dashboard.",
        relevantVerticals: ["ALL"],
    },
    {
        id: "product_inventory_management",
        category: "BUSINESS_MANAGEMENT",
        name: "Product Catalog & Inventory Management",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/admin/[slug]/inventory/audit",
            "app/admin/[slug]/inventory/stock-transfer",
            "app/admin/[slug]/inventory/labels",
            "app/admin/[slug]/bulkcsvlistingsgenerator",
        ],
        marketingSummary: "Manage products, categories, stock levels, stock audits, multi-location stock transfers, barcode labels, and bulk CSV imports.",
        relevantVerticals: ["E-commerce", "Fashion Shop", "Furniture Shop", "Shoes Store", "Retail", "Wholesale"],
    },
    {
        id: "order_fulfillment_delivery",
        category: "BUSINESS_MANAGEMENT",
        name: "Order Management & Delivery Tracking",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/admin/[slug]/orders",
            "app/admin/[slug]/customerorders",
            "app/admin/[slug]/deliveries",
            "app/admin/[slug]/deliveries-dispatch",
        ],
        marketingSummary: "Track customer orders from checkout to fulfillment, manage delivery dispatch, and give customers order tracking.",
        relevantVerticals: ["E-commerce", "Restaurant & Food Delivery", "Retail", "Logistics"],
    },
    // 2. Ecommerce & Storefronts
    {
        id: "online_storefront_checkout",
        category: "ECOMMERCE",
        name: "Online Storefront & Checkout",
        status: "OPERATIONAL",
        verifiedPaths: ["app/site", "app/checkout", "app/stores", "app/ghuba"],
        marketingSummary: "Launch an online store with product listings, mobile-friendly checkout, and optional visibility on the Ghuba marketplace.",
        relevantVerticals: ["E-commerce", "Fashion Shop", "Furniture Shop", "Shoes Store", "Retail", "Online Sellers"],
    },
    {
        id: "website_builder_domains",
        category: "WEBSITES",
        name: "Business Website Builder & Custom Domains",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/admin/[slug]/website-builder",
            "app/admin/[slug]/companies-full-site",
            "app/api/custom-domain",
        ],
        marketingSummary: "Build and publish a responsive business website with customizable themes and connect your own custom domain.",
        relevantVerticals: ["ALL"],
    },
    // 3. Sales & Payments
    {
        id: "store_pos_kds",
        category: "SALES_AND_PAYMENTS",
        name: "Point of Sale (POS) & Receipt Printing",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/pos",
            "app/admin/[slug]/company-pos",
            "app/admin/[slug]/pos/kds",
            "app/admin/[slug]/settings/pos-hardware",
        ],
        marketingSummary: "Sell in-person with a fast POS interface, receipt printing, offline-aware workflows, and Kitchen Display System (KDS) support for restaurants.",
        relevantVerticals: ["E-commerce", "Retail", "Restaurant & Food Delivery", "Fashion Shop", "Service Provider"],
    },
    {
        id: "mpesa_paystack_payments",
        category: "SALES_AND_PAYMENTS",
        name: "M-Pesa, Paystack & Payment Links",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/api/mpesa",
            "app/api/paystack",
            "app/api/pay-links",
            "app/admin/[slug]/companyPaymentsDashboard",
        ],
        marketingSummary: "Accept M-Pesa and card payments (via Paystack), generate shareable payment links, and track settlements from one payments dashboard.",
        limitations: "Requires store payment gateway credentials to be configured during onboarding.",
        relevantVerticals: ["ALL"],
    },
    // 4. CRM & Customer Communication
    {
        id: "crm_leads_outreach",
        category: "CRM_AND_OUTREACH",
        name: "Built-In CRM, Lead Management & Multi-Channel Outreach",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/admin/[slug]/salesleads",
            "app/api/admin/leads",
            "app/api/admin/outreach",
            "lib/outreach",
        ],
        marketingSummary: "Organize customer leads, track follow-ups and tasks, convert prospects into customers or bookings, and communicate via Email, WhatsApp, and SMS.",
        limitations: "WhatsApp and SMS require store provider configuration; email uses platform or custom SMTP/domain settings.",
        relevantVerticals: ["ALL"],
    },
    {
        id: "whatsapp_business_inbox",
        category: "CRM_AND_OUTREACH",
        name: "WhatsApp Business Inbox & Templates",
        status: "OPERATIONAL_WITH_LIMITATIONS",
        verifiedPaths: [
            "app/admin/[slug]/whatsapp-inbox",
            "app/admin/[slug]/whatsapp-templates",
            "app/admin/[slug]/whatsapp-settings",
        ],
        marketingSummary: "Connect your WhatsApp Business API account to manage customer conversations and send approved templates.",
        limitations: "Requires connecting a Meta WhatsApp Business Cloud API account.",
        relevantVerticals: ["ALL"],
    },
    // 5. Services & Bookings
    {
        id: "service_bookings_job_cards",
        category: "SERVICES",
        name: "Appointments, Bookings & Service Job Cards",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/admin/[slug]/appointments",
            "app/admin/[slug]/services",
            "app/admin/[slug]/calendar",
            "app/admin/[slug]/client-history",
        ],
        marketingSummary: "Accept client bookings, schedule appointments and staff, track service job cards, and maintain full client service history.",
        relevantVerticals: [
            "Service Provider",
            "Booking & Appointments",
            "Consultant & Coach",
            "Fitness & Wellness",
            "Automotive",
            "Salon",
            "Barbershop",
            "Cleaning Services",
        ],
    },
    // 6. Education & Schools
    {
        id: "school_management_lms",
        category: "EDUCATION",
        name: "School Management & Online Courses (LMS)",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/admin/[slug]/classes",
            "app/admin/[slug]/attendance",
            "app/admin/[slug]/courses",
            "app/admin/[slug]/course-builder",
            "app/admin/[slug]/report-card",
            "app/school",
        ],
        marketingSummary: "Manage classes, attendance, report cards, student/parent portals, fee payments, and online courses from one system.",
        relevantVerticals: [
            "School Management",
            "Online Courses",
            "Training Institute",
            "Hybrid Education",
            "Educational & Online Courses",
        ],
    },
    // 7. Specialized Verticals
    {
        id: "clinic_healthcare_portal",
        category: "VERTICALS",
        name: "Clinic & Healthcare Scheduling",
        status: "OPERATIONAL_WITH_LIMITATIONS",
        verifiedPaths: ["app/admin/[slug]/dashboarddaktari", "app/doctor", "app/patient"],
        marketingSummary: "Manage clinic appointments, doctor schedules, and patient portals in a structured workspace.",
        limitations: "Intended for clinic administration and scheduling; clinics remain responsible for local health-data compliance.",
        relevantVerticals: ["Healthcare & Clinics"],
    },
    {
        id: "real_estate_property_listings",
        category: "VERTICALS",
        name: "Real Estate & Property Listings",
        status: "OPERATIONAL",
        verifiedPaths: ["app/api/properties", "app/admin/[slug]/salesleads"],
        marketingSummary: "Publish property listings on your business website and track buyer or tenant inquiries through your CRM.",
        relevantVerticals: ["Real Estate", "Property Management"],
    },
    {
        id: "blog_content_social",
        category: "WEBSITES",
        name: "Blog, Content Publishing & Social Scheduling",
        status: "OPERATIONAL",
        verifiedPaths: ["app/admin/[slug]/blogs", "app/admin/[slug]/social/calendar"],
        marketingSummary: "Publish SEO-friendly blog posts and organize your business social media calendar from your admin portal.",
        relevantVerticals: ["ALL"],
    },
    // 8. AI & Productivity
    {
        id: "ai_business_assistant_mascot",
        category: "AI_AND_PRODUCTIVITY",
        name: "AI Business Assistant (Selly Mascot) & AI Studio",
        status: "OPERATIONAL",
        verifiedPaths: [
            "app/admin/[slug]/ai-studio",
            "app/admin/[slug]/ai-workforce",
            "app/admin/[slug]/mascot/tasks",
            "lib/ai/mascot",
        ],
        marketingSummary: "Use built-in AI tools to draft product descriptions, generate marketing copy, summarize business performance, and get guided task assistance with human approval controls.",
        limitations: "Uses workspace AI credits; sensitive write actions require human approval before execution.",
        relevantVerticals: ["ALL"],
    },
];
/**
 * Returns verified operational capabilities relevant to a specific business category.
 */
function getCapabilitiesForVertical(businessType) {
    const normalized = (businessType || "").trim().toLowerCase();
    const operational = exports.VERIFIED_CAPABILITY_CATALOG.filter((c) => c.status === "OPERATIONAL" || c.status === "OPERATIONAL_WITH_LIMITATIONS");
    if (!normalized) {
        return operational.filter((c) => c.relevantVerticals.includes("ALL")).slice(0, 6);
    }
    const matched = operational.filter((c) => c.relevantVerticals.some((v) => v !== "ALL" && (normalized.includes(v.toLowerCase()) || v.toLowerCase().includes(normalized))));
    const universal = operational.filter((c) => c.relevantVerticals.includes("ALL"));
    return [...matched, ...universal].slice(0, 6);
}
/**
 * Formats verified capabilities into a strict grounding block for AI prompts
 * so AI marketing copy NEVER fabricates unsupported features.
 */
function buildVerifiedCapabilityPromptContext(businessType) {
    const caps = getCapabilitiesForVertical(businessType);
    return [
        "VERIFIED SALESMANPRO CAPABILITIES (ONLY reference these verified facts; do NOT invent features, fake case studies, or unverified metrics):",
        ...caps.map((c) => `- ${c.name} [${c.status}]: ${c.marketingSummary}${c.limitations ? ` (Note: ${c.limitations})` : ""}`),
    ].join("\n");
}
