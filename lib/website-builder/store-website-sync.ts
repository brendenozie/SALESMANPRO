/**
 * lib/website-builder/store-website-sync.ts
 *
 * Authoritative Bidirectional Content Synchronization Engine between:
 *   1. Company (Store Profile + Banner/FAQ/Testimonial/CoreValues/Promotion/SEO)
 *   2. Website (CompiledWebsiteConfig: draftConfig, publishedConfig, theme, navigation, pages)
 *
 * Architectural Contract:
 * - Company owns store identity, business details, commerce/operational settings,
 *   and canonical structured store content.
 * - Website owns visual page composition, multi-page structure, section ordering/visibility,
 *   design tokens, navigation, componentOverrides, and draft/published/revision lifecycle.
 * - Overlapping canonical content is deterministically synchronized:
 *   * Website Builder PUBLISH -> Company (syncWebsiteConfigToCompany)
 *   * Store Edit PUT -> Website draftConfig & publishedConfig (syncCompanyToWebsiteConfig)
 *   * Store Creation POST -> Initial Website compilation
 *   * Template Switching -> Preserves compatible user content (migrateWebsiteConfigToTemplate)
 */

import { CompiledWebsiteConfig, WebsitePageConfig, WebsiteSectionConfig } from "@/types/website-builder";
import { resolveCanonicalTemplate, TemplateDefinition } from "./template-registry";
import { compileWebsiteFromCompany } from "./template-compiler";

/* =========================================================================
   1. OVERRIDE MATCHING & GENERIC PLACEHOLDER GUARDS
   ========================================================================= */

const GENERIC_PLACEHOLDER_HEADLINES = new Set([
  "driving sustainable impact & innovation",
  "corporate hero banner",
  "experience excellence",
  "official store",
  "official authentic collection",
  "the art of gourmet dining",
  "savor every moment",
  "welcome",
]);

const GENERIC_PLACEHOLDER_SUBLINES = new Set([
  "delivering world-class solutions across sectors.",
  "discover premium products and exceptional service.",
  "experience exceptional quality and service.",
  "curated quality & exceptional value",
]);

export function isGenericPlaceholderHeadline(val?: string | null): boolean {
  if (!val || typeof val !== "string") return true;
  return GENERIC_PLACEHOLDER_HEADLINES.has(val.trim().toLowerCase());
}

export function isGenericPlaceholderSubline(val?: string | null): boolean {
  if (!val || typeof val !== "string") return true;
  return GENERIC_PLACEHOLDER_SUBLINES.has(val.trim().toLowerCase());
}

/**
 * Unwrap override value whether stored as a raw primitive or { value: ... }.
 */
function unwrapOverrideValue(raw: any): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const v = typeof raw === "object" && "value" in raw ? raw.value : raw;
  if (v === undefined || v === null) return undefined;
  const s = String(v);
  return s.trim().length > 0 ? s : undefined;
}

/**
 * Find the first matching override value across exact keys and suffix/regex patterns.
 */
export function findOverrideValue(
  overrides: Record<string, any> | undefined | null,
  exactKeys: string[],
  regexPatterns: RegExp[] = []
): string | undefined {
  if (!overrides || typeof overrides !== "object") return undefined;

  for (const key of exactKeys) {
    if (overrides[key] !== undefined) {
      const val = unwrapOverrideValue(overrides[key]);
      if (val !== undefined) return val;
    }
  }

  if (regexPatterns.length > 0) {
    const entries = Object.entries(overrides);
    for (const pattern of regexPatterns) {
      for (const [k, raw] of entries) {
        if (pattern.test(k)) {
          const val = unwrapOverrideValue(raw);
          if (val !== undefined) return val;
        }
      }
    }
  }

  return undefined;
}

/**
 * Resolve a hero slide field override for slide index `idx` across ALL canonical
 * and legacy target ID conventions:
 * - `<tpl>.home.hero.HeroSlider.slide-0.headline`
 * - `<tpl>.home.hero.slide0.headline`
 * - `<tpl>.home.hero.slides.0.headline`
 * - `home.hero-slider.slides.0.headline`
 * - `home.sec-hero.slides.0.headline`
 * - `slides.0.headline`
 * - `HeroSlider.slide0.headline` / `HeroSlider.slide-0.headline`
 * - And for idx === 0: `hero.headline`, `Hero.headline`, `*.home.hero.main.headline`, etc.
 */
export function findHeroSlideOverride(
  overrides: Record<string, any> | undefined | null,
  idx: number,
  fieldAliases: string[]
): string | undefined {
  if (!overrides || typeof overrides !== "object") return undefined;

  const exactKeys: string[] = [];
  const regexPatterns: RegExp[] = [];

  for (const field of fieldAliases) {
    const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    exactKeys.push(
      `home.hero-slider.slides.${idx}.${field}`,
      `home.sec-hero.slides.${idx}.${field}`,
      `slides.${idx}.${field}`,
      `HeroSlider.slide${idx}.${field}`,
      `HeroSlider.slide-${idx}.${field}`,
      `ghuba.home.hero.slides.${idx}.${field}`,
      `company-portfolio.home.hero.slide${idx}.${field}`,
      `company-portfolio-light.home.hero.slide${idx}.${field}`
    );

    if (idx === 0) {
      exactKeys.push(
        `hero.${field}`,
        `Hero.${field}`,
        `HeroSlider.${field}`,
        `hero-slider.${field}`,
        `RestaurantHero.${field}`,
        `ghuba.home.hero.${field}`
      );
    }

    // Match any canonical or scoped slide key: *.slides.0.field, *.slide0.field, *.slide-0.field
    regexPatterns.push(
      new RegExp(`(?:^|\\.)(?:slides\\.${idx}|slide-?${idx})\\.${escaped}$`, "i")
    );

    if (idx === 0) {
      // Match hero-level single-slide keys like <tpl>.home.hero.<Comp>.main.<field> or <tpl>.home.hero.<field>
      regexPatterns.push(
        new RegExp(`(?:^|\\.)hero[^.]*(?:\\.[^.]+){0,2}\\.${escaped}$`, "i")
      );
    }
  }

  return findOverrideValue(overrides, exactKeys, regexPatterns);
}

/**
 * Determine the highest slide index referenced in componentOverrides so we don't drop
 * slides edited via overrides beyond the base array length.
 */
export function getMaxOverrideSlideIndex(overrides: Record<string, any> | undefined | null): number {
  if (!overrides || typeof overrides !== "object") return -1;
  let maxIdx = -1;
  for (const key of Object.keys(overrides)) {
    const m = key.match(/(?:^|\.)(?:slides\.|slide-?)(\d+)\./i);
    if (m) {
      const idx = parseInt(m[1], 10);
      if (!isNaN(idx) && idx > maxIdx && idx < 20) {
        maxIdx = idx;
      }
    }
  }
  return maxIdx;
}

/* =========================================================================
   2. BUILDER -> COMPANY EXTRACTION & PERSISTENCE
   ========================================================================= */

