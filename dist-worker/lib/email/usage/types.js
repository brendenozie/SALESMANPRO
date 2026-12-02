"use strict";
/**
 * lib/email/usage/types.ts
 *
 * Types, default policies, default top-up packages, and category mapping helpers
 * for SalesmanPro's centralized Email Usage & Prepaid Top-Up Monetization System.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_EMAIL_PACKAGES = exports.DEFAULT_CATEGORY_POLICIES = void 0;
exports.resolveEmailBillingCategory = resolveEmailBillingCategory;
exports.computeFreePeriodBounds = computeFreePeriodBounds;
exports.computeCreditExpiryDate = computeCreditExpiryDate;
exports.DEFAULT_CATEGORY_POLICIES = {
    // Metered categories (consume free allowance, then paid credits)
    MARKETING: "METERED",
    PROMOTIONAL: "METERED",
    NEWSLETTER: "METERED",
    BULK_CUSTOMER: "METERED",
    BUSINESS_COMM: "METERED",
    GENERAL_NOTIFICATION: "METERED",
    // Protected transactional categories (never blocked by exhausted marketing credits)
    TRANSACTIONAL_AUTH: "PROTECTED_PLATFORM_FUNDED",
    TRANSACTIONAL_SECURITY: "PROTECTED_PLATFORM_FUNDED",
    TRANSACTIONAL_PAYMENT: "PROTECTED_PLATFORM_FUNDED",
    TRANSACTIONAL_ORDER: "PROTECTED_PLATFORM_FUNDED",
    TRANSACTIONAL_BOOKING: "PROTECTED_PLATFORM_FUNDED",
    SYSTEM: "PROTECTED_PLATFORM_FUNDED",
};
exports.DEFAULT_EMAIL_PACKAGES = [
    {
        name: "Starter",
        slug: "email-starter-500",
        description: "Ideal for small shops sending occasional customer updates and promotions (KES 0.30/email).",
        emailCredits: 500,
        price: 150,
        currency: "KES",
        isRecommended: false,
        isPromotional: false,
        isRecurringMonthly: false,
        expiryMode: "END_OF_MONTH",
        expiryDays: null,
        sortOrder: 1,
    },
    {
        name: "Launch Promo",
        slug: "email-launch-promo-1000",
        description: "Limited-time introductory bundle for stores getting started with email campaigns (KES 0.20/email).",
        emailCredits: 1000,
        price: 200,
        currency: "KES",
        isRecommended: false,
        isPromotional: true,
        promoLabel: "Launch Offer",
        isRecurringMonthly: false,
        expiryMode: "END_OF_MONTH",
        expiryDays: null,
        sortOrder: 2,
    },
    {
        name: "Growth",
        slug: "email-growth-2000",
        description: "Best value for growing stores running regular newsletters and campaigns — save 25% (KES 0.23/email).",
        emailCredits: 2000,
        price: 450,
        currency: "KES",
        isRecommended: true,
        isPromotional: false,
        isRecurringMonthly: false,
        expiryMode: "END_OF_MONTH",
        expiryDays: null,
        sortOrder: 3,
    },
    {
        name: "Business",
        slug: "email-business-5000",
        description: "High-capacity email bundle for active multi-channel businesses — save 37% (KES 0.19/email).",
        emailCredits: 5000,
        price: 950,
        currency: "KES",
        isRecommended: false,
        isPromotional: false,
        isRecurringMonthly: false,
        expiryMode: "END_OF_MONTH",
        expiryDays: null,
        sortOrder: 4,
    },
    {
        name: "Enterprise",
        slug: "email-enterprise-15000",
        description: "Maximum prepaid email volume with our lowest per-email rate — save 50% (KES 0.15/email).",
        emailCredits: 15000,
        price: 2250,
        currency: "KES",
        isRecommended: false,
        isPromotional: false,
        isRecurringMonthly: false,
        expiryMode: "END_OF_MONTH",
        expiryDays: null,
        sortOrder: 5,
    },
];
/**
 * Maps an incoming email's category + template + optional explicit billingCategory
 * to a canonical EmailBillingCategory.
 */
function resolveEmailBillingCategory(params) {
    if (params.billingCategory) {
        return params.billingCategory;
    }
    const tpl = params.template || "";
    const cat = params.category || "TRANSACTIONAL";
    // Protected auth & security templates always map to protected categories
    if (tpl === "ACCOUNT_VERIFICATION" || tpl === "PASSWORD_RESET") {
        return "TRANSACTIONAL_AUTH";
    }
    if (tpl === "BACKUP_ALERT" || tpl === "TEST_EMAIL") {
        return "SYSTEM";
    }
    if (tpl === "ORDER_CONFIRMED" || tpl === "ORDER_STATUS_UPDATE") {
        return "TRANSACTIONAL_ORDER";
    }
    // Marketing / newsletter / promotional templates
    if (tpl === "CUSTOM_NEWSLETTER") {
        return "NEWSLETTER";
    }
    if (tpl === "PROMOTIONAL_ANNOUNCEMENT") {
        return "PROMOTIONAL";
    }
    if (cat === "MARKETING") {
        return "MARKETING";
    }
    if (cat === "SYSTEM") {
        return "SYSTEM";
    }
    // Direct business communications (inbox, inquiries, messages)
    if (tpl === "DIRECT_MESSAGE" || tpl === "INQUIRY_REPLY") {
        return "BUSINESS_COMM";
    }
    // General transactional / customer notifications
    if (tpl === "WELCOME" || tpl === "CONTACT_SUBMISSION" || tpl === "SYSTEM_COMMUNICATION") {
        return "GENERAL_NOTIFICATION";
    }
    return "BUSINESS_COMM";
}
/**
 * Computes the UTC start and end bounds for a free allowance period.
 */
function computeFreePeriodBounds(frequency, now = new Date()) {
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    if (frequency === "NEVER") {
        return { start: now, end: null };
    }
    if (frequency === "MONTHLY") {
        return {
            start: new Date(Date.UTC(y, m, 1, 0, 0, 0, 0)),
            end: new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999)),
        };
    }
    // YEARLY (default launch policy)
    return {
        start: new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0)),
        end: new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999)),
    };
}
/**
 * Computes the expiration Date for purchased/granted paid credits.
 */
function computeCreditExpiryDate(mode, expiryDays, now = new Date()) {
    if (mode === "NEVER") {
        return null;
    }
    if (mode === "FIXED_DAYS") {
        const days = Math.max(1, Number(expiryDays || 30));
        return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    }
    // END_OF_MONTH (default launch policy)
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    return new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
}
