import { getAllTemplates } from "@/lib/website-builder/template-registry";
import { getSecondaryImageRenderMode } from "@/lib/website-builder/theme-hero-capability-data";

const REGISTERED_HERO_TEMPLATES = new Set(
  getAllTemplates().map((template) => template.id)
);

export function getThemeHeroCapabilities(templateId?: string | null) {
  const canonicalId = templateId?.trim().toLowerCase() || "";
  const isRegisteredHeroTemplate = REGISTERED_HERO_TEMPLATES.has(canonicalId);
  const secondaryImageMode = getSecondaryImageRenderMode(canonicalId);

  return {
    supportsBackgroundImage: isRegisteredHeroTemplate,
    supportsPrimaryImage: isRegisteredHeroTemplate,
    supportsSecondaryImage: isRegisteredHeroTemplate,
    hasNativeSecondaryImage: secondaryImageMode === "native",
    secondaryImageMode: isRegisteredHeroTemplate
      ? secondaryImageMode
      : "unsupported" as const,
  };
}

export function usesAuthenticHeroLayout(pageSlug?: string | null) {
  const normalizedSlug = pageSlug?.trim().toLowerCase();
  return !normalizedSlug || normalizedSlug === "home" || normalizedSlug === "/";
}