export interface NormalizedHeroSlidePatch {
  type?: string | null;
  imageUrl?: string | null;
  productImageUrl?: string | null;
  headline?: string | null;
  subline?: string | null;
  ctaText?: string | null;
  ctaLink?: string | null;
  videoLink?: string | null;
  badgeText?: string | null;
  price?: string | null;
  endsAt?: Date | null;
  stats?: any;
  order: number;
  iconKey?: string | null;
  backgroundColor?: string | null;
  textColor?: string | null;
}

export interface StoreSyncPatch {
  companyFields: {
    name?: string;
    logoUrl?: string;
    bannerUrl?: string;
    tagline?: string;
    description?: string;
    contactPhone?: string;
    contactEmail?: string;
    address?: string;
    founderName?: string;
    founderQuote?: string;
    founderImage?: string;
    category?: string;
    variant?: string;
    themeSettings?: Record<string, any>;
  };
  heroSlides?: NormalizedHeroSlidePatch[];
  coreValues?: Array<{ title: string; description: string; icon: string }>;
  faqs?: Array<{ question: string; answer: string; order: number }>;
  testimonials?: Array<{
    quote: string;
    authorName: string;
    authorTitle?: string | null;
    avatarUrl?: string | null;
    rating?: number | null;
    order: number;
  }>;
  promotions?: Array<{
    title: string;
    description?: string | null;
    ctaText?: string | null;
    ctaLink?: string | null;
    bannerUrl?: string | null;
    badgeText?: string | null;
    price?: string | null;
    code?: string | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
    featureImage1?: string | null;
    featureImage2?: string | null;
    featureImage3?: string | null;
    perks?: any;
    trustLogos?: any;
    themePrimary?: string | null;
    themeSecondary?: string | null;
  }>;
  seo?: {
    title?: string | null;
    description?: string | null;
  };
}

function getHomepageFromConfig(config: CompiledWebsiteConfig): WebsitePageConfig | undefined {
  if (!Array.isArray(config.pages) || config.pages.length === 0) return undefined;
  return (
    config.pages.find((p) => p.isHomepage || p.slug === "home" || p.slug === "") ||
    config.pages[0]
  );
}

/**
 * Pure, deterministic extractor: derives all overlapping canonical Company fields
 * from a CompiledWebsiteConfig without losing untouched existing Company fields.
 */
