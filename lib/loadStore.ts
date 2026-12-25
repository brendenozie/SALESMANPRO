import { notFound } from "next/navigation";
import React from "react";
import { findCompanyCached } from "@/lib/company-fetcher";
import { transformCompanyToStoreForm } from "@/utils/transformPrismaToStoreForm";
import { getComponentNameForCategory } from "@/components/site/layouts/siteBodyComponentMap";
import { getGhubaHomepageCached } from "@/lib/ghuba-fetcher";
import { isGhubaMarketplace } from "@/lib/ghuba-helpers";
import prisma from "@/server/db/prismadb";
import { isCourseBusiness } from "@/lib/lms/courseBusiness";
import { publicCourses } from "@/lib/lms/publicCourses";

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

  const isGhuba = isGhubaMarketplace(slug, raw);
  const pageData = transformCompanyToStoreForm(raw);
  if (isCourseBusiness(raw)) (pageData as any).courses = await publicCourses(raw.id, 24);

  const heroListingIds = new Set<string>();
  const addHeroDestination = (slide: any) => {
    const destination = slide?.destination || slide?.stats?.__destination;
    const isMarketplaceListing =
      destination?.type === "LISTING" ||
      destination?.entityType === "MARKETPLACE_LISTING";
    if (
      isMarketplaceListing &&
      typeof destination?.entityId === "string" &&
      /^[a-f\d]{24}$/i.test(destination.entityId)
    ) {
      heroListingIds.add(destination.entityId);
    }
  };
  (raw.heroSlides || []).forEach(addHeroDestination);
  for (const page of raw.website?.publishedConfig?.pages || []) {
    for (const section of page.sections || []) {
      if (section.type !== "hero") continue;
      for (const slide of section.content?.slides || section.content?.heroSlides || []) {
        addHeroDestination(slide);
      }
    }
  }

  if (heroListingIds.size > 0) {
    const listingRows = await prisma.marketplaceListings.findMany({
      where: {
        companyId: raw.id,
        id: { in: Array.from(heroListingIds) },
      },
      select: {
        id: true,
        name: true,
        description: true,
        images: true,
        finalPrice: true,
        sellingPrice: true,
        isAvailable: true,
        ghubaAdminApproved: true,
        ghubaStatus: true,
        showOnGhuba: true,
        status: true,
      },
    });
    const liveListings = new Map(
      listingRows
        .filter(
          (listing) =>
            listing.isAvailable !== false &&
            listing.status === "ACTIVE" &&
            listing.ghubaAdminApproved !== false &&
            listing.ghubaStatus !== "REJECTED" &&
            (!isGhuba ||
              (listing.showOnGhuba !== false &&
                listing.ghubaAdminApproved !== false &&
                listing.ghubaStatus === "APPROVED"))
        )
        .map((listing) => [listing.id, listing])
    );
    (pageData as any).heroListingMap = Object.fromEntries(
      Array.from(heroListingIds, (id) => [id, liveListings.get(id) || null])
    );
  }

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
