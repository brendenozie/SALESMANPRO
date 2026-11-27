"use strict";
/**
 * lib/crm/acquisitionTemplates.ts
 *
 * Verified, human-written, segment-aware 6-step SalesmanPro Email Acquisition Sequence.
 *
 * Design Principles:
 * - Professional, warm, conversational, Kenyan/African + international business tone.
 * - Zero exaggerated claims, zero fabricated testimonials, zero fake "I researched your business" claims.
 * - Adapts naturally when businessType is known OR stays clean and relevant when unknown.
 * - Always includes a clear CTA to the dedicated SalesmanPro landing page + visible unsubscribe option.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SALESMANPRO_ACQUISITION_SEQUENCE = exports.DEFAULT_LANDING_PAGE_URL = void 0;
exports.extractSafeFirstName = extractSafeFirstName;
exports.getSegmentUseCaseCopy = getSegmentUseCaseCopy;
exports.personalizeAcquisitionMessage = personalizeAcquisitionMessage;
exports.DEFAULT_LANDING_PAGE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://salesmanpro.store").replace(/\/$/, "") +
    "/get-started";
/**
 * Cleanly extracts a human first name from a lead name (avoiding email strings or noisy tokens).
 */
function extractSafeFirstName(name) {
    if (!name)
        return "";
    const cleaned = name
        .replace(/\S+@\S+\.\S+/g, "") // strip accidentally appended emails like "Samwel smllantei@gmail.com"
        .replace(/\s+/g, " ")
        .trim();
    if (!cleaned)
        return "";
    const first = cleaned.split(" ")[0];
    if (!first ||
        first.length < 2 ||
        /\d/.test(first) ||
        ["undefined", "null", "none", "n/a", "unknown"].includes(first.toLowerCase())) {
        return "";
    }
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}
/**
 * Returns segment-specific value examples grounded strictly in verified SalesmanPro capabilities.
 */
function getSegmentUseCaseCopy(businessType) {
    const b = (businessType || "").trim().toLowerCase();
    if (b.includes("restaurant") || b.includes("food") || b.includes("cafe") || b.includes("bakery")) {
        return {
            segmentLabel: "food and hospitality business",
            challengeSnippet: "keeping orders organized between walk-in guests, online requests, and M-Pesa payments",
            useCaseParagraph: "For a restaurant or food business, SalesmanPro brings your menu website, online orders, in-store POS, kitchen display tracking, and M-Pesa or card checkout into one place — so orders don't get lost across chat threads.",
            relevantFeatures: ["Online Menu & Orders", "POS & Kitchen Display", "M-Pesa & Paystack Payments", "Customer CRM"],
        };
    }
    if (b.includes("salon") || b.includes("barber") || b.includes("spa") || b.includes("cleaning") || b.includes("service") || b.includes("repair")) {
        return {
            segmentLabel: "service business",
            challengeSnippet: "managing client bookings, staff schedules, follow-ups, and payments without manual spreadsheets",
            useCaseParagraph: "For a service business, SalesmanPro gives you a clean booking website, appointment scheduling, service job cards, client history, and M-Pesa or card payment links — so clients can book easily and your team stays organized.",
            relevantFeatures: ["Online Bookings & Calendar", "Service Job Cards", "Client History CRM", "M-Pesa & Payment Links"],
        };
    }
    if (b.includes("school") || b.includes("academy") || b.includes("college") || b.includes("course") || b.includes("training")) {
        return {
            segmentLabel: "education institution",
            challengeSnippet: "coordinating classes, student records, parent communication, and fee tracking across separate tools",
            useCaseParagraph: "For a school or training institute, SalesmanPro combines class and attendance management, student and parent portals, online course delivery, and fee tracking in one structured workspace.",
            relevantFeatures: ["School & Class Management", "Student & Parent Portals", "Online Courses (LMS)", "Fee & Payment Tracking"],
        };
    }
    if (b.includes("real estate") || b.includes("property")) {
        return {
            segmentLabel: "property business",
            challengeSnippet: "showcasing available listings professionally while keeping track of every buyer or tenant inquiry",
            useCaseParagraph: "For a real estate or property business, SalesmanPro lets you publish property listings on your own website, capture buyer and tenant inquiries directly into your CRM, and schedule follow-ups so serious prospects never slip through the cracks.",
            relevantFeatures: ["Business Website & Property Listings", "Lead & Inquiry CRM", "Follow-Up Tasks", "Payment Tracking"],
        };
    }
    if (b.includes("clinic") || b.includes("health") || b.includes("medical") || b.includes("dental")) {
        return {
            segmentLabel: "clinic or healthcare practice",
            challengeSnippet: "coordinating patient appointments, practitioner schedules, and billing smoothly",
            useCaseParagraph: "For a clinic, SalesmanPro provides structured appointment scheduling, practitioner calendars, a clean public website for inquiries, and organized administrative workflows.",
            relevantFeatures: ["Appointment Scheduling", "Clinic Workspace", "Business Website", "M-Pesa & Card Billing"],
        };
    }
    if (b.includes("retail") || b.includes("shop") || b.includes("store") || b.includes("fashion") || b.includes("electronics") || b.includes("furniture") || b.includes("agrovet") || b.includes("ecommerce")) {
        return {
            segmentLabel: "retail business",
            challengeSnippet: "keeping stock accurate across walk-in sales and online orders while tracking customers and payments",
            useCaseParagraph: "For a retail business, SalesmanPro connects your product catalog, inventory tracking, in-store POS, online storefront, and M-Pesa/card checkout — so every walk-in or online sale updates the same dashboard.",
            relevantFeatures: ["Online Storefront", "Inventory & Stock Audits", "In-Store POS", "M-Pesa & Paystack Payments"],
        };
    }
    // Neutral, broadly applicable copy when business type is unknown
    return {
        segmentLabel: "growing business",
        challengeSnippet: "juggling a website, customer inquiries, orders or bookings, and payments across disconnected apps",
        useCaseParagraph: "Whether you sell physical products, run a service business, manage bookings, or operate an institution, SalesmanPro brings your business website, sales/POS, M-Pesa and card payments, customer CRM, and day-to-day operations into one practical platform.",
        relevantFeatures: ["Business Website & Storefront", "POS & Order Management", "M-Pesa & Card Payments", "Built-in CRM & AI Assistant"],
    };
}
/**
 * The Verified 6-Email SalesmanPro Acquisition Campaign Sequence.
 * Recommended intervals: Day 0, Day 3, Day 7, Day 11, Day 16, Day 22.
 */
