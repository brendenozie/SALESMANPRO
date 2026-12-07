/**
 * lib/stores/category-onboarding-registry.ts
 *
 * Centralized, extensible category configuration registry for SalesmanPro
 * store creation and editing.
 *
 * Bridges:
 * - SITE_CATEGORIES / CompanyCategory taxonomy
 * - STORE_CATEGORY_MAP product category mappings
 * - resolveCanonicalTemplate (including Automotive variant vs category distinction)
 * - Deterministic manual defaults (SEO, policies, theme palettes)
 * - Sample-data quality guardrails (placeholder & raw markdown detection)
 *
 * 100% deterministic — never requires an AI call.
 */

import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import { STORE_CATEGORY_MAP } from "@/constant/STORE_CATEGORY_MAP";

export type BusinessArchetype =
  | "RETAIL"
  | "FOOD_BEVERAGE"
  | "AUTOMOTIVE"
  | "SERVICE_BOOKING"
  | "HEALTHCARE"
  | "EDUCATION"
  | "FITNESS"
  | "LOGISTICS"
  | "NONPROFIT"
  | "MEDIA_CONTENT"
  | "REAL_ESTATE"
  | "HOSPITALITY";

export type SupportedPolicyType =
  | "TERMS"
  | "PRIVACY"
  | "RETURNS"
  | "SHIPPING"
  | "REFUND"
  | "CANCELLATION";

export type ContentOrigin =
  | "SYSTEM_DEFAULT"
  | "SAMPLE_DATA"
  | "USER_ENTERED"
  | "AI_SUGGESTED"
  | "VERIFIED";

export interface StoreCategoryOnboardingConfig {
  categoryId: string;
  displayName: string;
  archetype: BusinessArchetype;
  canonicalTemplateId: string;
  canonicalVariant: string;
  requiredFields: string[];
  optionalFields: string[];
  requiresPhysicalAddress: boolean;
  requiresShippingPolicy: boolean;
  relevantPolicyTypes: SupportedPolicyType[];
  mappedProductCategories: string[];
  defaultBranding: {
    primaryColor: string;
    secondaryColor: string;
    fontFamily: string;
    layoutStyle: string;
  };
  descriptionPromptHint: string;
}

const ARCHETYPE_RULES: Array<{
  archetype: BusinessArchetype;
  patterns: RegExp[];
}> = [
  {
    archetype: "AUTOMOTIVE",
    patterns: [/automotive/i, /car\s*dealer/i, /auto\s*parts/i, /vehicle/i, /motor/i],
  },
  {
    archetype: "FOOD_BEVERAGE",
    patterns: [/restaurant/i, /cafe/i, /bakery/i, /cake/i, /food/i, /catering/i, /bar\b/i, /lounge/i],
  },
  {
    archetype: "HEALTHCARE",
    patterns: [/health/i, /clinic/i, /hospital/i, /dental/i, /medical/i, /pharmacy/i, /wellness/i],
  },
  {
    archetype: "EDUCATION",
    patterns: [/school/i, /education/i, /academy/i, /course/i, /training/i, /tutor/i, /college/i, /university/i],
  },
  {
    archetype: "FITNESS",
    patterns: [/gym/i, /fitness/i, /yoga/i, /pilates/i, /crossfit/i, /martial/i],
  },
  {
    archetype: "LOGISTICS",
    patterns: [/logistics/i, /courier/i, /freight/i, /delivery/i, /moving/i, /transport/i],
  },
  {
    archetype: "NONPROFIT",
    patterns: [/non[-\s]?profit/i, /charity/i, /foundation/i, /ngo/i, /community/i, /church/i],
  },
  {
    archetype: "REAL_ESTATE",
    patterns: [/real\s*estate/i, /property/i, /properties/i, /housing/i, /rental/i],
  },
  {
    archetype: "HOSPITALITY",
    patterns: [/hotel/i, /resort/i, /travel/i, /tour/i, /safari/i, /airbnb/i, /lodge/i],
  },
  {
    archetype: "MEDIA_CONTENT",
    patterns: [/media/i, /entertainment/i, /podcast/i, /music/i, /studio/i, /photography/i, /events/i],
  },
  {
    archetype: "SERVICE_BOOKING",
    patterns: [
      /service/i,
      /salon/i,
      /barber/i,
      /spa/i,
      /booking/i,
      /consult/i,
      /agency/i,
      /legal/i,
      /law/i,
      /clean/i,
      /laundry/i,
      /repair/i,
      /security/i,
      /plumber/i,
      /electrician/i,
    ],
  },
];

