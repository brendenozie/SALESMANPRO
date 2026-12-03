/**
 * lib/website-builder/override-resolvers.ts
 *
 * Pure, client-safe helper functions for resolving componentOverrides and
 * detecting generic placeholder hero copy across canonical and legacy target IDs.
 */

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
      `company-portfolio-light.home.hero.slide${idx}.${field}`,
      `company-portfolio-premium.home.hero.slide${idx}.${field}`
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