export function extractStoreSyncPatchFromWebsiteConfig(
  config: CompiledWebsiteConfig,
  existingCompany?: any
): StoreSyncPatch {
  const ov = (config.componentOverrides || {}) as Record<string, any>;
  const companyFields: StoreSyncPatch["companyFields"] = {};

  // --- 1. Brand Identity (Name, Logo, Tagline) ---
  const brandName = findOverrideValue(
    ov,
    [
      "Header.brandName",
      "Header.storeName",
      "header.brandName",
      "header.storeName",
      "header.title",
      "global.global.header.Header.main.storeName",
      "global.global.header.Header.main.brandName",
    ],
    [/\.header\.[^.]+\.[^.]+\.(?:storeName|brandName)$/i]
  );
  if (brandName) {
    companyFields.name = brandName;
  } else if (
    config.storeName &&
    config.storeName.trim() &&
    config.storeName !== "Store" &&
    config.storeName !== existingCompany?.name
  ) {
    companyFields.name = config.storeName.trim();
  }

  const logoUrl = findOverrideValue(
    ov,
    [
      "Header.logoUrl",
      "header.logoUrl",
      "global.global.header.Header.main.logoUrl",
    ],
    [/\.header\.[^.]+\.[^.]+\.logoUrl$/i, /(?:^|\.)logoUrl$/i]
  );
  if (logoUrl) {
    companyFields.logoUrl = logoUrl;
  }

  const announcementText =
    findOverrideValue(
      ov,
      [
        "Header.announcementText",
        "header.announcementText",
        "global.global.header.Header.main.announcementText",
      ],
      [/\.announcementText$/i]
    ) ||
    (config.navigation?.headerSettings?.announcementBarText &&
    !config.navigation.headerSettings.announcementBarText.includes("Free Delivery on qualifying orders") &&
    !config.navigation.headerSettings.announcementBarText.includes("Free Delivery on orders over KES")
      ? config.navigation.headerSettings.announcementBarText.trim()
      : undefined);

  if (announcementText) {
    companyFields.tagline = announcementText;
  }

  // --- 2. Footer & Contact Overrides ---
  const footerBio = findOverrideValue(
    ov,
    [
      "Footer.bio",
      "footer.bio",
      "footer.description",
      "Footer.description",
      "global.global.footer.Footer.main.description",
      "global.global.footer.Footer.main.bio",
    ],
    [/\.footer\.[^.]+\.[^.]+\.(?:bio|description)$/i]
  );
  if (footerBio) {
    companyFields.description = footerBio;
  }

  const footerPhone = findOverrideValue(
    ov,
    [
      "Footer.contactPhone",
      "footer.contactPhone",
      "footer.phone",
      "Footer.phone",
      "global.global.footer.Footer.main.contactPhone",
      "global.global.footer.Footer.main.phone",
    ],
    [/\.footer\.[^.]+\.[^.]+\.(?:contactPhone|phone)$/i]
  );
  if (footerPhone) {
    companyFields.contactPhone = footerPhone;
  }

  const footerEmail = findOverrideValue(
    ov,
    [
      "Footer.contactEmail",
      "footer.contactEmail",
      "footer.email",
      "Footer.email",
      "global.global.footer.Footer.main.contactEmail",
      "global.global.footer.Footer.main.email",
    ],
    [/\.footer\.[^.]+\.[^.]+\.(?:contactEmail|email)$/i]
  );
  if (footerEmail) {
    companyFields.contactEmail = footerEmail;
  }

  const footerAddress = findOverrideValue(
    ov,
    [
      "Footer.address",
      "footer.address",
      "global.global.footer.Footer.main.address",
    ],
    [/\.footer\.[^.]+\.[^.]+\.address$/i]
  );
  if (footerAddress) {
    companyFields.address = footerAddress;
  }

  // --- 3. Theme Settings (Merge non-destructively with existing themeSettings) ---
  if (config.theme) {
    const existingTheme =
      existingCompany?.themeSettings && typeof existingCompany.themeSettings === "object"
        ? existingCompany.themeSettings
        : {};
    companyFields.themeSettings = {
      ...existingTheme,
      primaryColor: config.theme.primaryColor || existingTheme.primaryColor,
      secondaryColor: config.theme.secondaryColor || existingTheme.secondaryColor,
      accentColor: config.theme.accentColor || existingTheme.accentColor,
      backgroundColor: config.theme.backgroundColor || existingTheme.backgroundColor,
      surfaceColor: config.theme.surfaceColor || existingTheme.surfaceColor,
      textColor: config.theme.textColor || existingTheme.textColor,
      mutedTextColor: config.theme.mutedTextColor || existingTheme.mutedTextColor,
      borderColor: config.theme.borderColor || existingTheme.borderColor,
      fontFamily: config.theme.headingFont || existingTheme.fontFamily,
      headingFont: config.theme.headingFont || existingTheme.headingFont,
      bodyFont: config.theme.bodyFont || existingTheme.bodyFont,
      buttonRadius: config.theme.buttonRadius || existingTheme.buttonRadius,
      cardRadius: config.theme.cardRadius || existingTheme.cardRadius,
    };
  }

  // --- 4. Template Switching Sync (category / variant) ---
  if (config.templateKey && existingCompany) {
    const currentCanonical = resolveCanonicalTemplate(
      existingCompany.category,
      existingCompany.variant,
      existingCompany.website?.templateKey
    );
    const nextCanonical = resolveCanonicalTemplate(undefined, undefined, config.templateKey);
    if (
      nextCanonical &&
      nextCanonical.id !== currentCanonical.id &&
      nextCanonical.id !== "default-site@v1"
    ) {
      if (nextCanonical.category) companyFields.category = nextCanonical.category;
      if (nextCanonical.variant) companyFields.variant = nextCanonical.variant;
    }
  }

  // --- 5. Homepage Sections Extraction ---
  const homePage = getHomepageFromConfig(config);
  const allSections: WebsiteSectionConfig[] = homePage?.sections || [];

  let heroSlidesPatch: NormalizedHeroSlidePatch[] | undefined;
  let coreValuesPatch: StoreSyncPatch["coreValues"];
  let faqsPatch: StoreSyncPatch["faqs"];
  let testimonialsPatch: StoreSyncPatch["testimonials"];
  let promotionsPatch: StoreSyncPatch["promotions"];

  const existingSlides: any[] = Array.isArray(existingCompany?.heroSlides)
    ? existingCompany.heroSlides
    : [];

  for (const sec of allSections) {
    if (!sec || !sec.content || typeof sec.content !== "object") continue;
    const key = `${sec.type || ""} ${sec.id || ""} ${(sec as any).component || ""}`.toLowerCase();
    const c = sec.content as Record<string, any>;

    // --- HERO SECTION ---
    if (key.includes("hero")) {
      const rawSlides = Array.isArray(c.slides) && c.slides.length > 0
        ? c.slides
        : Array.isArray(c.heroSlides) && c.heroSlides.length > 0
        ? c.heroSlides
        : [];

      const maxOverrideIdx = getMaxOverrideSlideIndex(ov);
      const slideCount = Math.max(rawSlides.length, existingSlides.length, maxOverrideIdx + 1);

      if (slideCount > 0) {
        const mergedSlides: NormalizedHeroSlidePatch[] = [];
        for (let idx = 0; idx < slideCount; idx++) {
          const s = rawSlides[idx] || {};
          const dbSlide = existingSlides[idx] || {};

          const headlineOv = findHeroSlideOverride(ov, idx, ["headline", "title"]);
          const sublineOv = findHeroSlideOverride(ov, idx, ["subline", "eyebrow", "description", "subtitle"]);
          const badgeOv = findHeroSlideOverride(ov, idx, ["badgeText", "badge"]);
          const ctaTextOv = findHeroSlideOverride(ov, idx, ["ctaText", "primaryButtonText", "buttonText"]);
          const ctaLinkOv = findHeroSlideOverride(ov, idx, ["ctaLink", "primaryButtonUrl", "buttonUrl"]);
          const imageOv = findHeroSlideOverride(ov, idx, ["imageUrl", "image", "bgImage"]);
          const productImageOv = findHeroSlideOverride(ov, idx, ["productImageUrl"]);
          const priceOv = findHeroSlideOverride(ov, idx, ["price"]);

          // For slide 0, also consider direct hero content properties if non-generic
          const directHeadline =
            idx === 0 && !isGenericPlaceholderHeadline(c.headline || c.title)
              ? c.headline || c.title
              : undefined;
          const directSubline =
            idx === 0 && !isGenericPlaceholderSubline(c.subline || c.description || c.eyebrow)
              ? c.subline || c.description || c.eyebrow
              : undefined;
          const directCtaText = idx === 0 ? c.ctaText || c.primaryButtonText : undefined;
          const directCtaLink = idx === 0 ? c.ctaLink || c.primaryButtonUrl : undefined;
          const directImageUrl = idx === 0 ? c.imageUrl : undefined;
          const directBadge = idx === 0 ? c.badgeText : undefined;

          const rawSlideHeadline =
            !isGenericPlaceholderHeadline(s.headline || s.title)
              ? s.headline || s.title
              : undefined;
          const rawSlideSubline =
            !isGenericPlaceholderSubline(s.subline || s.eyebrow || s.description)
              ? s.subline || s.eyebrow || s.description
              : undefined;

          // Precedence: explicit componentOverride > structured slide array > direct section content > existing DB slide
          const headline = headlineOv || rawSlideHeadline || directHeadline || dbSlide.headline || s.headline || s.title || "";
          const subline = sublineOv || rawSlideSubline || directSubline || dbSlide.subline || s.subline || s.eyebrow || "";
          const ctaText = ctaTextOv || s.ctaText || s.primaryButtonText || directCtaText || dbSlide.ctaText || "";
          const ctaLink = ctaLinkOv || s.ctaLink || s.primaryButtonUrl || directCtaLink || dbSlide.ctaLink || "";
          const imageUrl = imageOv || s.imageUrl || directImageUrl || dbSlide.imageUrl || "";
          const badgeText = badgeOv || s.badgeText || directBadge || dbSlide.badgeText || "";
          const productImageUrl = productImageOv || s.productImageUrl || dbSlide.productImageUrl || null;
          const price = priceOv || s.price || dbSlide.price || null;

          let parsedEndsAt: Date | null = null;
          const rawEndsAt = s.endsAt || dbSlide.endsAt;
          if (rawEndsAt) {
            const d = new Date(rawEndsAt);
            if (!isNaN(d.getTime())) parsedEndsAt = d;
          }

          mergedSlides.push({
            type: s.type || dbSlide.type || "image",
            imageUrl,
            productImageUrl,
            headline,
            subline,
            ctaText,
            ctaLink,
            videoLink: s.videoLink ?? dbSlide.videoLink ?? null,
            badgeText,
            price,
            endsAt: parsedEndsAt,
            stats: s.stats ?? dbSlide.stats ?? null,
            order: typeof s.order === "number" ? s.order : idx,
            iconKey: s.iconKey ?? dbSlide.iconKey ?? null,
            backgroundColor: s.backgroundColor ?? dbSlide.backgroundColor ?? null,
            textColor: s.textColor ?? dbSlide.textColor ?? null,
          });
        }
        heroSlidesPatch = mergedSlides;
      }
    }

    // --- ABOUT / STORY / FOUNDER ---
    else if (
      key.includes("about") ||
      key.includes("story") ||
      key.includes("founder") ||
      sec.type === "imageWithText"
    ) {
      const aboutDesc = c.description || c.story || c.bio;
      if (
        aboutDesc &&
        typeof aboutDesc === "string" &&
        !aboutDesc.includes("We are dedicated to bringing you authentic, high quality products.") &&
        !companyFields.description
      ) {
        companyFields.description = aboutDesc;
      }
      if (c.founderName || c.ownerName) {
        companyFields.founderName = String(c.founderName || c.ownerName);
      }
      if (c.founderQuote) {
        companyFields.founderQuote = String(c.founderQuote);
      }
      if (c.founderImage) {
        companyFields.founderImage = String(c.founderImage);
      }
      if (
        c.imageUrl &&
        typeof c.imageUrl === "string" &&
        !c.imageUrl.includes("images.unsplash.com/photo-1556742049") &&
        !c.imageUrl.includes("images.unsplash.com/photo-1441986300917")
      ) {
        companyFields.bannerUrl = c.imageUrl;
      }
    }

    // --- FEATURES / CORE VALUES ---
    else if (
      key.includes("feature") ||
      key.includes("value") ||
      key.includes("why") ||
      sec.type === "featuresBadges"
    ) {
      const rawItems = c.badges || c.items || c.features || c.values || c.coreValues;
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        coreValuesPatch = rawItems
          .filter((item: any) => item && (item.title || item.headline || item.name))
          .map((item: any, idx: number) => {
            const titleOv =
              ov[`home.features.items.${idx}.title`] ||
              ov[`features.items.${idx}.title`] ||
              ov[`CoreValues.${idx}.title`];
            const descOv =
              ov[`home.features.items.${idx}.description`] ||
              ov[`features.items.${idx}.description`] ||
              ov[`CoreValues.${idx}.description`];
            return {
              title: String(titleOv || item.title || item.headline || item.name),
              description: String(descOv || item.description || item.subline || item.text || ""),
              icon: String(item.icon || "shield"),
            };
          });
      }
    }

    // --- TESTIMONIALS ---
    else if (key.includes("testimonial") || key.includes("review") || sec.type === "testimonials") {
      const rawItems = c.testimonials || c.items || c.reviews;
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        testimonialsPatch = rawItems
          .filter((t: any) => t && (t.quote || t.content || t.text))
          .map((t: any, idx: number) => {
            const quoteOv =
              ov[`home.testimonials.items.${idx}.quote`] ||
              ov[`testimonials.${idx}.quote`];
            const nameOv =
              ov[`home.testimonials.items.${idx}.name`] ||
              ov[`testimonials.${idx}.name`] ||
              ov[`testimonials.${idx}.author`];
            const roleOv =
              ov[`home.testimonials.items.${idx}.role`] ||
              ov[`testimonials.${idx}.role`];
            return {
              quote: String(quoteOv || t.quote || t.content || t.text),
              authorName: String(nameOv || t.author || t.authorName || t.name || `Customer ${idx + 1}`),
              authorTitle: roleOv || t.role || t.authorTitle || null,
              avatarUrl: t.avatarUrl || t.avatar || t.imageUrl || null,
              rating: typeof t.rating === "number" ? Math.min(5, Math.max(1, Math.round(t.rating))) : 5,
              order: idx,
            };
          });
      }
    }

    // --- FAQS ---
    else if (key.includes("faq") || sec.type === "faq") {
      const rawItems = c.faqs || c.items || c.questions;
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        faqsPatch = rawItems
          .filter((f: any) => f && (f.question || f.q) && (f.answer || f.a))
          .map((f: any, idx: number) => {
            const qOv = ov[`home.faqs.items.${idx}.question`] || ov[`faqs.${idx}.question`];
            const aOv = ov[`home.faqs.items.${idx}.answer`] || ov[`faqs.${idx}.answer`];
            return {
              question: String(qOv || f.question || f.q),
              answer: String(aOv || f.answer || f.a),
              order: idx,
            };
          });
      }
    }

    // --- PROMOTIONS / CTA BANNER ---
    else if (key.includes("promo") || key.includes("deal") || sec.type === "ctaBanner") {
      const existingPromos: any[] = Array.isArray(existingCompany?.promotions)
        ? existingCompany.promotions
        : [];
      const rawPromos = Array.isArray(c.promotions) && c.promotions.length > 0
        ? c.promotions
        : Array.isArray(c.items) && c.items.length > 0
        ? c.items
        : null;

      if (rawPromos) {
        promotionsPatch = rawPromos.map((p: any, idx: number) => {
          const prev = existingPromos[idx] || {};
          const titleOv = ov[`home.promo-section.promotions.${idx}.title`] || ov[`promotions.${idx}.title`];
          const descOv = ov[`home.promo-section.promotions.${idx}.description`] || ov[`promotions.${idx}.description`];
          const bannerOv = ov[`home.promo-section.promotions.${idx}.bannerUrl`] || ov[`promotions.${idx}.bannerUrl`];
          const ctaTextOv = ov[`home.promo-section.promotions.${idx}.ctaText`] || ov[`promotions.${idx}.ctaText`];
          const ctaLinkOv = ov[`home.promo-section.promotions.${idx}.ctaLink`] || ov[`promotions.${idx}.ctaLink`];

          return {
            title: String(titleOv || p.title || prev.title || "Special Offer"),
            description: descOv ?? p.description ?? prev.description ?? null,
            ctaText: ctaTextOv ?? p.ctaText ?? prev.ctaText ?? null,
            ctaLink: ctaLinkOv ?? p.ctaLink ?? prev.ctaLink ?? null,
            bannerUrl: bannerOv ?? p.bannerUrl ?? p.imageUrl ?? prev.bannerUrl ?? null,
            badgeText: p.badgeText ?? prev.badgeText ?? null,
            price: p.price ?? prev.price ?? null,
            code: p.code ?? prev.code ?? null,
            startsAt: prev.startsAt ? new Date(prev.startsAt) : null,
            endsAt: prev.endsAt ? new Date(prev.endsAt) : null,
            featureImage1: prev.featureImage1 ?? null,
            featureImage2: prev.featureImage2 ?? null,
            featureImage3: prev.featureImage3 ?? null,
            perks: prev.perks ?? [],
            trustLogos: prev.trustLogos ?? [],
            themePrimary: prev.themePrimary ?? null,
            themeSecondary: prev.themeSecondary ?? null,
          };
        });
      } else if (
        sec.type === "ctaBanner" &&
        existingPromos.length > 0 &&
        c.title &&
        c.title !== "Special Deals & Seasonal Discounts"
      ) {
        // Update the first promotion from ctaBanner if customized
        const first = existingPromos[0];
        promotionsPatch = [
          {
            title: String(c.title),
            description: c.description ?? first.description ?? null,
            ctaText: c.buttonText ?? first.ctaText ?? null,
            ctaLink: c.buttonUrl ?? first.ctaLink ?? null,
            bannerUrl: c.backgroundImageUrl || first.bannerUrl || null,
            badgeText: c.badgeText ?? first.badgeText ?? null,
            price: first.price ?? null,
            code: first.code ?? null,
            startsAt: first.startsAt ? new Date(first.startsAt) : null,
            endsAt: first.endsAt ? new Date(first.endsAt) : null,
            featureImage1: first.featureImage1 ?? null,
            featureImage2: first.featureImage2 ?? null,
            featureImage3: first.featureImage3 ?? null,
            perks: first.perks ?? [],
            trustLogos: first.trustLogos ?? [],
            themePrimary: first.themePrimary ?? null,
            themeSecondary: first.themeSecondary ?? null,
          },
          ...existingPromos.slice(1).map((p: any) => ({
            title: p.title || "Special Offer",
            description: p.description ?? null,
            ctaText: p.ctaText ?? null,
            ctaLink: p.ctaLink ?? null,
            bannerUrl: p.bannerUrl ?? null,
            badgeText: p.badgeText ?? null,
            price: p.price ?? null,
            code: p.code ?? null,
            startsAt: p.startsAt ? new Date(p.startsAt) : null,
            endsAt: p.endsAt ? new Date(p.endsAt) : null,
            featureImage1: p.featureImage1 ?? null,
            featureImage2: p.featureImage2 ?? null,
            featureImage3: p.featureImage3 ?? null,
            perks: p.perks ?? [],
            trustLogos: p.trustLogos ?? [],
            themePrimary: p.themePrimary ?? null,
            themeSecondary: p.themeSecondary ?? null,
          })),
        ];
      }
    }

    // --- CONTACT SECTION ---
    else if (key.includes("contact") || key.includes("location")) {
      if (c.phone && !companyFields.contactPhone) companyFields.contactPhone = String(c.phone);
      if (c.email && !companyFields.contactEmail) companyFields.contactEmail = String(c.email);
      if (c.address && !companyFields.address) companyFields.address = String(c.address);
    }
  }

  // Fallback: if no hero section existed in pages but hero componentOverrides exist
  if (!heroSlidesPatch && getMaxOverrideSlideIndex(ov) >= 0) {
    const count = Math.max(existingSlides.length, getMaxOverrideSlideIndex(ov) + 1);
    heroSlidesPatch = [];
    for (let idx = 0; idx < count; idx++) {
      const dbSlide = existingSlides[idx] || {};
      heroSlidesPatch.push({
        type: dbSlide.type || "image",
        imageUrl: findHeroSlideOverride(ov, idx, ["imageUrl", "image", "bgImage"]) || dbSlide.imageUrl || "",
        productImageUrl: findHeroSlideOverride(ov, idx, ["productImageUrl"]) || dbSlide.productImageUrl || null,
        headline: findHeroSlideOverride(ov, idx, ["headline", "title"]) || dbSlide.headline || "",
        subline: findHeroSlideOverride(ov, idx, ["subline", "eyebrow", "description"]) || dbSlide.subline || "",
        ctaText: findHeroSlideOverride(ov, idx, ["ctaText", "primaryButtonText"]) || dbSlide.ctaText || "",
        ctaLink: findHeroSlideOverride(ov, idx, ["ctaLink", "primaryButtonUrl"]) || dbSlide.ctaLink || "",
        videoLink: dbSlide.videoLink ?? null,
        badgeText: findHeroSlideOverride(ov, idx, ["badgeText", "badge"]) || dbSlide.badgeText || "",
        price: findHeroSlideOverride(ov, idx, ["price"]) || dbSlide.price || null,
        endsAt: dbSlide.endsAt ? new Date(dbSlide.endsAt) : null,
        stats: dbSlide.stats ?? null,
        order: idx,
        iconKey: dbSlide.iconKey ?? null,
        backgroundColor: dbSlide.backgroundColor ?? null,
        textColor: dbSlide.textColor ?? null,
      });
    }
  }

  // --- 6. Homepage SEO ---
  let seoPatch: StoreSyncPatch["seo"];
  if (homePage?.seo && (homePage.seo.metaTitle || homePage.seo.metaDescription)) {
    seoPatch = {
      title: homePage.seo.metaTitle || existingCompany?.SEO?.title || null,
      description: homePage.seo.metaDescription || existingCompany?.SEO?.description || null,
    };
  }

  return {
    companyFields,
    heroSlides: heroSlidesPatch,
    coreValues: coreValuesPatch,
    faqs: faqsPatch,
    testimonials: testimonialsPatch,
    promotions: promotionsPatch,
    seo: seoPatch,
  };
}