export function resolveBusinessArchetype(
  category?: string | null,
  variant?: string | null
): BusinessArchetype {
  const combined = `${category || ""} ${variant || ""}`.trim();
  if (!combined) return "RETAIL";

  // Automotive Store (auto parts / accessories) behaves like physical retail + automotive specialization
  if (/automotive\s*store|auto\s*parts|automotive\s*accessories/i.test(variant || "")) {
    return "AUTOMOTIVE";
  }

  for (const rule of ARCHETYPE_RULES) {
    if (rule.patterns.some((rx) => rx.test(combined))) {
      return rule.archetype;
    }
  }
  return "RETAIL";
}

const ARCHETYPE_DEFAULTS: Record<
  BusinessArchetype,
  {
    requiredFields: string[];
    optionalFields: string[];
    requiresPhysicalAddress: boolean;
    requiresShippingPolicy: boolean;
    relevantPolicyTypes: SupportedPolicyType[];
    descriptionPromptHint: string;
  }
> = {
  RETAIL: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "logoUrl", "contactPhone", "shippingSettings"],
    requiresPhysicalAddress: false,
    requiresShippingPolicy: true,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "RETURNS", "SHIPPING"],
    descriptionPromptHint:
      "Describe the products you carry, who you serve, and how customers can order or receive delivery.",
  },
  FOOD_BEVERAGE: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "openingHours", "addresses", "contactPhone"],
    requiresPhysicalAddress: true,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "CANCELLATION", "REFUND"],
    descriptionPromptHint:
      "Share your cuisine style, signature dishes, dining options (dine-in, takeaway, delivery), and service hours.",
  },
  AUTOMOTIVE: {
    requiredFields: ["name", "slug", "category", "variant"],
    optionalFields: ["tagline", "description", "addresses", "contactPhone", "openingHours"],
    requiresPhysicalAddress: true,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "RETURNS"],
    descriptionPromptHint:
      "Describe your automotive specialization (dealership, vehicles, parts, or servicing), inspection standards, and customer support.",
  },
  SERVICE_BOOKING: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "openingHours", "contactPhone", "pricingTiers"],
    requiresPhysicalAddress: false,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "CANCELLATION", "REFUND"],
    descriptionPromptHint:
      "Outline your core services, booking process, service coverage area, and what clients can expect.",
  },
  HEALTHCARE: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "addresses", "openingHours", "contactPhone"],
    requiresPhysicalAddress: true,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "CANCELLATION"],
    descriptionPromptHint:
      "Describe your medical or wellness services, specialties, appointment booking process, and operating hours.",
  },
  EDUCATION: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "addresses", "contactEmail", "pricingTiers"],
    requiresPhysicalAddress: false,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "REFUND"],
    descriptionPromptHint:
      "Describe your educational levels, learning programs, admissions process, and institutional mission.",
  },
  FITNESS: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "addresses", "openingHours", "pricingTiers"],
    requiresPhysicalAddress: true,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "CANCELLATION", "REFUND"],
    descriptionPromptHint:
      "Describe your facility, training programs, membership plans, and coaching approach.",
  },
  LOGISTICS: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "contactPhone", "shippingSettings"],
    requiresPhysicalAddress: false,
    requiresShippingPolicy: true,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "SHIPPING", "CANCELLATION"],
    descriptionPromptHint:
      "Describe your delivery coverage zones, transit timelines, package handling, and tracking capabilities.",
  },
  NONPROFIT: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "contactEmail", "socialLinks"],
    requiresPhysicalAddress: false,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY"],
    descriptionPromptHint:
      "Share your mission, active community programs, and how supporters or volunteers can get involved.",
  },
  MEDIA_CONTENT: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "socialLinks", "pricingTiers"],
    requiresPhysicalAddress: false,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "REFUND"],
    descriptionPromptHint:
      "Describe your content, creative services, or media offerings and how audiences can subscribe or book.",
  },
  REAL_ESTATE: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "addresses", "contactPhone"],
    requiresPhysicalAddress: false,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY"],
    descriptionPromptHint:
      "Describe the property types you manage or list (residential, commercial, rentals) and your coverage regions.",
  },
  HOSPITALITY: {
    requiredFields: ["name", "slug", "category"],
    optionalFields: ["tagline", "description", "addresses", "contactPhone", "pricingTiers"],
    requiresPhysicalAddress: true,
    requiresShippingPolicy: false,
    relevantPolicyTypes: ["TERMS", "PRIVACY", "CANCELLATION", "REFUND"],
    descriptionPromptHint:
      "Describe your accommodations, travel packages, guest amenities, and booking policies.",
  },
};