exports.SALESMANPRO_ACQUISITION_SEQUENCE = [
    {
        stepOrder: 1,
        name: "Email 1: Introduction & Practical Value",
        delayDays: 0,
        subject: "One place to manage your website, sales, and customers",
        subjectAlt: [
            "A simpler way to run your business online and in-person",
            "Meet SalesmanPro — built for growing businesses",
        ],
        previewText: "Website, online store, POS, M-Pesa payments, and customer management in one workspace.",
        headline: "Run your business from one connected workspace",
        body: `{{greeting}}

Many business owners end up juggling separate tools for their website, customer messages, sales tracking, and payments — which makes everyday operations harder than they need to be.

We built **SalesmanPro** to bring those essentials together in one practical platform:

• **Your Business Website & Online Store** — publish a professional site and showcase your products or services.
• **Sales, POS & Payments** — track walk-in and online orders with built-in M-Pesa and card payment support.
• **Customer & Lead Management** — keep customer records, inquiries, and follow-ups organized in one place.

If you'd like to see how it works or explore a setup tailored to your business, you can take a quick look here or simply reply to this email and our team will help you get started.`,
        ctaLabel: "Explore SalesmanPro",
        ctaUrl: "{{landingUrl}}",
    },
    {
        stepOrder: 2,
        name: "Email 2: Everyday Business Challenges & Solutions",
        delayDays: 3,
        subject: "Less manual follow-up, clearer visibility over your sales",
        subjectAlt: [
            "How businesses organize inventory, orders, and customer follow-ups",
            "Keeping your sales, payments, and customers in sync",
        ],
        previewText: "Practical tools for {{challengeSnippet}}.",
        headline: "Built for the everyday work behind a growing business",
        body: `{{greeting}}

One of the biggest time drains for any {{segmentLabel}} is {{challengeSnippet}}.

SalesmanPro is designed to simplify those daily workflows without complicated setup:

• **Track inventory and orders accurately** — know what is in stock, what has been ordered, and what needs fulfillment.
• **Accept payments smoothly** — support M-Pesa, card payments via Paystack, and shareable payment links.
• **Stay on top of customers** — log inquiries, set follow-up reminders, and keep full order or service history at your fingertips.

You don't have to adopt everything on day one — most businesses start with their storefront or POS and turn on additional modules as they grow.

Would you like a quick walkthrough, or prefer to explore the platform at your own pace?`,
        ctaLabel: "See How It Works",
        ctaUrl: "{{landingUrl}}",
    },
    {
        stepOrder: 3,
        name: "Email 3: Practical Business Use Case",
        delayDays: 4,
        subject: "How SalesmanPro fits a {{segmentLabel}}",
        subjectAlt: [
            "What a connected business setup looks like in practice",
            "A practical look at running operations on SalesmanPro",
        ],
        previewText: "See how SalesmanPro brings your website, payments, and CRM together.",
        headline: "Designed to match how your business actually operates",
        body: `{{greeting}}

Different businesses work differently — a retail shop doesn't operate the same way as a salon, a restaurant, or a school.

{{useCaseParagraph}}

Because SalesmanPro adapts to your business category, you only work with the tools that make sense for your team — without paying for or navigating clutter you don't need.

If you'd like to see the workspace layout for your specific business type, you can preview it and create your account in a few minutes.`,
        ctaLabel: "Start Your Workspace",
        ctaUrl: "{{landingUrl}}",
    },
    {
        stepOrder: 4,
        name: "Email 4: Built-In AI & Productivity Tools",
        delayDays: 4,
        subject: "Save hours each week with built-in AI business tools",
        subjectAlt: [
            "Draft product descriptions and customer updates faster",
            "Practical AI assistance built directly into your dashboard",
        ],
        previewText: "Use SalesmanPro's built-in AI assistant to draft content, summarize activity, and stay organized.",
        headline: "Practical AI assistance — always under your control",
        body: `{{greeting}}

Running a business leaves very little time for writing product descriptions, planning customer updates, or digging through reports.

SalesmanPro includes a built-in **AI Business Assistant** right inside your admin dashboard to help you:

• **Draft product descriptions and marketing messages** in seconds.
• **Summarize your sales, inventory, and customer pipeline** so you know what needs attention today.
• **Prepare follow-ups and tasks** while keeping you in full control — sensitive actions always wait for your approval.

It's designed to be a helpful daily assistant for busy owners and small teams, not another complicated tool to learn.`,
        ctaLabel: "Explore AI & Business Tools",
        ctaUrl: "{{landingUrl}}",
    },
    {
        stepOrder: 5,
        name: "Email 5: Guided Setup & Onboarding Invitation",
        delayDays: 5,
        subject: "We can help you set up your store or business website",
        subjectAlt: [
            "Ready to get your business online? We'll walk you through it",
            "Need a hand setting up SalesmanPro?",
        ],
        previewText: "Create your account, set up your store, add products or services, and configure payments with our team.",
        headline: "Getting started doesn't have to take weeks",
        body: `{{greeting}}

If you've been thinking about bringing your website, sales, or customer management into one place, our onboarding team can help you get set up step by step:

1. Create your SalesmanPro account and business workspace.
2. Choose your business category and website theme.
3. Add your products, services, or catalog (including bulk CSV import).
4. Configure M-Pesa or Paystack payments and publish your site.

You can start right now using the link below, or simply reply **"Help me set up"** to this email and we'll arrange a brief onboarding session.`,
        ctaLabel: "Create Your Account",
        ctaUrl: "{{landingUrl}}",
    },
    {
        stepOrder: 6,
        name: "Email 6: Respectful Final Follow-Up",
        delayDays: 6,
        subject: "Should we keep in touch, or close the loop for now?",
        subjectAlt: [
            "Quick final check-in from SalesmanPro",
            "No pressure — leaving the door open",
        ],
        previewText: "A brief final check-in so we don't clutter your inbox.",
        headline: "We respect your inbox",
        body: `{{greeting}}

I've sent a few notes about how SalesmanPro helps businesses manage their website, sales, payments, and customers in one place.

I don't want to clutter your inbox, so this will be my last follow-up for now.

• **Interested in exploring later?** You can visit SalesmanPro anytime whenever the timing is right.
• **Want a quick walkthrough now?** Just reply to this email and we'll be glad to help.
• **Prefer not to hear from us?** Click the unsubscribe link below and we'll remove you immediately.

Wishing you continued growth and success with your work.`,
        ctaLabel: "Visit SalesmanPro",
        ctaUrl: "{{landingUrl}}",
    },
];
/**
 * Renders a personalized email subject + body + plain-text unsubscribe footer
 * from verified lead data without forcing awkward placeholders.
 */
