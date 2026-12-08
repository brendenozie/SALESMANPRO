"use client";

import { useCallback } from "react";
import { useStoreContext } from "@/contexts/StoreContext";
import { useEditableContent } from "@/contexts/EditableContentContext";
import { resolveContentDestination } from "@/lib/website-builder/destination-registry";
import { ContentDestination } from "@/types/website-builder";

/**
 * Shared client hook for all 57 theme Hero and Promo components.
 * Resolves a ContentDestination (or legacy ctaLink / fallback) using the
 * active store's theme, category, variant, and tenant slug.
 */
export function useThemeDestination() {
  const { storeFormData } = useStoreContext();
  const { buildUrl, tenantSlug } = useEditableContent();

  return useCallback(
    (
      destination?: ContentDestination | null,
      legacyOrFallbackLink?: string | null
    ): string => {
      const resolved = resolveContentDestination({
        destination: destination || null,
        legacyCtaLink: legacyOrFallbackLink,
        category: storeFormData?.category,
        variant: storeFormData?.variant,
        explicitTemplateId: (storeFormData as any)?.websiteConfig?.templateKey,
        tenantSlug: tenantSlug || storeFormData?.slug,
      });
      return resolved.url || buildUrl(resolved.relativePath);
    },
    [storeFormData, tenantSlug, buildUrl]
  );
}