/**
 * Returns the authoritative onboarding configuration for any category + variant.
 */
export function getCategoryOnboardingConfig(
  category?: string | null,
  variant?: string | null
): StoreCategoryOnboardingConfig {
  const safeCategory = (category || "Online Store").trim();
  const canonical = resolveCanonicalTemplate(safeCategory, variant || undefined);
  const archetype = resolveBusinessArchetype(safeCategory, variant);
  const archetypeCfg = ARCHETYPE_DEFAULTS[archetype];

  const mappedProductCategories =
    STORE_CATEGORY_MAP[safeCategory] ||
    STORE_CATEGORY_MAP[
      Object.keys(STORE_CATEGORY_MAP).find(
        (k) => k.toLowerCase() === safeCategory.toLowerCase()
      ) || ""
    ] ||
    [];

  return {
    categoryId: safeCategory.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    displayName: safeCategory,
    archetype,
    canonicalTemplateId: canonical.id,
    canonicalVariant: canonical.variant,
    requiredFields: archetypeCfg.requiredFields,
    optionalFields: archetypeCfg.optionalFields,
    requiresPhysicalAddress: archetypeCfg.requiresPhysicalAddress,
    requiresShippingPolicy: archetypeCfg.requiresShippingPolicy,
    relevantPolicyTypes: archetypeCfg.relevantPolicyTypes,
    mappedProductCategories,
    defaultBranding: {
      primaryColor: canonical.defaultTheme?.primaryColor || "#0F172A",
      secondaryColor: canonical.defaultTheme?.secondaryColor || "#3B82F6",
      fontFamily: canonical.defaultTheme?.bodyFont || "Inter, sans-serif",
      layoutStyle: "default",
    },
    descriptionPromptHint: archetypeCfg.descriptionPromptHint,
  };
}

/**
 * Generates deterministic, non-AI SEO metadata directly from business information.
 */
export function buildDeterministicSeoDefaults(input: {
  name?: string | null;
  category?: string | null;
  tagline?: string | null;
  description?: string | null;
}): { title: string; description: string; keywords: string[] } {
  const name = (input.name || "").trim();
  const category = (input.category || "Business").trim();
  const tagline = stripMarkdownBold(input.tagline || "").trim();
  const cleanDesc = stripMarkdownBold(input.description || "").trim();

  const title = name
    ? tagline && `${name} | ${tagline}`.length <= 60
      ? `${name} | ${tagline}`
      : `${name} | ${category}`.slice(0, 60)
    : `${category} Store`.slice(0, 60);

  const descriptionSource =
    cleanDesc.length >= 20
      ? cleanDesc
      : name
        ? `Explore ${name} for quality ${category.toLowerCase()} offerings, transparent service, and convenient online ordering.`
        : `Discover curated ${category.toLowerCase()} offerings and convenient online service.`;

  const description =
    descriptionSource.length > 155
      ? `${descriptionSource.slice(0, 152).trimEnd()}...`
      : descriptionSource;

  const keywords = Array.from(
    new Set(
      [
        name.toLowerCase(),
        category.toLowerCase(),
        `${category.toLowerCase()} online`,
      ].filter((k) => k.length > 1)
    )
  );

  return { title, description, keywords };
}

/**
 * Generates editable, neutral, category-appropriate policy templates without AI.
 * Clearly marks placeholders so merchants never accidentally publish fabricated legal claims.
 */
