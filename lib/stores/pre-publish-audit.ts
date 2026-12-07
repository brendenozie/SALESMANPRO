/**
 * lib/stores/pre-publish-audit.ts
 *
 * Deterministic store readiness & pre-publish quality audit engine.
 * Shared by:
 * - CreateStoreForm Review step (Pre-Publish Quality Guardrails)
 * - Post-Launch Readiness Meter on /admin/[slug]
 *
 * 100% deterministic — never requires AI.
 */

import {
  getCategoryOnboardingConfig,
  isPlaceholderImageUrl,
  isWeakGenericPlaceholder,
} from "@/lib/stores/category-onboarding-registry";

export type AuditSeverity = "required" | "recommended" | "optional";

export interface ReadinessChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  severity: AuditSeverity;
  stepKey: string;
  hint?: string;
}

export interface StoreReadinessReport {
  score: number; // 0 - 100
  canPublish: boolean;
  requiredMissing: ReadinessChecklistItem[];
  recommendedMissing: ReadinessChecklistItem[];
  placeholderWarnings: Array<{
    field: string;
    message: string;
    stepKey: string;
  }>;
  checklist: ReadinessChecklistItem[];
}

const BRACKET_PLACEHOLDER_RX = /\[(?:X|1-2|3-7|24|Your Business Name|your-support-email)\]/i;

