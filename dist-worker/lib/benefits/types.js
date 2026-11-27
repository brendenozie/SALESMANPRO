"use strict";
/**
 * lib/benefits/types.ts
 *
 * Shared domain types, resource validation rules, and pure utilities for the
 * SalesmanPro & Ghuba Unified Grants, Offers, Coupons, Scholarships & Entitlements Engine.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.OBJECT_ID_REGEX = exports.RESOURCE_BENEFIT_POLICIES = void 0;
exports.isObjectId = isObjectId;
exports.roundMoney = roundMoney;
exports.normalizeCode = normalizeCode;
exports.normalizeEmail = normalizeEmail;
exports.generateBenefitSlug = generateBenefitSlug;
exports.generateAwardCode = generateAwardCode;
exports.generateCouponCode = generateCouponCode;
exports.inferListingResourceType = inferListingResourceType;
/**
 * Resource-specific benefit validation rules (Phase 8: Ghuba & Education).
 * Prevents automatic financial discounts from being applied to non-transactional
 * listings such as real estate / property enquiries or job posts.
 */
exports.RESOURCE_BENEFIT_POLICIES = {
    ALL: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: true,
        requiresTransactionalPrice: true,
        description: "General eligible resources",
    },
    MARKETPLACE_LISTING: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: false,
        requiresTransactionalPrice: true,
        description: "Ghuba / Storefront marketplace listings",
    },
    PRODUCT: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: false,
        requiresTransactionalPrice: true,
        description: "Physical marketplace products",
    },
    SERVICE: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: false,
        requiresTransactionalPrice: true,
        description: "Bookable marketplace services",
    },
    DIGITAL_PRODUCT: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: false,
        requiresTransactionalPrice: true,
        description: "Downloadable digital products & assets",
    },
    COURSE: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: true,
        requiresTransactionalPrice: false,
        description: "Online courses and training programmes",
    },
    CLASS: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: true,
        requiresTransactionalPrice: false,
        description: "Scheduled classes and live cohorts",
    },
    CATEGORY: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: true,
        requiresTransactionalPrice: true,
        description: "Category-wide benefits",
    },
    COLLECTION: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: true,
        requiresTransactionalPrice: true,
        description: "Collection-wide benefits",
    },
    EVENT_TICKET: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: false,
        requiresTransactionalPrice: true,
        description: "Event tickets and passes",
    },
    RENTAL: {
        allowsAutomaticFinancialDiscount: true,
        allowsCoupons: true,
        allowsGrants: true,
        allowsScholarships: false,
        requiresTransactionalPrice: true,
        description: "Rental bookings and equipment hire",
    },
    PROPERTY: {
        allowsAutomaticFinancialDiscount: false,
        allowsCoupons: false,
        allowsGrants: false,
        allowsScholarships: false,
        requiresTransactionalPrice: false,
        description: "Property listings (promotional enquiry only; no automatic financial checkout discount)",
    },
};
exports.OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
function isObjectId(value) {
    return Boolean(value && exports.OBJECT_ID_REGEX.test(value));
}
function roundMoney(value) {
    if (!Number.isFinite(value))
        return 0;
    return Math.round(value * 100) / 100;
}
function normalizeCode(code) {
    return String(code || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");
}
function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
}
function generateBenefitSlug(name) {
    const base = String(name || "programme")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48);
    const suffix = Math.random().toString(36).slice(2, 8);
    return `${base || "programme"}-${suffix}`;
}
function generateAwardCode(prefix = "AWD") {
    const ts = Date.now().toString(36).toUpperCase().slice(-5);
    const rand = Math.random().toString(36).toUpperCase().slice(2, 8);
    return `${prefix}-${ts}-${rand}`;
}
function generateCouponCode(prefix = "GHB") {
    const rand = Math.random().toString(36).toUpperCase().slice(2, 8);
    return `${prefix.toUpperCase().slice(0, 6)}${rand}`;
}
/**
 * Infers the canonical BenefitResourceType from a marketplace listing category/itemType.
 */
function inferListingResourceType(listing) {
    const cat = String(listing.category || "").toLowerCase();
    const txType = String(listing.listingTransactionType || "").toUpperCase();
    const itemType = String(listing.itemType || "").toUpperCase();
    if (listing.isDigital)
        return "DIGITAL_PRODUCT";
    if (cat.includes("property") || cat.includes("real estate") || cat.includes("land")) {
        return "PROPERTY";
    }
    if (cat.includes("event") || cat.includes("ticket"))
        return "EVENT_TICKET";
    if (cat.includes("rental") || txType === "RENT" || txType === "LEASE")
        return "RENTAL";
    if (itemType === "SERVICE" || cat.includes("service"))
        return "SERVICE";
    return "PRODUCT";
}