export function buildCategoryPolicyTemplates(input: {
  name?: string | null;
  category?: string | null;
  variant?: string | null;
  contactEmail?: string | null;
}): Array<{ type: SupportedPolicyType; title: string; content: string }> {
  const cfg = getCategoryOnboardingConfig(input.category, input.variant);
  const storeName = (input.name || "[Your Business Name]").trim();
  const contact = (input.contactEmail || "[your-support-email]").trim();

  const templates: Record<SupportedPolicyType, { title: string; content: string }> = {
    TERMS: {
      title: "Terms & Conditions",
      content: `These Terms & Conditions govern the use of ${storeName}'s website and services. By placing an order or booking with ${storeName}, you agree to provide accurate contact details and abide by our stated pricing and service terms. Review and customize this draft before publishing. Contact: ${contact}.`,
    },
    PRIVACY: {
      title: "Privacy Policy",
      content: `${storeName} collects only the information necessary to fulfill your orders, bookings, or inquiries (such as name, contact details, and delivery/service preferences). We do not sell customer data to third parties. For privacy requests, contact ${contact}.`,
    },
    RETURNS: {
      title: "Returns & Exchanges Policy",
      content: `Eligible items purchased from ${storeName} may be returned or exchanged within [X] days of receipt, provided they remain unused and in original condition. Contact ${contact} with your order reference to initiate a return.`,
    },
    SHIPPING: {
      title: "Shipping & Delivery Policy",
      content: `${storeName} processes orders within [1-2] business days. Delivery timelines and fees depend on your selected location and delivery method at checkout. For delivery inquiries, contact ${contact}.`,
    },
    REFUND: {
      title: "Refund Policy",
      content: `Approved refunds from ${storeName} are processed back to the original payment method within [3-7] business days after confirmation. Contact ${contact} for assistance.`,
    },
    CANCELLATION: {
      title: "Booking & Cancellation Policy",
      content: `Appointments or bookings with ${storeName} may be rescheduled or cancelled up to [24] hours prior to the scheduled time. Contact ${contact} to modify your booking.`,
    },
  };

  return cfg.relevantPolicyTypes.map((type) => ({
    type,
    ...templates[type],
  }));
}

/**
 * Detects placeholder / broken stock icon URLs that should NOT be saved as real merchant media.
 */
export function isPlaceholderImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  return (
    /placehold\.co/i.test(trimmed) ||
    /via\.placeholder\.com/i.test(trimmed) ||
    /placeholder\.com/i.test(trimmed) ||
    /icons8\.com\/\?size=100&id=118466/i.test(trimmed)
  );
}

/**
 * Removes raw Markdown bold syntax (`**text**`) from plain-text tagline/description defaults.
 */
export function stripMarkdownBold(text?: string | null): string {
  if (!text || typeof text !== "string") return "";
  return text.replace(/\*\*([^*]+)\*\*/g, "$1").trim();
}

const WEAK_PLACEHOLDER_PATTERNS: RegExp[] = [
  /^my\s+store$/i,
  /^welcome\s+to\s+my\s+store\.?$/i,
  /^best\s+products\s+at\s+affordable\s+prices\.?$/i,
  /lorem\s+ipsum/i,
  /^a\s+great\s+starting\s+point\.?$/i,
];

/**
 * Detects weak generic placeholder strings that should be flagged before publishing.
 */
export function isWeakGenericPlaceholder(text?: string | null): boolean {
  if (!text || typeof text !== "string") return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  return WEAK_PLACEHOLDER_PATTERNS.some((rx) => rx.test(trimmed));
}

/**
 * Cleans raw category sample data from `lib/defaultStoreData.ts` so:
 * 1. `placehold.co` hero slides are omitted (letting template-compiler's curated Unsplash slides apply).
 * 2. Raw `**markdown**` bold markers are stripped from tagline & description.
 * 3. Canonical template palette colors are used for `themeSettings`.
 */
export function sanitizeCategorySampleData(
  rawSample: any,
  category?: string | null,
  variant?: string | null
) {
  const cfg = getCategoryOnboardingConfig(category, variant);
  const cleanTagline = stripMarkdownBold(rawSample?.tagline);
  const cleanDescription = stripMarkdownBold(rawSample?.description);

  const cleanHeroSlides = Array.isArray(rawSample?.heroSlides)
    ? rawSample.heroSlides
        .filter((slide: any) => !isPlaceholderImageUrl(slide?.imageUrl))
        .map((slide: any) => ({
          ...slide,
          headline: stripMarkdownBold(slide?.headline || ""),
          subline: stripMarkdownBold(slide?.subline || ""),
        }))
    : [];

  return {
    ...rawSample,
    tagline: cleanTagline,
    description: cleanDescription,
    heroSlides: cleanHeroSlides,
    themeSettings: {
      ...cfg.defaultBranding,
      ...(rawSample?.themeSettings &&
      rawSample.themeSettings.primaryColor &&
      rawSample.themeSettings.primaryColor !== "#EA580C"
        ? rawSample.themeSettings
        : {}),
    },
    _contentOrigin: "SYSTEM_DEFAULT" as ContentOrigin,
  };
}