/**
 * Persist a published CompiledWebsiteConfig back to the authoritative Company model
 * and its relational children so Store Edit, Store Cards, SEO, and Public Storefront
 * always reflect the exact same content.
 */
export async function syncWebsiteConfigToCompany(
  companyId: string,
  config: CompiledWebsiteConfig,
  prismaClient: any
): Promise<{ updatedCompany: any; patch: StoreSyncPatch }> {
  const existingCompany = await prismaClient.company.findUnique({
    where: { id: companyId },
    include: {
      heroSlides: { orderBy: { order: "asc" } },
      CoreValues: true,
      faqs: { orderBy: { order: "asc" } },
      testimonials: { orderBy: { order: "asc" } },
      promotions: true,
      SEO: true,
      website: { select: { templateKey: true } },
    },
  });

  if (!existingCompany) {
    throw new Error(`Company '${companyId}' not found for website sync.`);
  }

  const patch = extractStoreSyncPatchFromWebsiteConfig(config, existingCompany);

  const updateData: Record<string, any> = {
    ...patch.companyFields,
  };

  if (patch.heroSlides && patch.heroSlides.length > 0) {
    updateData.heroSlides = {
      deleteMany: {},
      create: patch.heroSlides.map((s) => ({
        type: s.type ?? "image",
        imageUrl: s.imageUrl ?? "",
        productImageUrl: s.productImageUrl ?? null,
        headline: s.headline ?? "",
        subline: s.subline ?? "",
        ctaText: s.ctaText ?? "",
        ctaLink: s.ctaLink ?? "",
        videoLink: s.videoLink ?? null,
        badgeText: s.badgeText ?? "",
        price: s.price ?? null,
        endsAt: s.endsAt ?? null,
        stats: s.stats ?? undefined,
        order: s.order,
        iconKey: s.iconKey ?? null,
        backgroundColor: s.backgroundColor ?? null,
        textColor: s.textColor ?? null,
      })),
    };
  }

  if (patch.coreValues && patch.coreValues.length > 0) {
    updateData.CoreValues = {
      deleteMany: {},
      create: patch.coreValues.map((cv) => ({
        title: cv.title,
        description: cv.description,
        icon: cv.icon,
      })),
    };
  }

  if (patch.faqs && patch.faqs.length > 0) {
    updateData.faqs = {
      deleteMany: {},
      create: patch.faqs.map((f) => ({
        question: f.question,
        answer: f.answer,
        order: f.order,
      })),
    };
  }

  if (patch.testimonials && patch.testimonials.length > 0) {
    updateData.testimonials = {
      deleteMany: {},
      create: patch.testimonials.map((t) => ({
        quote: t.quote,
        authorName: t.authorName,
        authorTitle: t.authorTitle ?? null,
        avatarUrl: t.avatarUrl ?? null,
        rating: t.rating ?? 5,
        order: t.order,
      })),
    };
  }

  if (patch.promotions && patch.promotions.length > 0) {
    updateData.promotions = {
      deleteMany: {},
      create: patch.promotions.map((p) => ({
        title: p.title,
        description: p.description ?? null,
        ctaText: p.ctaText ?? null,
        ctaLink: p.ctaLink ?? null,
        bannerUrl: p.bannerUrl ?? null,
        badgeText: p.badgeText ?? null,
        price: p.price ?? null,
        code: p.code ?? null,
        startsAt: p.startsAt ?? null,
        endsAt: p.endsAt ?? null,
        featureImage1: p.featureImage1 ?? null,
        featureImage2: p.featureImage2 ?? null,
        featureImage3: p.featureImage3 ?? null,
        perks: p.perks ?? [],
        trustLogos: p.trustLogos ?? [],
        themePrimary: p.themePrimary ?? null,
        themeSecondary: p.themeSecondary ?? null,
      })),
    };
  }

  if (patch.seo && (patch.seo.title || patch.seo.description)) {
    updateData.SEO = {
      upsert: {
        create: {
          title: patch.seo.title ?? null,
          description: patch.seo.description ?? null,
          keywords: existingCompany.SEO?.keywords || [],
        },
        update: {
          title: patch.seo.title ?? existingCompany.SEO?.title ?? null,
          description: patch.seo.description ?? existingCompany.SEO?.description ?? null,
        },
      },
    };
  }

  const updatedCompany = await prismaClient.company.update({
    where: { id: companyId },
    data: updateData,
    select: {
      id: true,
      slug: true,
      domain: true,
      userId: true,
      name: true,
      updatedAt: true,
    },
  });

  return { updatedCompany, patch };
}

