import { notFound } from "next/navigation";
import React from "react";
import { findCompanyCached } from "@/lib/company-fetcher";
import { transformCompanyToStoreForm } from "@/utils/transformPrismaToStoreForm";
import { getComponentNameForCategory } from "@/components/site/layouts/siteBodyComponentMap";
import { getGhubaHomepageCached } from "@/lib/ghuba-fetcher";
import { isGhubaMarketplace } from "@/lib/ghuba-helpers";

// Safe per-request memoization helper compatible with React 18 types
const requestCache = ((React as any).cache || (<T extends (...args: any[]) => any>(fn: T): T => fn)) as <T extends (...args: any[]) => any>(fn: T) => T;

import { resolveCanonicalTemplate, TemplateDefinition } from "@/lib/website-builder/template-registry";

export interface LoadedStore {
  raw: any;
  pageData: any;
  componentName: string;
  ghubaData?: any;
  canonicalTemplate: TemplateDefinition;
}

export const loadStore = requestCache(async (slug: string): Promise<LoadedStore> => {
  const raw = await findCompanyCached(slug, "page");

  if (!raw) notFound();

  const pageData = transformCompanyToStoreForm(raw);

  // Trim oversized listing descriptions/images on initial homepage SSR payload
  // (full product details are always fetched fresh on /products/[id] detail pages)
  if (Array.isArray(pageData?.marketplaceListings) && pageData.marketplaceListings.length > 0) {
    pageData.marketplaceListings = pageData.marketplaceListings.map((item: any) => ({
      ...item,
      description:
        typeof item?.description === "string" && item.description.length > 280
          ? `${item.description.slice(0, 277)}...`
          : item?.description,
      images: Array.isArray(item?.images) ? item.images.slice(0, 4) : item?.images,
    }));
  }

  const isGhuba = isGhubaMarketplace(slug, raw);

  // Ghuba homepage renders catalog & categories from ghubaData (getGhubaHomepageCached),
  // so strip redundant StoreCategory subcategory trees from pageData to prevent 1MB+ SSR HTML bloat.
  if (isGhuba && Array.isArray(pageData?.StoreCategory)) {
    pageData.StoreCategory = pageData.StoreCategory.slice(0, 16).map((sc: any) => ({
      ...sc,
      subcategories: [],
    }));
  }

  const categoryInput = pageData.category || "other";
  const variantInput = pageData.variant || "";

  const category = isGhuba ? "portal" : categoryInput;
  const variant = isGhuba ? "ghuba" : variantInput;

  const canonicalTemplate = isGhuba
    ? resolveCanonicalTemplate("portal", "ghuba", "ghuba@v1")
    : resolveCanonicalTemplate(
        raw?.category,
        raw?.variant,
        raw?.website?.templateKey
      );

  const componentName = isGhuba
    ? "GhubaSite"
    : (canonicalTemplate.bodyComponent || getComponentNameForCategory(category, variant || ""));

  // Fetch global Ghuba marketplace data instantly from cache if applicable
  let ghubaData = null;
  if (isGhuba) {
    ghubaData = await getGhubaHomepageCached();
  }

  return { raw, pageData, componentName, ghubaData, canonicalTemplate };
});