export function evaluateStoreReadiness(store: Record<string, any>): StoreReadinessReport {
  const cfg = getCategoryOnboardingConfig(store?.category, store?.variant);
  const name = (store?.name || "").trim();
  const slug = (store?.slug || "").trim();
  const category = (store?.category || "").trim();
  const variant = (store?.variant || "").trim();
  const email = (store?.contactEmail || "").trim();
  const phone = (store?.contactPhone || "").trim();
  const description = (store?.description || "").trim();
  const tagline = (store?.tagline || "").trim();
  const logoUrl = (store?.logoUrl || "").trim();

  const hasAddress =
    Boolean((store?.address || "").trim()) ||
    (Array.isArray(store?.addresses) &&
      store.addresses.some((a: any) => Boolean((a?.address || "").trim())));

  const hasSeo = Boolean(
    (store?.seo?.title || store?.SEO?.title || "").trim() &&
      (store?.seo?.description || store?.SEO?.description || "").trim()
  );

  const ps = store?.paymentSettings || store?.PaymentSettings;
  const hasPayment = Boolean(
    ps &&
      (ps.isMpesaEnabled ||
        ps.isStripeEnabled ||
        ps.isPaypalEnabled ||
        ps.isPaystackEnabled ||
        ps.isGhubaEnabled)
  );

  const hasPolicies = Array.isArray(store?.policies) && store.policies.length > 0;
  const hasSocial = Array.isArray(store?.socialLinks) && store.socialLinks.length > 0;
  const isAutomotive = cfg.archetype === "AUTOMOTIVE";

  const checklist: ReadinessChecklistItem[] = [
    {
      id: "name",
      label: "Business name set",
      completed: name.length >= 2 && !isWeakGenericPlaceholder(name),
      severity: "required",
      stepKey: "basic",
      hint: "Enter your real business or brand name.",
    },
    {
      id: "slug",
      label: "Valid store URL slug",
      completed: /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug),
      severity: "required",
      stepKey: "basic",
      hint: "Use lowercase letters, numbers, and hyphens.",
    },
    {
      id: "category",
      label: "Business category selected",
      completed: category.length > 0,
      severity: "required",
      stepKey: "businesscategory",
      hint: "Choose the category that best fits your business.",
    },
    {
      id: "contactEmail",
      label: "Contact email configured",
      completed: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      severity: "required",
      stepKey: "basic",
      hint: "Required for customer inquiries and order notifications.",
    },
    ...(isAutomotive
      ? [
          {
            id: "automotiveVariant",
            label: "Automotive specialization selected",
            completed: Boolean(variant && variant !== "Standard"),
            severity: "recommended" as AuditSeverity,
            stepKey: "variant",
            hint: "Choose Car Dealership vs Automotive Store so your showroom layout initializes properly.",
          },
        ]
      : []),
    {
      id: "description",
      label: "Business description written",
      completed: description.length >= 20 && !isWeakGenericPlaceholder(description),
      severity: "recommended",
      stepKey: "basic",
      hint: cfg.descriptionPromptHint,
    },
    {
      id: "phone",
      label: "WhatsApp / phone number added",
      completed: phone.length >= 7,
      severity: "recommended",
      stepKey: "basic",
      hint: "Helps customers reach you quickly via call or WhatsApp.",
    },
    {
      id: "logo",
      label: "Brand logo uploaded",
      completed: logoUrl.length > 0 && !isPlaceholderImageUrl(logoUrl),
      severity: "recommended",
      stepKey: "logo",
      hint: "Upload a logo or use a clean monogram fallback.",
    },
    ...(cfg.requiresPhysicalAddress
      ? [
          {
            id: "address",
            label: "Physical business location added",
            completed: hasAddress,
            severity: "recommended" as AuditSeverity,
            stepKey: "location",
            hint: `Recommended for ${cfg.displayName} businesses so customers can find you.`,
          },
        ]
      : []),
    {
      id: "seo",
      label: "SEO title & meta description configured",
      completed: hasSeo,
      severity: "recommended",
      stepKey: "seo",
      hint: "Improves search engine visibility and link previews.",
    },
    {
      id: "payment",
      label: "Payment method enabled",
      completed: hasPayment,
      severity: "recommended",
      stepKey: "payment",
      hint: "Enable M-Pesa, card payments, or Ghuba checkout.",
    },
    {
      id: "policies",
      label: "Store policies added",
      completed: hasPolicies,
      severity: "optional",
      stepKey: "policies",
      hint: "Add Terms, Privacy, and category-appropriate refund/delivery terms.",
    },
    {
      id: "social",
      label: "Social channels connected",
      completed: hasSocial,
      severity: "optional",
      stepKey: "social",
      hint: "Link WhatsApp, Instagram, Facebook, or TikTok.",
    },
  ];

  // Detect placeholder/sample content that should be reviewed before publishing
  const placeholderWarnings: StoreReadinessReport["placeholderWarnings"] = [];

  if (isWeakGenericPlaceholder(name)) {
    placeholderWarnings.push({
      field: "Store Name",
      message: `"${name}" looks like a generic placeholder. Replace it with your real business name.`,
      stepKey: "basic",
    });
  }
  if (isWeakGenericPlaceholder(tagline)) {
    placeholderWarnings.push({
      field: "Tagline",
      message: "Your tagline looks like a generic placeholder. Customize it for your brand.",
      stepKey: "basic",
    });
  }
  if (isWeakGenericPlaceholder(description)) {
    placeholderWarnings.push({
      field: "Description",
      message: "Your business description looks like sample placeholder text.",
      stepKey: "basic",
    });
  }
  if (Array.isArray(store?.heroSlides)) {
    const hasPlaceholderSlide = store.heroSlides.some(
      (s: any) => s?.imageUrl && isPlaceholderImageUrl(s.imageUrl)
    );
    if (hasPlaceholderSlide) {
      placeholderWarnings.push({
        field: "Hero Slides",
        message: "One or more hero slides use placeholder images (placehold.co).",
        stepKey: "hero",
      });
    }
  }
  if (Array.isArray(store?.policies)) {
    const hasBracketTokens = store.policies.some(
      (p: any) => typeof p?.content === "string" && BRACKET_PLACEHOLDER_RX.test(p.content)
    );
    if (hasBracketTokens) {
      placeholderWarnings.push({
        field: "Policies",
        message: "One or more policy templates still contain bracketed placeholders (e.g. [X] days).",
        stepKey: "policies",
      });
    }
  }

  // Weighted score: required (45%), recommended (45%), optional (10%)
  const weightMap: Record<AuditSeverity, number> = {
    required: 12,
    recommended: 8,
    optional: 4,
  };
  const totalWeight = checklist.reduce((sum, item) => sum + weightMap[item.severity], 0);
  const earnedWeight = checklist.reduce(
    (sum, item) => sum + (item.completed ? weightMap[item.severity] : 0),
    0
  );
  const rawScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 100;
  const penalty = Math.min(placeholderWarnings.length * 5, 20);
  const score = Math.max(0, Math.min(100, rawScore - penalty));

  const requiredMissing = checklist.filter((i) => i.severity === "required" && !i.completed);
  const recommendedMissing = checklist.filter((i) => i.severity === "recommended" && !i.completed);

  return {
    score,
    canPublish: requiredMissing.length === 0,
    requiredMissing,
    recommendedMissing,
    placeholderWarnings,
    checklist,
  };
}

/**
 * Generates a crisp, deterministic SVG data-URI monogram logo when a merchant
 * has not uploaded a custom logo yet. Zero external requests, zero AI.
 */
export function generateMonogramLogoDataUrl(
  storeName?: string | null,
  primaryColor = "#4F46E5"
): string {
  const clean = (storeName || "SP").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase();
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(primaryColor) ? primaryColor : "#4F46E5";
  const escaped = initials.replace(/[<>&"']/g, "");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="${safeColor}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Inter,system-ui,sans-serif" font-size="52" font-weight="800" letter-spacing="2">${escaped}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