/* =========================================================================
   3. COMPANY (STORE EDIT) -> WEBSITE BUILDER REVERSE SYNC
   ========================================================================= */

/**
 * Remove stale componentOverrides whose canonical/legacy keys correspond to fields
 * explicitly changed in Store Edit, so Store Edit updates are never shadowed.
 */
function pruneConflictingOverrides(
  overrides: Record<string, any>,
  changed: {
    name?: boolean;
    logoUrl?: boolean;
    tagline?: boolean;
    description?: boolean;
    contactPhone?: boolean;
    contactEmail?: boolean;
    address?: boolean;
    heroSlides?: boolean;
    coreValues?: boolean;
    testimonials?: boolean;
    faqs?: boolean;
    promotions?: boolean;
  }
): Record<string, any> {
  const next: Record<string, any> = { ...overrides };

  const deleteMatching = (patterns: RegExp[]) => {
    for (const k of Object.keys(next)) {
      if (patterns.some((p) => p.test(k))) {
        delete next[k];
      }
    }
  };

  if (changed.name) {
    deleteMatching([
      /^(?:Header|header)\.(?:brandName|storeName|title)$/i,
      /\.header\.[^.]+\.[^.]+\.(?:storeName|brandName)$/i,
    ]);
  }
  if (changed.logoUrl) {
    deleteMatching([
      /^(?:Header|header)\.logoUrl$/i,
      /\.header\.[^.]+\.[^.]+\.logoUrl$/i,
      /(?:^|\.)logoUrl$/i,
    ]);
  }
  if (changed.tagline) {
    deleteMatching([
      /^(?:Header|header)\.announcementText$/i,
      /\.announcementText$/i,
    ]);
  }
  if (changed.description) {
    deleteMatching([
      /^(?:Footer|footer)\.(?:bio|description)$/i,
      /\.footer\.[^.]+\.[^.]+\.(?:bio|description)$/i,
    ]);
  }
  if (changed.contactPhone) {
    deleteMatching([
      /^(?:Footer|footer)\.(?:contactPhone|phone)$/i,
      /\.footer\.[^.]+\.[^.]+\.(?:contactPhone|phone)$/i,
    ]);
  }
  if (changed.contactEmail) {
    deleteMatching([
      /^(?:Footer|footer)\.(?:contactEmail|email)$/i,
      /\.footer\.[^.]+\.[^.]+\.(?:contactEmail|email)$/i,
    ]);
  }
  if (changed.address) {
    deleteMatching([
      /^(?:Footer|footer)\.address$/i,
      /\.footer\.[^.]+\.[^.]+\.address$/i,
    ]);
  }
  if (changed.heroSlides) {
    deleteMatching([
      /(?:^|\.)(?:slides\.\d+|slide-?\d+)\.(?:headline|title|subline|eyebrow|description|badgeText|badge|ctaText|primaryButtonText|ctaLink|primaryButtonUrl|imageUrl|image|productImageUrl|price)$/i,
      /^(?:hero|Hero|HeroSlider|hero-slider|RestaurantHero)\.(?:headline|title|subline|eyebrow|description|badgeText|ctaText|ctaLink|imageUrl)$/i,
      /^ghuba\.home\.hero\.(?:title|subtitle)$/i,
    ]);
  }
  if (changed.coreValues) {
    deleteMatching([/(?:^|\.)(?:features\.items|CoreValues)\.\d+\.(?:title|description)$/i]);
  }
  if (changed.testimonials) {
    deleteMatching([/(?:^|\.)testimonials(?:\.items)?\.\d+\.(?:quote|content|name|author|role)$/i]);
  }
  if (changed.faqs) {
    deleteMatching([/(?:^|\.)faqs(?:\.items)?\.\d+\.(?:question|answer|q|a)$/i]);
  }
  if (changed.promotions) {
    deleteMatching([/(?:^|\.)promotions\.\d+\.(?:title|description|bannerUrl|ctaText|ctaLink)$/i]);
  }

  return next;
}

