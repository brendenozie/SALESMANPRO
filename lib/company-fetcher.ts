import "server-only";
import React from "react";
import { unstable_cache, revalidateTag } from "next/cache";
import prisma from "@/server/db/prismadb";
import { PUBLIC_EVENT_SELECT } from "@/lib/events/publicEvents";
import { isHiddenListing } from "@/lib/marketplace/hiddenListings";
import { fetchWithCache, buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";

// Safe per-request memoization helper compatible with React 18 types
const requestCache = ((React as any).cache || (<T extends (...args: any[]) => any>(fn: T): T => fn)) as <T extends (...args: any[]) => any>(fn: T) => T;


// Define the valid strategies to ensure type safety across the file
export type FetchStrategy = "lean" | "page" | "api" | "full";

function getIncludeForCategory(category: string) {
  switch (category) {
    case "ecommerce":
      return {
        marketplaceListings: { take: 12 },
        promotions: { take: 12 },
      };

    case "healthcare":
      return {
        Doctor: { take: 20 },
        services: { take: 30 },
      };

    case "education":
      return {
        educators: { take: 20 },
        courses: { take: 24 },
      };

    default:
      return {};
  }
}

const latestSubscriptionInclude = {
  subscriptionCompanies: {
    where: {
      status: {
        in: ["ACTIVE", "AWAITING_CONFIRMATION", "PAST_DUE"],
      },
    },
    // get the latest subscription by createdAt date
    orderBy: {
      createdAt: "desc" as const,
    },
    take: 1,
    select: {
      id: true,
      status: true,
      renewalDate: true,
      createdAt: true,
      billingCycle: true,
      plan: {
        select: {
          id: true,
          name: true,
          price: true,
          currency: true,
        },
      },
    },
  },
};

// Built per call because the page include filters by the current time.
const INCLUDE_MAP: Record<FetchStrategy, () => any> = {
  lean: leanShellInclude,
  page: pageDataInclude,
  api: leanShellInclude,
  full: pageDataInclude,
};

/**
 * 🔍 Optimized Single-Query Company Finder
 * Executes a single OR lookup across slug, domain, www.domain, and id
 */
async function findCompanyFn(cleanIdentifier: string, strategy: FetchStrategy) {
  const include = INCLUDE_MAP[strategy]();
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(cleanIdentifier);
  const strippedWww = cleanIdentifier.replace(/^www\./i, "");
  const withWww = `www.${strippedWww}`;

  const normalizedIdentifier = cleanIdentifier.trim().toLowerCase().replace(/\s+/g, "-");
  const isAutoStoreIntent = normalizedIdentifier === "automotive-store" || cleanIdentifier.startsWith("automotive-store.");
  const isAurumIntent =
    normalizedIdentifier === "aurum-precious-metals-limitedl" ||
    normalizedIdentifier === "aurum-precious-metals-limited" ||
    normalizedIdentifier.includes("aurumpreciousmetals") ||
    normalizedIdentifier.includes("aurum-precious-metals");

  // Single unified database query instead of sequential roundtrips
  const company = await prisma.company.findFirst({
    where: {
      OR: [
        { slug: cleanIdentifier },
        { slug: normalizedIdentifier },
        { slug: strippedWww },
        { domain: cleanIdentifier },
        { domain: strippedWww },
        { domain: withWww },
        { domain: `https://${strippedWww}` },
        { domain: `https://${withWww}` },
        ...(isAutoStoreIntent ? [{ slug: "automotive-store" }] : []),
        ...(isAurumIntent ? [{ slug: "aurum-precious-metals-limitedl" }, { slug: "aurum-precious-metals-limited" }] : []),
        ...(isObjectId ? [{ id: cleanIdentifier }] : []),
      ],
    },
    include,
  });

  if (!company) {
    return null;
  }

  const latestSubscription: any = (company as any).subscriptionCompanies?.[0] || null;
  const listings: any[] | undefined = (company as any).marketplaceListings;

  return {
    ...company,
    ...(listings ? { marketplaceListings: listings.filter((l) => !isHiddenListing(l)).slice(0, 12) } : {}),
    subscription: latestSubscription
      ? {
        isActive:
          latestSubscription.status === "ACTIVE" ||
          (!!latestSubscription.renewalDate && new Date(latestSubscription.renewalDate) > new Date()),
        status: latestSubscription.status,
        renewalDate: latestSubscription.renewalDate,
        plan: latestSubscription.plan,
        billingCycle: latestSubscription.billingCycle,
      }
      : {
        isActive: false,
        status: "INACTIVE",
        renewalDate: null,
        plan: null,
      },
  };
}

/**
 * 🧩 Tenant-aware Cached Fetcher
 * Layer 1: React.cache() - Request-level memoization across generateMetadata, Layout, and Page.
 * Layer 2: fetchWithCache() - Redis + bounded in-memory LRU with Singleflight stampede protection (600s TTL).
 * Layer 3: Next.js unstable_cache - Framework-level tag-based revalidation.
 */
export const findCompanyCached = requestCache(async (
  identifier: string,
  strategy: FetchStrategy = "lean",
) => {
  // 1️⃣ Normalize safely up front to guarantee it's a string
  const cleanIdentifier = (identifier || "")
    .replace(/^www\./, "")
    .toLowerCase()
    .trim();

  if (!cleanIdentifier) return null;

  // 1.5️⃣ Fast-path: If requesting 'lean', check if the richer 'page' entry is already cached!
  // Because 'page' is a complete superset of 'lean', it immediately satisfies the shell layout.
  if (strategy === "lean" || strategy === "api") {
    const pageKey = buildTenantCacheKey(cleanIdentifier, "company_details", { strategy: "page" });
    const cachedPage = await cacheGet<any>(pageKey);
    if (cachedPage) {
      return cachedPage;
    }
  }

  // 2️⃣ Deterministic multi-tenant cache key
  const cacheKey = buildTenantCacheKey(cleanIdentifier, "company_details", { strategy });

  // 3️⃣ Execute with Singleflight stampede protection and two-tier Redis/in-memory caching
  return fetchWithCache(
    cacheKey,
    async () => {
      // Setup Next.js tag-aware cache wrapper for ISR/framework integration
      let data: any;
      try {
        const nextKey = ["company-details", cleanIdentifier, strategy].join(":");
        const cachedFetcher = unstable_cache(
          () => findCompanyFn(cleanIdentifier, strategy),
          [nextKey],
          {
            tags: [
              `company:${cleanIdentifier}`,
              `company-details:${cleanIdentifier}:${strategy}`,
            ],
            revalidate: 600, // 10 minute revalidation
          },
        );
        data = await cachedFetcher();
      } catch (err: any) {
        // Fallback for environments where incrementalCache is not initialized (e.g. workers, tests, CLI)
        data = await findCompanyFn(cleanIdentifier, strategy);
      }

      // If we loaded the rich 'page' or 'full' strategy, simultaneously warm the 'lean' cache key!
      if (data && (strategy === "page" || strategy === "full")) {
        const leanKey = buildTenantCacheKey(cleanIdentifier, "company_details", { strategy: "lean" });
        cacheSet(leanKey, data, 600).catch(() => { });
        // Also cross-link under canonical company id if identifier was a slug/domain
        if (data.id && data.id !== cleanIdentifier) {
          cacheSet(buildTenantCacheKey(data.id, "company_details", { strategy: "page" }), data, 600).catch(() => { });
          cacheSet(buildTenantCacheKey(data.id, "company_details", { strategy: "lean" }), data, 600).catch(() => { });
        }
      }

      return data;
    },
    600 // 10 minute TTL
  );
});


/**
 * -----------------------------------------------------
 * 🧩 Prisma Include Objects
 * -----------------------------------------------------
 */

// Data needed for the main layout (Header, Footer, Context)
export function leanShellInclude() {
  return {
    SEO: true,
    AnalyticsConfig: true,
    StoreCategory: {
      orderBy: { sortOrder: "asc" as const },
      include: {
        category: {
          select: { id: true, name: true, slug: true, image: true, icon: true },
        },
      },
    },
    // Sent to every visitor: only what is published for everyone.
    Announcement: {
      where: { status: "PUBLISHED" as const, audience: "ALL" as const },
      orderBy: { publishedAt: "desc" as const },
      take: 6,
    },
    socialLinks: true,
    policies: true,
    CompanyLocation: {
      include: {
        location: true,
      },
    },

    ...latestSubscriptionInclude,

    heroSlides: { orderBy: { order: "asc" as const }, take: 10 },
    addresses: true, // Include the new addresses array for multi-location support
    ShippingSettings: true,
    website: {
      select: {
        id: true,
        companyId: true,
        name: true,
        templateKey: true,
        theme: true,
        navigation: true,
        publishedConfig: true,
        status: true,
        publishedAt: true,
        updatedAt: true,
      },
    },
  };
}

// Data needed for the main content of the page (complete superset of lean shell)
export function pageDataInclude() {
  const userSelect = {
    select: {
      id: true,
      name: true,
      image: true,
    },
  };

  const orderedAsc = { orderBy: { order: "asc" as const } };

  return {
    SEO: true,
    AnalyticsConfig: true,
    // Sent to every visitor: only what is published for everyone.
    Announcement: {
      where: { status: "PUBLISHED" as const, audience: "ALL" as const },
      orderBy: { publishedAt: "desc" as const },
      take: 6,
    },
    socialLinks: true,
    policies: true,
    StoreCategory: {
      orderBy: { sortOrder: "asc" as const },
      include: {
        category: {
          select: { id: true, name: true, slug: true, image: true, icon: true },
        },
      },
    },
    ...latestSubscriptionInclude,
    // Sent to every visitor with the home page: published, public articles only, and never the body.
    blogs: {
      where: {
        status: { in: ["PUBLISHED", "UPDATED"] as any[] },
        isDeleted: false,
        visibility: "PUBLIC",
        OR: [{ expiresAt: { isSet: false } }, { expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: { publishedAt: "desc" as const },
      take: 10,
      select: {
        id: true,
        title: true,
        slug: true,
        excerpt: true,
        coverImage: true,
        categories: true,
        tags: true,
        status: true,
        isFeature: true,
        publishedAt: true,
        createdAt: true,
        authorName: true,
        author: { select: { id: true, name: true, image: true } },
      },
    },
    faqs: { orderBy: { order: "asc" as const }, take: 50 },
    testimonials: { orderBy: { order: "asc" as const }, take: 20 },
    heroSlides: { orderBy: { order: "asc" as const }, take: 10 },
    promotions: {
      take: 12,
      select: {
        title: true,
        description: true,
        startsAt: true,
        endsAt: true,
        badgeText: true,
        price: true,
        ctaText: true,
        ctaLink: true,
        bannerUrl: true,
        featureImage1: true,
        featureImage2: true,
        featureImage3: true,
        perks: true,
        trustLogos: true,
      },
    },
    PageSection: { ...orderedAsc, take: 40 },
    Collection: { ...orderedAsc, take: 24 },
    appPromos: { take: 10 },
    marketplaceListings: {
      // Hidden ones are removed in findCompanyFn: a database filter would also drop records saved without a status.
      take: 60,
      select: {
        duration: true,
        itemType: true,
        id: true,
        name: true,
        description: true,
        finalPrice: true,
        type: true,
        sellingPrice: true,
        images: true,
        pricingTiers: true,
        isAvailable: true,
        isFeatured: true,
        category: true,
        productCategoryId: true,
        option: true,
        // Shown on property cards.
        status: true,
        listingMarketStatus: true,
        listingTransactionType: true,
        locationName: true,
        bedrooms: true,
        bathrooms: true,
        area: true,
      },
    },
    // No loginCode, phone or address: this reaches the browser.
    Writer: {
      take: 20,
      where: { user: { isNot: null }, status: "Active" },
      select: { id: true, userId: true, bio: true, profilePicture: true, user: userSelect },
    },
    // Active ones, without the sign-in account behind them: this reaches the browser.
    Expert: {
      take: 20,
      where: { user: { isNot: null }, status: "ACTIVE" as const },
      select: { id: true, specialty: true, experienceYears: true, travelsCompleted: true, photoUrl: true, image: true, bio: true, expertise: true, user: { select: { name: true, image: true } } },
    },
    // Doctors taking patients. No loginCode, phone or address: this reaches the browser.
    Doctor: {
      take: 20,
      where: { User: { isNot: null }, status: "ACTIVE" as const },
      orderBy: { createdAt: "asc" as const },
      select: { id: true, specialty: true, bio: true, profilePicture: true, User: { select: { name: true, image: true, profilePicture: true } } },
    },
    // Passed to the browser as it is, so never the sign-in code or phone number.
    salesAgents: {
      take: 20,
      where: { user: { isNot: null }, isActive: true },
      select: { id: true, userId: true, specialties: true, regions: true, user: userSelect },
    },
    educators: {
      take: 20,
      where: { user: { isNot: null } },
      include: { user: userSelect },
    },
    // Released episodes, without the recording: a paid one must not be playable from the page source.
    Podcast: {
      where: { releaseDate: { lte: new Date() } },
      orderBy: { releaseDate: "desc" as const },
      take: 16,
      select: {
        id: true,
        podcastId: true,
        companyId: true,
        title: true,
        description: true,
        coverImageUrl: true,
        duration: true,
        episodeNumber: true,
        releaseDate: true,
        createdAt: true,
        isFeatured: true,
        isPremium: true,
        price: true,
        currency: true,
        previewDuration: true,
      },
    },
    courses: { take: 24, orderBy: { createdAt: "desc" as const } },
    // Sent to every visitor: public events only, and never the joining link that a ticket buys.
    events: {
      where: { audience: "ALL" as const, eventStatus: { in: ["SCHEDULED" as const, "POSTPONED" as const, "COMPLETED" as const] } },
      select: PUBLIC_EVENT_SELECT,
      orderBy: { startDateTime: "desc" as const },
      take: 24,
    },
    Package: { take: 20 },
    Project: {
      where: { isPublic: true },
      include: { milestones: { orderBy: { dueDate: "asc" } } },
      orderBy: [{ isFeatured: "desc" }, { updatedAt: "desc" }],
      take: 20,
    },
    galleries: {
      include: { items: { orderBy: { order: "asc" } } },
      orderBy: [{ isFeatured: "desc" }, { updatedAt: "desc" }],
      take: 12,
    },
    services: { take: 30, where: { status: "ACTIVE" as const }, orderBy: { name: "asc" as const } },
    CoreValues: { take: 12 },
    CompanyLocation: { take: 20, include: { location: true } },
    // Published only. Travel pages read the rest through lib/travel/publicTravel.ts; supplier costs never come this way.
    Destination: { take: 20, where: { published: true } },
    TourPackage: {
      take: 20,
      where: { status: { in: ["ACTIVE" as const, "FEATURED" as const] } },
      select: { id: true, name: true, slug: true, description: true, duration: true, category: true, price: true, currency: true, imageUrl: true, images: true, status: true },
    },
    PaymentSettings: true,
    ShippingSettings: true,
    addresses: true, // Include the new addresses array for multi-location support
    website: {
      select: {
        id: true,
        companyId: true,
        name: true,
        templateKey: true,
        theme: true,
        navigation: true,
        publishedConfig: true,
        status: true,
        publishedAt: true,
        updatedAt: true,
      },
    },
  };
}

/**
 * -----------------------------------------------------
 * ♻️ Revalidation helpers (for admin API use)
 * -----------------------------------------------------
 */

// Invalidate the shell/page cache for a specific tenant by slug, domain, or id
export async function revalidateCompanyCache(identifier: string) {
  const clean = (identifier || "").replace(/^www\./, "").toLowerCase().trim();
  if (!clean) return;

  const purgeTarget = async (target: string) => {
    try {
      revalidateTag(`company:${target}`);
      revalidateTag(`company-details:${target}:lean`);
      revalidateTag(`company-details:${target}:page`);
      revalidateTag(`company-details:${target}:full`);
    } catch (e) { }

    try {
      await cacheDel(`tenant:${target}:company_details:*`);
      await cacheDel(`tenant:${target}:storefront:*`);
      await cacheDel(`tenant:${target}:config:*`);
      await cacheDel(`company-details:${target}:*`);
    } catch (e) { }
  };

  await purgeTarget(clean);

  // Invalidate any associated slug/domain/id aliases so cross-tenant cache remains in sync
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(clean);
  try {
    const company = await prisma.company.findFirst({
      where: isObjectId ? { id: clean } : { OR: [{ slug: clean }, { domain: clean }] },
      select: { id: true, slug: true, domain: true },
    });
    if (company) {
      if (company.id && company.id !== clean) await purgeTarget(company.id);
      if (company.slug && company.slug.toLowerCase() !== clean) await purgeTarget(company.slug.toLowerCase());
      if (company.domain && company.domain.toLowerCase() !== clean) await purgeTarget(company.domain.toLowerCase());
    }
  } catch (e) { }
}

// Invalidate specific storefront catalog subsets for a tenant
export async function revalidateStore(companyId: string) {
  if (!companyId) return;

  try {
    revalidateTag(`products-${companyId}`);
    revalidateTag(`categories-${companyId}`);
    revalidateTag(`blogs-${companyId}`);
    revalidateTag(`testimonials-${companyId}`);
    revalidateTag(`products-by-flag`);
  } catch (e) { }

  // Invalidate Redis / in-memory cache pipelines
  try {
    await cacheDel(`tenant:${companyId}:products:*`);
    await cacheDel(`tenant:${companyId}:productsByFlag:*`);
    await cacheDel(`tenant:${companyId}:categories:*`);
    await cacheDel(`shop:products:${companyId}:*`);
    await cacheDel(`shop:productsByCategory:*${companyId}*`);
  } catch (e) { }
}