function personalizeAcquisitionMessage(template, lead) {
    const firstName = extractSafeFirstName(lead.contactName || lead.name);
    const greeting = firstName ? `Hi ${firstName},` : "Hello,";
    const businessName = (lead.businessName || lead.name || "your business").trim();
    const segment = getSegmentUseCaseCopy(lead.businessType);
    const landingUrl = lead.landingUrl || exports.DEFAULT_LANDING_PAGE_URL;
    const unsubscribeUrl = lead.unsubscribeUrl || "";
    const replaceTokens = (text) => text
        .replace(/{{greeting}}/g, greeting)
        .replace(/{{firstName}}/g, firstName || "there")
        .replace(/{{name}}/g, firstName || "there")
        .replace(/{{businessName}}/g, businessName)
        .replace(/{{segmentLabel}}/g, segment.segmentLabel)
        .replace(/{{challengeSnippet}}/g, segment.challengeSnippet)
        .replace(/{{useCaseParagraph}}/g, segment.useCaseParagraph)
        .replace(/{{city}}/g, lead.city || "your area")
        .replace(/{{landingUrl}}/g, landingUrl)
        .replace(/{{unsubscribeUrl}}/g, unsubscribeUrl);
    const subject = replaceTokens(template.subject);
    const headline = replaceTokens(template.headline || template.subject);
    const ctaUrl = replaceTokens(template.ctaUrl || landingUrl);
    let body = replaceTokens(template.body);
    if (unsubscribeUrl && !body.includes(unsubscribeUrl)) {
        body += `\n\n---\nYou are receiving this email from SalesmanPro. If you prefer not to receive future outreach, you can unsubscribe anytime: ${unsubscribeUrl}`;
    }
    return { subject, body, headline, ctaUrl };
}