function stableJson(val: any): string {
  try {
    return JSON.stringify(val ?? null);
  } catch {
    return "";
  }
}

/**
 * Pure, deterministic reverse sync: merges updated Company fields from Store Edit
 * into an existing CompiledWebsiteConfig while preserving Website Builder structure
 * (section ordering, visibility, custom pages, styles, navigation, unrelated overrides).
 */
export function syncCompanyToWebsiteConfig(
  existingConfig: CompiledWebsiteConfig,
  updatedCompany: any,
  previousCompany?: any
): CompiledWebsiteConfig {
  const next: CompiledWebsiteConfig = JSON.parse(JSON.stringify(existingConfig));

  const changed = {
    name: !previousCompany || updatedCompany.name !== previousCompany.name,
    logoUrl: !previousCompany || updatedCompany.logoUrl !== previousCompany.logoUrl,
    tagline: !previousCompany || updatedCompany.tagline !== previousCompany.tagline,
    description: !previousCompany || updatedCompany.description !== previousCompany.description,
    contactPhone: !previousCompany || updatedCompany.contactPhone !== previousCompany.contactPhone,
    contactEmail: !previousCompany || updatedCompany.contactEmail !== previousCompany.contactEmail,
    address: !previousCompany || updatedCompany.address !== previousCompany.address,
    heroSlides:
      Array.isArray(updatedCompany.heroSlides) &&
      (!previousCompany || stableJson(updatedCompany.heroSlides) !== stableJson(previousCompany.heroSlides)),
    coreValues:
      Array.isArray(updatedCompany.CoreValues) &&
      (!previousCompany || stableJson(updatedCompany.CoreValues) !== stableJson(previousCompany.CoreValues)),
    testimonials:
      Array.isArray(updatedCompany.testimonials) &&
      (!previousCompany || stableJson(updatedCompany.testimonials) !== stableJson(previousCompany.testimonials)),
    faqs:
      Array.isArray(updatedCompany.faqs) &&
      (!previousCompany || stableJson(updatedCompany.faqs) !== stableJson(previousCompany.faqs)),
    promotions:
      Array.isArray(updatedCompany.promotions) &&
      (!previousCompany || stableJson(updatedCompany.promotions) !== stableJson(previousCompany.promotions)),
  };

  // 1. Store Identity
  if (updatedCompany.name) next.storeName = updatedCompany.name;
  if (updatedCompany.slug) next.storeSlug = updatedCompany.slug;

  // 2. Theme Settings
  if (updatedCompany.themeSettings && typeof updatedCompany.themeSettings === "object") {
    const ts = updatedCompany.themeSettings;
    next.theme = {
      ...next.theme,
      ...(ts.primaryColor ? { primaryColor: ts.primaryColor } : {}),
      ...(ts.secondaryColor ? { secondaryColor: ts.secondaryColor } : {}),
      ...(ts.accentColor ? { accentColor: ts.accentColor } : {}),
      ...(ts.backgroundColor ? { backgroundColor: ts.backgroundColor } : {}),
      ...(ts.surfaceColor ? { surfaceColor: ts.surfaceColor } : {}),
      ...(ts.textColor ? { textColor: ts.textColor } : {}),
      ...(ts.mutedTextColor ? { mutedTextColor: ts.mutedTextColor } : {}),
      ...(ts.borderColor ? { borderColor: ts.borderColor } : {}),
      ...(ts.fontFamily || ts.headingFont ? { headingFont: ts.headingFont || ts.fontFamily } : {}),
      ...(ts.bodyFont ? { bodyFont: ts.bodyFont } : {}),
      ...(ts.buttonRadius ? { buttonRadius: ts.buttonRadius } : {}),
      ...(ts.cardRadius ? { cardRadius: ts.cardRadius } : {}),
    };
  }

  // 3. Navigation announcement bar & WhatsApp toggle
  if (next.navigation?.headerSettings) {
    if (changed.tagline && updatedCompany.tagline) {
      next.navigation.headerSettings.announcementBarText = updatedCompany.tagline;
    }
    if (changed.contactPhone) {
      next.navigation.headerSettings.showWhatsAppBtn = Boolean(updatedCompany.contactPhone);
    }
  }

  // 4. Reconcile componentOverrides so Store Edit changes are never shadowed
  if (next.componentOverrides && typeof next.componentOverrides === "object") {
    next.componentOverrides = pruneConflictingOverrides(next.componentOverrides, changed);
  }

  // 5. Update sections across pages (properly traversing next.pages[i].sections!)
  if (Array.isArray(next.pages)) {
    for (const page of next.pages) {
      // Sync homepage SEO
      if ((page.isHomepage || page.slug === "home") && updatedCompany.SEO) {
        page.seo = {
          ...(page.seo || { noIndex: false }),
          ...(updatedCompany.SEO.title ? { metaTitle: updatedCompany.SEO.title } : {}),
          ...(updatedCompany.SEO.description ? { metaDescription: updatedCompany.SEO.description } : {}),
        };
      }

      if (!Array.isArray(page.sections)) continue;

      for (const sec of page.sections) {
        if (!sec || !sec.content || typeof sec.content !== "object") continue;
        const key = `${sec.type || ""} ${sec.id || ""} ${(sec as any).component || ""}`.toLowerCase();

        // HERO SECTION
        if (key.includes("hero") && changed.heroSlides && Array.isArray(updatedCompany.heroSlides)) {
          const normalizedSlides = updatedCompany.heroSlides.map((h: any, idx: number) => ({
            id: h.id || `slide-${idx + 1}`,
            headline: h.headline || "",
            title: h.headline || "",
            subline: h.subline || "",
            eyebrow: h.subline || "",
            description: h.badgeText || h.subline || "",
            imageUrl: h.imageUrl || "",
            productImageUrl: h.productImageUrl || null,
            badgeText: h.badgeText || "",
            price: h.price || null,
            ctaText: h.ctaText || "Shop Now",
            primaryButtonText: h.ctaText || "Shop Now",
            ctaLink: h.ctaLink || "/products",
            primaryButtonUrl: h.ctaLink || "/products",
            videoLink: h.videoLink || null,
            type: h.type || "image",
            order: typeof h.order === "number" ? h.order : idx,
          }));
          sec.content.slides = normalizedSlides;
          sec.content.heroSlides = normalizedSlides;
          if (normalizedSlides[0]) {
            sec.content.headline = normalizedSlides[0].headline;
            sec.content.title = normalizedSlides[0].headline;
            sec.content.subline = normalizedSlides[0].subline;
            sec.content.ctaText = normalizedSlides[0].ctaText;
            sec.content.ctaLink = normalizedSlides[0].ctaLink;
            if (normalizedSlides[0].imageUrl) sec.content.imageUrl = normalizedSlides[0].imageUrl;
          }
        }

        // ABOUT / STORY / FOUNDER
        else if (
          key.includes("about") ||
          key.includes("story") ||
          key.includes("founder") ||
          sec.id === "sec-about"
        ) {
          if (changed.description && updatedCompany.description) {
            sec.content.description = updatedCompany.description;
          }
          if (changed.tagline && updatedCompany.tagline) {
            sec.content.title = updatedCompany.tagline;
          }
          if (updatedCompany.founderName !== undefined && updatedCompany.founderName !== previousCompany?.founderName) {
            sec.content.founderName = updatedCompany.founderName || undefined;
          }
          if (updatedCompany.founderQuote !== undefined && updatedCompany.founderQuote !== previousCompany?.founderQuote) {
            sec.content.founderQuote = updatedCompany.founderQuote || undefined;
          }
          if (updatedCompany.founderImage !== undefined && updatedCompany.founderImage !== previousCompany?.founderImage) {
            sec.content.founderImage = updatedCompany.founderImage || undefined;
          }
        }

        // FEATURES / CORE VALUES
        else if (
          (key.includes("feature") || key.includes("value") || sec.type === "featuresBadges") &&
          changed.coreValues &&
          Array.isArray(updatedCompany.CoreValues) &&
          updatedCompany.CoreValues.length > 0
        ) {
          const mapped = updatedCompany.CoreValues.map((cv: any, idx: number) => ({
            id: cv.id || `badge-${idx + 1}`,
            icon: cv.icon || "shield",
            title: cv.title || "",
            description: cv.description || "",
          }));
          if (Array.isArray(sec.content.badges)) sec.content.badges = mapped;
          if (Array.isArray(sec.content.items)) sec.content.items = mapped;
          if (Array.isArray(sec.content.values)) sec.content.values = mapped;
        }

        // TESTIMONIALS
        else if (
          (key.includes("testimonial") || key.includes("review") || sec.type === "testimonials") &&
          changed.testimonials &&
          Array.isArray(updatedCompany.testimonials) &&
          updatedCompany.testimonials.length > 0
        ) {
          const mapped = updatedCompany.testimonials.map((t: any, idx: number) => ({
            id: t.id || `t-${idx + 1}`,
            author: t.author?.name || t.authorName || "Verified Customer",
            role: t.authorTitle || "Customer",
            avatarUrl: t.author?.avatarUrl || t.avatarUrl || undefined,
            rating: t.rating || 5,
            quote: t.quote || "",
          }));
          sec.content.testimonials = mapped;
          if (Array.isArray(sec.content.items)) sec.content.items = mapped;
        }

        // FAQS
        else if (
          (key.includes("faq") || sec.type === "faq") &&
          changed.faqs &&
          Array.isArray(updatedCompany.faqs) &&
          updatedCompany.faqs.length > 0
        ) {
          const mapped = updatedCompany.faqs.map((f: any, idx: number) => ({
            id: f.id || `faq-${idx + 1}`,
            question: f.question,
            answer: f.answer,
          }));
          sec.content.faqs = mapped;
          if (Array.isArray(sec.content.items)) sec.content.items = mapped;
        }

        // PROMOTIONS / CTA
        else if (
          (key.includes("promo") || sec.type === "ctaBanner") &&
          changed.promotions &&
          Array.isArray(updatedCompany.promotions) &&
          updatedCompany.promotions.length > 0
        ) {
          const first = updatedCompany.promotions[0];
          if (first) {
            if (first.title) sec.content.title = first.title;
            if (first.description) sec.content.description = first.description;
            if (first.ctaText) sec.content.buttonText = first.ctaText;
            if (first.ctaLink) sec.content.buttonUrl = first.ctaLink;
            if (first.bannerUrl) sec.content.backgroundImageUrl = first.bannerUrl;
          }
          if (Array.isArray(sec.content.promotions)) {
            sec.content.promotions = updatedCompany.promotions;
          }
        }
      }
    }
  }

  return next;
}

