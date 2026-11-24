/**
 * lib/benefits/types.ts
 *
 * Shared domain types, resource validation rules, and pure utilities for the
 * SalesmanPro & Ghuba Unified Grants, Offers, Coupons, Scholarships & Entitlements Engine.
 */

export type BenefitTypeValue =
  | "GRANT"
  | "SCHOLARSHIP"
  | "PROMOTION"
  | "COUPON_CAMPAIGN"
  | "SPONSORED_ACCESS"
  | "FREE_ACCESS"
  | "GROUP_ACCESS"
  | "REFERRAL_REWARD";

export type BenefitMechanismValue =
  | "PERCENTAGE_DISCOUNT"
  | "FIXED_DISCOUNT"
  | "FIXED_FUNDING"
  | "FULL_FUNDING"
  | "PARTIAL_FUNDING"
  | "FREE_ENROLLMENT"
  | "GROUP_ENTITLEMENT"
  | "BUNDLE_PRICING"
  | "EARLY_BIRD";

export type BenefitFundingModeValue =
  | "SELLER_DISCOUNT"
  | "SPONSOR_FUNDED"
  | "PLATFORM_FUNDED"
  | "CO_FUNDED";

export type BenefitResourceTypeValue =
  | "ALL"
  | "MARKETPLACE_LISTING"
  | "PRODUCT"
  | "SERVICE"
  | "DIGITAL_PRODUCT"
  | "COURSE"
  | "CLASS"
  | "CATEGORY"
  | "COLLECTION"
  | "EVENT_TICKET"
  | "RENTAL"
  | "PROPERTY";

export type BenefitEntitlementStatusValue =
  | "PENDING"
  | "RESERVED"
  | "ACTIVE"
  | "PARTIALLY_REDEEMED"
  | "COMPLETED"
  | "EXPIRED"
  | "REVOKED"
  | "REFUNDED";

export interface ResourceBenefitPolicy {
  allowsAutomaticFinancialDiscount: boolean;
  allowsCoupons: boolean;
  allowsGrants: boolean;
  allowsScholarships: boolean;
  requiresTransactionalPrice: boolean;
  description: string;
}

/**
 * Resource-specific benefit validation rules (Phase 8: Ghuba & Education).
 * Prevents automatic financial discounts from being applied to non-transactional
 * listings such as real estate / property enquiries or job posts.
 */
export const RESOURCE_BENEFIT_POLICIES: Record<BenefitResourceTypeValue, ResourceBenefitPolicy> = {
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

export interface AppliedBenefitItem {
  source: "PROGRAMME" | "COUPON" | "LEGACY_PROMO" | "AWARD";
  id: string;
  name: string;
  code?: string;
  benefitType: BenefitTypeValue;
  mechanism: BenefitMechanismValue;
  fundingMode: BenefitFundingModeValue;
  amount: number;
  sponsorId?: string | null;
  programmeId?: string | null;
}

export interface RejectedBenefitItem {
  source: "PROGRAMME" | "COUPON" | "LEGACY_PROMO" | "AWARD";
  id?: string;
  code?: string;
  reasonCode: string;
  message: string;
}

export interface ProgrammeAllocation {
  programmeId: string;
  sponsorId?: string | null;
  fundingMode: BenefitFundingModeValue;
  amount: number;
}

export interface BenefitLineInput {
  resourceType: BenefitResourceTypeValue;
  resourceId?: string | null;
  categoryId?: string | null;
  /** Authoritative server-computed line amount (after item-level discounts) */
  amount: number;
}

export interface BenefitLineResult extends BenefitLineInput {
  benefitAmount: number;
  payableAmount: number;
}

export interface BenefitPricingBreakdown {
  originalPrice: number;
  promotionalDiscount: number;
  couponDiscount: number;
  grantContribution: number;
  otherFunding: number;
  totalBenefitValue: number;
  taxAmount: number;
  finalPayableAmount: number;
  isZeroPayment: boolean;
  currency: string;
  appliedBenefits: AppliedBenefitItem[];
  rejectedBenefits: RejectedBenefitItem[];
  /** Per-programme amounts (needed to reserve/commit/release sponsor pools accurately) */
  programmeAllocations: ProgrammeAllocation[];
  /** Portion of grantContribution drawn from an explicit BenefitAward */
  awardAmount: number;
  lines: BenefitLineResult[];
}

export const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function isObjectId(value?: string | null): value is string {
  return Boolean(value && OBJECT_ID_REGEX.test(value));
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function normalizeCode(code?: string | null): string {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

export function normalizeEmail(email?: string | null): string {
  return String(email || "").trim().toLowerCase();
}

export function generateBenefitSlug(name: string): string {
  const base = String(name || "programme")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base || "programme"}-${suffix}`;
}

export function generateAwardCode(prefix = "AWD"): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 8);
  return `${prefix}-${ts}-${rand}`;
}

export function generateCouponCode(prefix = "GHB"): string {
  const rand = Math.random().toString(36).toUpperCase().slice(2, 8);
  return `${prefix.toUpperCase().slice(0, 6)}${rand}`;
}

/**
 * Infers the canonical BenefitResourceType from a marketplace listing category/itemType.
 */
export function inferListingResourceType(listing: {
  itemType?: string | null;
  category?: string | null;
  listingTransactionType?: string | null;
  isDigital?: boolean | null;
}): BenefitResourceTypeValue {
  const cat = String(listing.category || "").toLowerCase();
  const txType = String(listing.listingTransactionType || "").toUpperCase();
  const itemType = String(listing.itemType || "").toUpperCase();

  if (listing.isDigital) return "DIGITAL_PRODUCT";
  if (cat.includes("property") || cat.includes("real estate") || cat.includes("land")) {
    return "PROPERTY";
  }
  if (cat.includes("event") || cat.includes("ticket")) return "EVENT_TICKET";
  if (cat.includes("rental") || txType === "RENT" || txType === "LEASE") return "RENTAL";
  if (itemType === "SERVICE" || cat.includes("service")) return "SERVICE";
  return "PRODUCT";
}