/* =========================================================================
   4. SAFE TEMPLATE SWITCHING (PRESERVES COMPATIBLE USER CONTENT)
   ========================================================================= */

/**
 * Migrate an existing CompiledWebsiteConfig to a new TemplateDefinition while preserving:
 * - Store identity & branding overrides (Header/Footer/logo/brandName/contact)
 * - User custom theme colors/fonts if customized
 * - Custom non-default pages created by the merchant
 * - Store hero slides, FAQs, testimonials, core values, promotions (compiled from fullCompany)
 */
export function migrateWebsiteConfigToTemplate(
  existingConfig: CompiledWebsiteConfig,
  fullCompany: any,
  newTemplate: TemplateDefinition
): CompiledWebsiteConfig {
  const recompiled = compileWebsiteFromCompany({
    ...fullCompany,
    category: newTemplate.category || fullCompany.category,
    variant: newTemplate.variant || fullCompany.variant,
  });
  recompiled.templateKey = newTemplate.id;

  // Preserve global branding & contact overrides
  const preservedOverrides: Record<string, any> = {};
  if (existingConfig.componentOverrides) {
    for (const [k, v] of Object.entries(existingConfig.componentOverrides)) {
      if (
        k.startsWith("header.") ||
        k.startsWith("Header.") ||
        k.startsWith("footer.") ||
        k.startsWith("Footer.") ||
        k.startsWith("global.global.") ||
        k.includes(".storeName") ||
        k.includes(".brandName") ||
        k.includes(".logoUrl") ||
        k.includes(".copyrightText") ||
        k.includes(".bio") ||
        k.includes(".contactPhone") ||
        k.includes(".contactEmail")
      ) {
        preservedOverrides[k] = v;
      }
    }
  }
  recompiled.componentOverrides = preservedOverrides;

  // Preserve custom merchant-added pages whose slugs don't collide with new template defaults
  const defaultSlugs = new Set(recompiled.pages.map((p) => p.slug));
  const customPages = (existingConfig.pages || []).filter(
    (p) => !p.isHomepage && !defaultSlugs.has(p.slug)
  );
  if (customPages.length > 0) {
    recompiled.pages = [
      ...recompiled.pages,
      ...customPages.map((cp, idx) => ({
        ...cp,
        order: recompiled.pages.length + idx,
      })),
    ];
  }

  return recompiled;
}

/* =========================================================================
   5. DRAFT VS PUBLISHED DIFF HELPER
   ========================================================================= */

/**
 * Returns true if draftConfig has meaningful unpublished edits compared to publishedConfig.
 */
export function hasUnpublishedDraftChanges(
  draftConfig: any,
  publishedConfig: any
): boolean {
  if (!draftConfig) return false;
  if (!publishedConfig) return true;

  const stripTransient = (cfg: any) => {
    if (!cfg || typeof cfg !== "object") return cfg;
    const { publishedAt: _pa, ...rest } = cfg;
    return rest;
  };

  return stableJson(stripTransient(draftConfig)) !== stableJson(stripTransient(publishedConfig));
}

/* =========================================================================
   6. UNIFIED CACHE INVALIDATION (STORE + WEBSITE + STOREFRONT)
   ========================================================================= */

export interface CacheInvalidationTarget {
  companyId: string;
  slug?: string | null;
  domain?: string | null;
  oldSlug?: string | null;
  oldDomain?: string | null;
  userId?: string | null;
}

/**
 * Invalidates EVERY cache layer (Next.js tags, Next.js paths, Redis, in-memory LRU)
 * for a tenant's store, storefront, Store Edit API, and Website Builder.
 */
export async function invalidateAllStoreAndWebsiteCaches(
  target: CacheInvalidationTarget
): Promise<void> {
  const [{ revalidateCompanyCache, revalidateStore }, { cacheDel }, nextCache] = await Promise.all([
    import("@/lib/company-fetcher"),
    import("@/lib/cache"),
    import("next/cache").catch(() => null),
  ]);

  const tasks: Promise<any>[] = [];

  if (target.slug) tasks.push(revalidateCompanyCache(target.slug));
  if (target.domain) tasks.push(revalidateCompanyCache(target.domain));
  if (target.companyId) tasks.push(revalidateCompanyCache(target.companyId));
  if (target.oldSlug && target.oldSlug !== target.slug) {
    tasks.push(revalidateCompanyCache(target.oldSlug));
  }
  if (target.oldDomain && target.oldDomain !== target.domain) {
    tasks.push(revalidateCompanyCache(target.oldDomain));
  }

  if (target.companyId) {
    tasks.push(revalidateStore(target.companyId));
    tasks.push(cacheDel(`tenant:${target.companyId}:store_details:*`).catch(() => {}));
    tasks.push(cacheDel(`company:${target.companyId}`).catch(() => {}));
  }

  if (target.userId) {
    tasks.push(cacheDel(`user:${target.userId}:companies*`).catch(() => {}));
  }
  tasks.push(cacheDel(`platform:all:companies*`).catch(() => {}));

  await Promise.allSettled(tasks);

  // Next.js route cache revalidation
  if (nextCache?.revalidatePath) {
    try {
      if (target.slug) {
        nextCache.revalidatePath(`/site/${target.slug}`);
        nextCache.revalidatePath(`/site/${target.slug}/[...pageSlug]`, "page");
        nextCache.revalidatePath(`/${target.slug}`);
        nextCache.revalidatePath(`/${target.slug}/[...pageSlug]`, "page");
        nextCache.revalidatePath(`/admin/${target.slug}/website-builder`);
      }
      if (target.companyId) {
        nextCache.revalidatePath(`/stores/${target.companyId}/edit`);
      }
    } catch {
      // Safe no-op outside Next.js request context (CLI/tests/workers)
    }
  }
}
