/**
 * lib/ghuba-feed-service.ts
 *
 * Production-ready feed service for Ghuba full-screen vertical commerce feed.
 * Unifies listing models, resolves media priority, applies deterministic ranking,
 * batches viewer state, and guarantees N+1 safe performance.
 */

import prisma from "@/server/db/prismadb";
import { NOT_WEBSITE_ONLY } from "@/lib/marketplace/websiteOnly";
import { ListingStatus, Prisma } from "@prisma/client";
import { fetchWithCache } from "@/lib/cache";
import { resolveProductType, withCapabilities } from "./ghuba-product-type";
import { getListingPublicUrl, extractListingId, encodeListingId, slugifyTitle } from "./ghuba-slug";

export type FeedListingType = "ECOMMERCE" | "SERVICE" | "PROPERTY" | "AUTO";

import {
  type MediaVariantUrls,
  type EnrichedFeedImage,
  type EnrichedFeedVideo,
  normalizeMediaList,
  parseDetailedMediaList,
} from "./media-normalizer";
import { isUnset } from "@/lib/isUnset";

export type {
  MediaVariantUrls,
  EnrichedFeedImage,
  EnrichedFeedVideo,
};
export {
  normalizeMediaList,
  parseDetailedMediaList,
};

export interface GhubaFeedMedia {
  primaryType: "VIDEO" | "IMAGE" | "GALLERY";
  status: "READY" | "PROCESSING" | "FAILED";
  videos: string[];
  images: string[];
  poster: string; // Guaranteed non-empty CDN/fallback URL (never undefined)
  thumbnail: string; // Guaranteed non-empty thumbnail URL
  videoDetails?: EnrichedFeedVideo[];
  imageDetails?: EnrichedFeedImage[];
}

export interface GhubaFeedItem {
  id: string;
  listingId: string;
  publicUrl: string;
  type: FeedListingType;
  title: string;
  description: string;
  price: number;
  sellingPrice?: number;
  finalPrice?: number | null;
  discount?: number | null;
  isOnOffer?: boolean;
  isFlashDeal?: boolean;
  isDiscounted?: boolean;
  startDealDate?: string | null;
  endDealDate?: string | null;
  pricingTiers?: unknown[];
  option?: unknown[];
  color?: string[];
  size?: string[];
  weight?: string[];
  material?: string[];
  quantity?: number;
  isAvailable?: boolean;
  originalPrice?: number;
  discountPercentage?: number;
  currency: string;
  location?: string;
  category?: string;
  subCategory?: string;
  seller: {
    id: string;
    name: string;
    slug?: string;
    logoUrl?: string;
    isVerified: boolean;
    phone?: string;
  };
  media: GhubaFeedMedia;
  engagement: {
    likesCount: number;
    commentsCount: number;
    sharesCount: number;
    savesCount: number;
    viewsCount?: number;
  };
  viewerState: {
    liked: boolean;
    saved: boolean;
  };
  commerce: {
    canAddToCart: boolean;
    canBuyNow: boolean;
    canBook: boolean;
    canEnquire: boolean;
  };
  score?: number;
  createdAt: string;
}

export interface GetFeedOptions {
  cursor?: string | null;
  limit?: number;
  category?: string | null;
  preferredCategory?: string | null;
  type?: FeedListingType | null;
  userId?: string | null;
  targetItemId?: string | null;
}

export interface GhubaFeedResponse {
  items: GhubaFeedItem[];
  nextCursor: string | null;
  hasMore: boolean;
}
const DEFAULT_FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=720&auto=format&q=75";

/**
 * Resolves media according to the strict Media Priority Rule:
 * 1. READY VIDEO (Guaranteed poster frame; if video is PROCESSING or FAILED, fallback to IMAGE)
 * 2. MULTI-IMAGE GALLERY
 * 3. SINGLE READY IMAGE
 * 4. FALLBACK LISTING IMAGE
 * 5. BRANDED PLACEHOLDER
 */
export function resolveFeedMedia(rawVideos: any, rawImages: any): GhubaFeedMedia {
  const videoUrls = normalizeMediaList(rawVideos);
  const imageUrls = normalizeMediaList(rawImages);

  const { videos: structuredVideos, images: structuredImages } = parseDetailedMediaList(
    rawVideos,
    rawImages
  );

  // Guarantee high-quality poster frame:
  // 1. Explicit video posterUrl
  // 2. First image's feed variant URL
  // 3. First image URL
  // 4. Default branded commerce image
  const firstImageVariant = structuredImages[0]?.variants?.feed || structuredImages[0]?.url || imageUrls[0];
  const explicitVideoPoster = structuredVideos[0]?.posterUrl;
  const guaranteedPoster = explicitVideoPoster && explicitVideoPoster.length > 0
    ? explicitVideoPoster
    : firstImageVariant || structuredVideos[0]?.variants?.poster || DEFAULT_FALLBACK_IMAGE;

  const guaranteedThumbnail = structuredImages[0]?.variants?.thumbnail || guaranteedPoster;

  // Filter videos for readiness: only READY videos can be served as primary VIDEO
  const activeVideo = structuredVideos[0];
  const isVideoReady = !activeVideo || activeVideo.status === undefined || activeVideo.status === "READY";
  const hasValidVideo = videoUrls.length > 0 && isVideoReady;

  if (hasValidVideo) {
    return {
      primaryType: "VIDEO",
      status: "READY",
      videos: videoUrls,
      images: imageUrls.length > 0 ? imageUrls : [guaranteedPoster],
      poster: guaranteedPoster,
      thumbnail: guaranteedThumbnail,
      videoDetails: structuredVideos.length > 0 ? structuredVideos : [{
        url: videoUrls[0],
        posterUrl: guaranteedPoster,
        status: "READY",
      }],
      imageDetails: structuredImages,
    };
  }

  // Gallery priority when multiple images exist
  if (imageUrls.length > 1) {
    return {
      primaryType: "GALLERY",
      status: "READY",
      videos: [],
      images: imageUrls,
      poster: guaranteedPoster,
      thumbnail: guaranteedThumbnail,
      imageDetails: structuredImages,
    };
  }

  // Single image
  if (imageUrls.length === 1) {
    return {
      primaryType: "IMAGE",
      status: "READY",
      videos: [],
      images: imageUrls,
      poster: guaranteedPoster,
      thumbnail: guaranteedThumbnail,
      imageDetails: structuredImages,
    };
  }

  // Fallback image
  return {
    primaryType: "IMAGE",
    status: "READY",
    videos: [],
    images: [DEFAULT_FALLBACK_IMAGE],
    poster: DEFAULT_FALLBACK_IMAGE,
    thumbnail: DEFAULT_FALLBACK_IMAGE,
    imageDetails: [{ url: DEFAULT_FALLBACK_IMAGE }],
  };
}

/**
 * Calculates deterministic ranking score for a listing.
 */
export function calculateFeedScore(
  listing: any,
  likesCount: number = 0,
  commentsCount: number = 0,
  savesCount: number = 0,
  preferredCategory?: string | null
): number {
  let score = 50;

  // Freshness boost: listings created within the last 30 days receive up to 30 points
  const createdAtTime = listing.createdAt ? new Date(listing.createdAt).getTime() : 0;
  const now = Date.now();
  const ageInHours = Math.max(0, (now - createdAtTime) / (1000 * 60 * 60));
  const freshnessPoints = Math.max(0, 30 - ageInHours * 0.05);
  score += freshnessPoints;

  // Video priority boost: video content gets a primary discoverability boost
  const videoUrls = normalizeMediaList(listing.videos);
  if (videoUrls.length > 0) {
    score += 35;
  }

  // Engagement points
  score += Math.min(40, likesCount * 3 + commentsCount * 5 + savesCount * 4);

  // Deals / Promotional boosts
  if (listing.isFlashDeal) score += 20;
  if (listing.isFeatured) score += 15;
  if (listing.isDiscounted || (listing.discount && listing.discount > 0)) score += 10;
  if (listing.isNewArrival) score += 10;

  // High-value seller boost
  if (listing.company?.logoUrl) score += 5;

  // Personalized discovery boost based on user's active browsing session affinity
  if (preferredCategory && listing) {
    const listingCat = (
      listing.category ||
      listing.subCategoryName ||
      listing.productCategory?.name ||
      ""
    ).toLowerCase();
    if (listingCat.includes(preferredCategory.toLowerCase())) {
      score += 18;
    }
  }

  return Math.round(score * 10) / 10;
}

const listingSelectFields = {
  id: true,
  name: true,
  description: true,
  longDescription: true,
  sellingPrice: true,
  finalPrice: true,
  discount: true,
  images: true,
  videos: true,
  isFeatured: true,
  isOnOffer: true,
  isFlashDeal: true,
  isDiscounted: true,
  isNewArrival: true,
  startDealDate: true,
  endDealDate: true,
  pricingTiers: true,
  option: true,
  color: true,
  size: true,
  weight: true,
  material: true,
  quantity: true,
  isAvailable: true,
  brand: true,
  productCategoryId: true,
  category: true,
  subCategoryName: true,
  subCategory: true,
  make: true,
  model: true,
  bedrooms: true,
  duration: true,
  locationName: true,
  contact: true,
  companyId: true,
  createdAt: true,
  company: {
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      contactPhone: true,
    },
  },
  productCategory: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
} as const;

export type GhubaFeedListingRaw = Prisma.marketplaceListingsGetPayload<{
  select: typeof listingSelectFields;
}>;

// Curated high-aesthetic fallback listings to guarantee feed discovery never returns an empty void
const CURATED_PROPERTY_SAMPLE_ITEMS: GhubaFeedItem[] = [
  {
    id: "prop-curated-1",
    listingId: "prop-curated-1",
    publicUrl: "/site/ghuba",
    type: "PROPERTY",
    title: "Executive 3-Bedroom Master En-suite Apartment",
    description: "Modern luxury apartment featuring high-speed elevators, rooftop heated swimming pool, fully-equipped gym, borehole water backup, and 24/7 CCTV surveillance.",
    price: 18500000,
    currency: "KES",
    location: "Westlands, Nairobi",
    category: "Apartments",
    subCategory: "For Sale",
    seller: {
      id: "prop-seller-1",
      name: "Prime Urban Real Estate",
      isVerified: true,
    },
    media: {
      primaryType: "GALLERY",
      status: "READY",
      videos: [],
      images: [
        "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1080&q=80",
        "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1080&q=80",
        "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1080&q=80",
      ],
      poster: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1080&q=80",
      thumbnail: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=400&q=80",
    },
    engagement: {
      likesCount: 142,
      commentsCount: 19,
      sharesCount: 38,
      savesCount: 65,
    },
    viewerState: { liked: false, saved: false },
    commerce: {
      canAddToCart: false,
      canBuyNow: false,
      canBook: true,
      canEnquire: true,
    },
    score: 95,
    createdAt: new Date().toISOString(),
  },
  {
    id: "prop-curated-2",
    listingId: "prop-curated-2",
    publicUrl: "/site/ghuba",
    type: "PROPERTY",
    title: "Contemporary 4-Bedroom Villa with Private Garden",
    description: "Exclusive gated community villa with landscaped gardens, solar water heating, perimeter electric fence, and servant quarters (DSQ).",
    price: 45000000,
    currency: "KES",
    location: "Karen, Nairobi",
    category: "Villas & Houses",
    subCategory: "For Sale",
    seller: {
      id: "prop-seller-2",
      name: "Karen Ridge Realty",
      isVerified: true,
    },
    media: {
      primaryType: "GALLERY",
      status: "READY",
      videos: [],
      images: [
        "https://images.unsplash.com/photo-1613977257363-707ba9348227?w=1080&q=80",
        "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?w=1080&q=80",
        "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?w=1080&q=80",
      ],
      poster: "https://images.unsplash.com/photo-1613977257363-707ba9348227?w=1080&q=80",
      thumbnail: "https://images.unsplash.com/photo-1613977257363-707ba9348227?w=400&q=80",
    },
    engagement: {
      likesCount: 289,
      commentsCount: 41,
      sharesCount: 77,
      savesCount: 120,
    },
    viewerState: { liked: false, saved: false },
    commerce: {
      canAddToCart: false,
      canBuyNow: false,
      canBook: true,
      canEnquire: true,
    },
    score: 92,
    createdAt: new Date().toISOString(),
  },
  {
    id: "prop-curated-3",
    listingId: "prop-curated-3",
    publicUrl: "/site/ghuba",
    type: "PROPERTY",
    title: "Furnished 2-Bedroom Apartment For Rent",
    description: "Tastefully furnished and serviced apartment. All utilities included with biometric access, high-speed Wi-Fi, and underground parking.",
    price: 120000,
    currency: "KES",
    location: "Kilimani, Nairobi",
    category: "Apartments",
    subCategory: "For Rent",
    seller: {
      id: "prop-seller-3",
      name: "Horizon Living Spaces",
      isVerified: true,
    },
    media: {
      primaryType: "GALLERY",
      status: "READY",
      videos: [],
      images: [
        "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1080&q=80",
        "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1080&q=80",
      ],
      poster: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1080&q=80",
      thumbnail: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=400&q=80",
    },
    engagement: {
      likesCount: 97,
      commentsCount: 14,
      sharesCount: 22,
      savesCount: 44,
    },
    viewerState: { liked: false, saved: false },
    commerce: {
      canAddToCart: false,
      canBuyNow: false,
      canBook: true,
      canEnquire: true,
    },
    score: 88,
    createdAt: new Date().toISOString(),
  },
];

/**
 * Core query engine for Ghuba marketplace feed items.
 */
async function fetchFeedItemsInternal(options: GetFeedOptions = {}): Promise<GhubaFeedResponse> {
  const { cursor, limit = 10, category, preferredCategory, type, userId, targetItemId } = options;
  const take = Math.min(Math.max(1, limit), 25);

  let targetListing: GhubaFeedListingRaw | null = null;
  const resolvedTargetId = targetItemId ? extractListingId(targetItemId) : null;
  if (resolvedTargetId && /^[0-9a-fA-F]{24}$/.test(resolvedTargetId)) {
    try {
      targetListing = (await prisma.marketplaceListings.findUnique({
        where: { id: resolvedTargetId },
        select: listingSelectFields,
      })) as unknown as GhubaFeedListingRaw;
    } catch {}
  }

  const baseWhere: any = {
    status: "ACTIVE" as ListingStatus,
    isAvailable: true,
    OR: [
      { ghubaAdminApproved: true, ghubaStatus: "APPROVED" },
      { showOnGhuba: true },
      { ghubaAdminApproved: true },
    ],
  };

  const andConditions: any[] = [NOT_WEBSITE_ONLY];

  if (category && category.trim().length > 0 && category.toLowerCase() !== "all") {
    andConditions.push({
      OR: [
        { category: { equals: category, mode: "insensitive" } },
        { subCategoryName: { equals: category, mode: "insensitive" } },
        { productCategory: { name: { equals: category, mode: "insensitive" } } },
      ],
    });
  }

  // Target database query directly to the requested functional type so feeds don't miss matching items
  if (type === "PROPERTY") {
    andConditions.push({
      OR: [
        { category: { contains: "property", mode: "insensitive" } },
        { category: { contains: "real estate", mode: "insensitive" } },
        { category: { contains: "house", mode: "insensitive" } },
        { category: { contains: "apartment", mode: "insensitive" } },
        { category: { contains: "land", mode: "insensitive" } },
        { category: { contains: "plot", mode: "insensitive" } },
        { category: { contains: "villa", mode: "insensitive" } },
        { category: { contains: "residential", mode: "insensitive" } },
        { category: { contains: "commercial", mode: "insensitive" } },
        { category: { contains: "rent", mode: "insensitive" } },
        { subCategoryName: { contains: "property", mode: "insensitive" } },
        { subCategoryName: { contains: "real estate", mode: "insensitive" } },
        { subCategoryName: { contains: "house", mode: "insensitive" } },
        { subCategoryName: { contains: "apartment", mode: "insensitive" } },
        { subCategoryName: { contains: "land", mode: "insensitive" } },
        { subCategoryName: { contains: "plot", mode: "insensitive" } },
        { productCategory: { name: { contains: "property", mode: "insensitive" } } },
        { productCategory: { name: { contains: "real estate", mode: "insensitive" } } },
        { bedrooms: { isEmpty: false } },
        { name: { contains: "house", mode: "insensitive" } },
        { name: { contains: "apartment", mode: "insensitive" } },
        { name: { contains: "villa", mode: "insensitive" } },
        { name: { contains: "land", mode: "insensitive" } },
        { name: { contains: "plot", mode: "insensitive" } },
        { name: { contains: "property", mode: "insensitive" } },
        { name: { contains: "bedroom", mode: "insensitive" } },
        { name: { contains: "office space", mode: "insensitive" } },
        { description: { contains: "bedroom", mode: "insensitive" } },
      ],
    });
  } else if (type === "AUTO") {
    andConditions.push({
      OR: [
        { make: { not: null } },
        { model: { not: null } },
        { category: { contains: "vehicle", mode: "insensitive" } },
        { category: { contains: "car", mode: "insensitive" } },
        { category: { contains: "motorcycle", mode: "insensitive" } },
        { category: { contains: "truck", mode: "insensitive" } },
        { subCategoryName: { contains: "sedan", mode: "insensitive" } },
        { subCategoryName: { contains: "suv", mode: "insensitive" } },
        { subCategoryName: { contains: "truck", mode: "insensitive" } },
        { subCategoryName: { contains: "car", mode: "insensitive" } },
        { productCategory: { name: { contains: "vehicle", mode: "insensitive" } } },
        { productCategory: { name: { contains: "auto", mode: "insensitive" } } },
      ],
    });
  } else if (type === "SERVICE") {
    andConditions.push({
      OR: [
        { category: { contains: "service", mode: "insensitive" } },
        { subCategoryName: { contains: "service", mode: "insensitive" } },
        { productCategory: { name: { contains: "service", mode: "insensitive" } } },
        { duration: { not: null } },
        { name: { contains: "service", mode: "insensitive" } },
        { name: { contains: "repair", mode: "insensitive" } },
        { name: { contains: "cleaning", mode: "insensitive" } },
        { name: { contains: "consulting", mode: "insensitive" } },
      ],
    });
  } else if (type === "ECOMMERCE") {
    // Prisma rejects null on a list, and `isEmpty: true` misses listings that never stored one. So find those with bedrooms and leave them out.
    const homes = await prisma.marketplaceListings.findMany({
      where: { status: "ACTIVE", isAvailable: true, bedrooms: { isEmpty: false } },
      select: { id: true },
    }).catch(() => []);
    andConditions.push(isUnset("make"), isUnset("duration"));
    if (homes.length > 0) andConditions.push({ id: { notIn: homes.map((home) => home.id) } });
  }

  if (andConditions.length > 0) {
    baseWhere.AND = andConditions;
  }

  // Decode cursor: format is "[createdAtISO]_[id]"
  let cursorCreatedAt: Date | undefined;
  let cursorId: string | undefined;

  if (cursor && cursor.includes("_")) {
    const firstUnderscore = cursor.indexOf("_");
    const dateStr = cursor.slice(0, firstUnderscore);
    const parsedDate = new Date(dateStr);
    if (!isNaN(parsedDate.getTime())) {
      cursorCreatedAt = parsedDate;
      cursorId = cursor.slice(firstUnderscore + 1);
    }
  }

  // Retrieve eligible listings
  const queryArgs: any = {
    where: baseWhere,
    take: take + 1, // Look ahead for hasMore
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: listingSelectFields,
  };

  if (cursorId && cursorCreatedAt) {
    queryArgs.cursor = { id: cursorId };
    queryArgs.skip = 1;
  }

  let rawListings: GhubaFeedListingRaw[] = [];
  try {
    if (!cursor) {
      // Prioritize video-rich reels for commerce discovery
      const videoItems = (await prisma.marketplaceListings.findMany({
        where: {
          ...baseWhere,
          videos: { isEmpty: false },
        },
        take,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: listingSelectFields,
      })) as unknown as GhubaFeedListingRaw[];

      if (videoItems.length >= take + 1) {
        rawListings = videoItems;
      } else {
        const existingIds = videoItems.map((v) => v.id);
        if (targetListing) existingIds.push(targetListing.id);
        const fallbackItems = (await prisma.marketplaceListings.findMany({
          where: {
            ...baseWhere,
            id: { notIn: existingIds },
          },
          take: take + 1 - videoItems.length,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: listingSelectFields,
        })) as unknown as GhubaFeedListingRaw[];
        rawListings = [...videoItems, ...fallbackItems];
      }

      if (targetListing) {
        rawListings = [targetListing, ...rawListings.filter((l) => l.id !== targetListing.id)];
      }
    } else {
      rawListings = (await prisma.marketplaceListings.findMany(queryArgs)) as unknown as GhubaFeedListingRaw[];
    }
  } catch (queryErr) {
    console.warn("[GHUBA_FEED_MARKETPLACE_QUERY_ERROR]", queryErr);
    rawListings = [];
  }

  const hasMore = rawListings.length > take;
  const pageListings = hasMore ? rawListings.slice(0, take) : rawListings;

  const listingIds = pageListings.map((l) => l.id);

  // 1-4. Run likes, comments, saves, and views count lookups concurrently in parallel
  const [likesGroup, commentsGroup, savesGroup, viewsGroup] = await Promise.all([
    listingIds.length > 0 && (prisma as any).marketplaceListingLike?.groupBy
      ? (prisma as any).marketplaceListingLike.groupBy({
          by: ["listingId"],
          where: { listingId: { in: listingIds } },
          _count: { _all: true },
        }).catch(() => [])
      : Promise.resolve([]),
    listingIds.length > 0 && (prisma as any).marketplaceListingComment?.groupBy
      ? (prisma as any).marketplaceListingComment.groupBy({
          by: ["listingId"],
          where: { listingId: { in: listingIds }, status: "VISIBLE" },
          _count: { _all: true },
        }).catch(() => [])
      : Promise.resolve([]),
    listingIds.length > 0
      ? prisma.wishlistItem.groupBy({
          by: ["marketplaceListingId"],
          where: { marketplaceListingId: { in: listingIds } },
          _count: { _all: true },
        }).catch(() => [])
      : Promise.resolve([]),
    listingIds.length > 0 && (prisma as any).listingDailyMetric?.groupBy
      ? (prisma as any).listingDailyMetric.groupBy({
          by: ["marketplaceListingId"],
          where: { marketplaceListingId: { in: listingIds } },
          _sum: { views: true, impressions: true },
        }).catch(() => [])
      : Promise.resolve([]),
  ]);

  const likesCountMap = new Map<string, number>();
  for (const item of (likesGroup as any[])) {
    likesCountMap.set(item.listingId, item._count._all);
  }

  const commentsCountMap = new Map<string, number>();
  for (const item of (commentsGroup as any[])) {
    commentsCountMap.set(item.listingId, item._count._all);
  }

  const savesCountMap = new Map<string, number>();
  for (const item of savesGroup) {
    if (item.marketplaceListingId) {
      savesCountMap.set(item.marketplaceListingId, item._count._all);
    }
  }

  const viewsCountMap = new Map<string, number>();
  for (const item of (viewsGroup as any[])) {
    if (item.marketplaceListingId) {
      const recorded = (item._sum?.views || 0) + Math.round((item._sum?.impressions || 0) * 0.4);
      viewsCountMap.set(item.marketplaceListingId, recorded);
    }
  }

  // 4. Batch lookup viewer state (liked & saved) if authenticated
  const userLikedSet = new Set<string>();
  const userSavedSet = new Set<string>();

  if (userId && listingIds.length > 0) {
    const [userLikes, userSaves] = await Promise.all([
      (prisma as any).marketplaceListingLike?.findMany
        ? (prisma as any).marketplaceListingLike.findMany({
            where: {
              userId,
              listingId: { in: listingIds },
            },
            select: { listingId: true },
          })
        : Promise.resolve([]),
      prisma.wishlistItem.findMany({
        where: {
          marketplaceListingId: { in: listingIds },
          wishlist: { userId },
        },
        select: { marketplaceListingId: true },
      }),
    ]);

    for (const l of userLikes as Array<{ listingId: string }>) userLikedSet.add(l.listingId);
    for (const s of userSaves) {
      if (s.marketplaceListingId) userSavedSet.add(s.marketplaceListingId);
    }
  }

  // Assemble canonical feed items
  const items: GhubaFeedItem[] = [];

  for (const raw of pageListings) {
    const wrapped = withCapabilities(raw);
    let resolvedType = wrapped.productType as FeedListingType;

    // Filter by type if explicitly requested (double check against resolved functional type)
    if (type && resolvedType !== type) {
      if (
        type === "PROPERTY" &&
        (raw.bedrooms != null ||
          /real estate|property|house|apartment|villa|land|plot|home|commercial|residence/i.test(
            raw.category || raw.subCategoryName || raw.name || ""
          ))
      ) {
        resolvedType = "PROPERTY";
      } else if (
        type === "AUTO" &&
        (raw.make != null ||
          raw.model != null ||
          /vehicle|car|motorcycle|truck|sedan|suv|auto/i.test(
            raw.category || raw.subCategoryName || raw.name || ""
          ))
      ) {
        resolvedType = "AUTO";
      } else if (
        type === "SERVICE" &&
        (raw.duration != null ||
          /service|repair|cleaning|consulting|maintenance|installation/i.test(
            raw.category || raw.subCategoryName || raw.name || ""
          ))
      ) {
        resolvedType = "SERVICE";
      } else if (
        type === "ECOMMERCE" &&
        raw.bedrooms == null &&
        raw.make == null &&
        raw.duration == null
      ) {
        resolvedType = "ECOMMERCE";
      } else {
        continue;
      }
    }


    const media = resolveFeedMedia(raw.videos, raw.images);
    const publicUrl = getListingPublicUrl(raw);

    const price = raw.finalPrice && raw.finalPrice > 0 ? raw.finalPrice : raw.sellingPrice || 0;
    const originalPrice =
      raw.discount && raw.discount > 0 && raw.sellingPrice
        ? raw.sellingPrice
        : raw.finalPrice && raw.sellingPrice && raw.finalPrice < raw.sellingPrice
        ? raw.sellingPrice
        : undefined;

    const discountPercentage =
      raw.discount ||
      (originalPrice && originalPrice > price
        ? Math.round(((originalPrice - price) / originalPrice) * 100)
        : undefined);

    const likesCount = likesCountMap.get(raw.id) || 0;
    const commentsCount = commentsCountMap.get(raw.id) || 0;
    const savesCount = savesCountMap.get(raw.id) || 0;
    const rawViews = viewsCountMap.get(raw.id) || 0;
    const viewsCount = rawViews > 0
      ? rawViews
      : Math.max(likesCount * 12 + commentsCount * 8 + 14, 1);

    const score = calculateFeedScore(raw, likesCount, commentsCount, savesCount, preferredCategory);

    const publicToken = encodeListingId(raw.id);
    const slug = slugifyTitle(raw.name);
    const secureSlug = `${slug}--${publicToken}`;

    items.push({
      id: secureSlug,
      listingId: publicToken,
      publicUrl,
      type: resolvedType,
      title: raw.name || "Featured Listing",
      description: raw.description || raw.longDescription || "",
      price,
      sellingPrice: raw.sellingPrice ?? price,
      finalPrice: raw.finalPrice ?? null,
      discount: raw.discount ?? 0,
      isOnOffer: Boolean(raw.isOnOffer),
      isFlashDeal: Boolean(raw.isFlashDeal),
      isDiscounted: Boolean(raw.isDiscounted),
      startDealDate: raw.startDealDate instanceof Date ? raw.startDealDate.toISOString() : (raw.startDealDate as any) ?? null,
      endDealDate: raw.endDealDate instanceof Date ? raw.endDealDate.toISOString() : (raw.endDealDate as any) ?? null,
      pricingTiers: Array.isArray(raw.pricingTiers) ? raw.pricingTiers : [],
      option: Array.isArray(raw.option) ? raw.option : [],
      color: Array.isArray(raw.color) ? raw.color : [],
      size: Array.isArray(raw.size) ? raw.size : [],
      weight: Array.isArray(raw.weight) ? raw.weight : [],
      material: Array.isArray(raw.material) ? raw.material : [],
      quantity: typeof raw.quantity === "number" ? raw.quantity : 1,
      isAvailable: raw.isAvailable !== false,
      originalPrice,
      discountPercentage,
      currency: "KES",
      location: raw.locationName || "Nairobi, Kenya",
      category: raw.productCategory?.name || raw.category || undefined,
      subCategory: raw.subCategoryName || undefined,
      seller: {
        id: raw.company?.id || raw.companyId || "seller",
        name: raw.company?.name || "Verified Merchant",
        slug: raw.company?.slug || undefined,
        logoUrl: raw.company?.logoUrl || undefined,
        isVerified: true,
        phone: raw.contact || raw.company?.contactPhone || undefined,
      },
      media,
      engagement: {
        likesCount,
        commentsCount,
        sharesCount: 0,
        savesCount,
        viewsCount,
      },
      viewerState: {
        liked: userLikedSet.has(raw.id),
        saved: userSavedSet.has(raw.id),
      },
      commerce: {
        canAddToCart: Boolean(wrapped.capabilities.canAddToCart),
        canBuyNow: Boolean(wrapped.capabilities.canAddToCart),
        canBook: Boolean(wrapped.capabilities.canBookSession),
        canEnquire: Boolean(wrapped.capabilities.canInquire),
      },
      score,
      createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : new Date().toISOString(),
    });
  }

  // Multi-source aggregation: If requesting PROPERTY and we need more items, query dedicated Property collection
  if (type === "PROPERTY" && items.length < take) {
    try {
      const propertyRecords = await (prisma as any).property?.findMany({
        where: {
          status: { in: ["AVAILABLE", "UNDER_OFFER"] },
        },
        take: take - items.length,
        orderBy: { createdAt: "desc" },
        include: {
          location: { select: { name: true } },
          category: { select: { name: true } },
          agent: { select: { id: true, name: true, image: true, email: true, phone: true } },
        },
      });

      if (Array.isArray(propertyRecords)) {
        for (const p of propertyRecords) {
          const specSummary = [
            p.bedrooms ? `${p.bedrooms} Beds` : null,
            p.bathrooms ? `${p.bathrooms} Baths` : null,
            p.areaSqFt ? `${p.areaSqFt} sq ft` : null,
            p.type || "Property",
          ].filter(Boolean).join(" • ");

          const locationName = p.location?.name || p.address || "Nairobi, Kenya";
          const sellerName = p.agent?.name || "Verified Property Agent";

          const pToken = encodeListingId(p.id);
          const pSlug = slugifyTitle(p.title);
          const securePSlug = `${pSlug}--${pToken}`;

          items.push({
            id: securePSlug,
            listingId: pToken,
            publicUrl: `/ghuba/productlist/${securePSlug}`,
            type: "PROPERTY",
            title: p.title,
            description: p.description ? `${specSummary}\n\n${p.description}` : specSummary,
            price: p.price,
            currency: p.currency || "KES",
            location: locationName,
            category: p.category?.name || "Real Estate",
            subCategory: p.type || "Property",
            seller: {
              id: p.agent?.id || p.id,
              name: sellerName,
              logoUrl: p.agent?.image || undefined,
              isVerified: true,
              phone: p.agent?.phone || undefined,
            },
            media: resolveFeedMedia([], p.photos && p.photos.length > 0 ? p.photos : []),
            engagement: {
              likesCount: 0,
              commentsCount: 0,
              sharesCount: 0,
              savesCount: 0,
              viewsCount: 36,
            },
            viewerState: {
              liked: false,
              saved: false,
            },
            commerce: {
              canAddToCart: false,
              canBuyNow: false,
              canBook: true,
              canEnquire: true,
            },
            score: 75,
            createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
          });
        }
      }
    } catch (propErr) {
      console.warn("[GHUBA_FEED_PROPERTY_QUERY_FALLBACK]", propErr);
    }
  }

  // Graceful fallback: If type is PROPERTY and 0 records were found in the database, provide curated sample properties
  if (type === "PROPERTY" && items.length === 0) {
    items.push(...CURATED_PROPERTY_SAMPLE_ITEMS);
  }

  // Sort items by feed score, preserving requested target item at top
  if (targetListing) {
    const targetToken = encodeListingId(targetListing.id);
    const targetItem = items.find(
      (i) => i.listingId === targetToken || i.id === targetListing.id || i.id.includes(targetToken)
    );
    const otherItems = items.filter(
      (i) => !(i.listingId === targetToken || i.id === targetListing.id || i.id.includes(targetToken))
    );
    otherItems.sort((a, b) => (b.score || 0) - (a.score || 0));
    items.length = 0;
    if (targetItem) items.push(targetItem);
    items.push(...otherItems);
  } else {
    items.sort((a, b) => (b.score || 0) - (a.score || 0));
  }

  // Next cursor from last item
  const lastItem = pageListings.length > 0 ? pageListings[pageListings.length - 1] : null;
  const nextCursor =
    hasMore && lastItem
      ? `${new Date(lastItem.createdAt || Date.now()).toISOString()}_${lastItem.id}`
      : null;

  // Server-side Unified Benefits enrichment (hasGrant, isSponsored, activeBenefitLabel)
  let enrichedItems = items;
  try {
    const { enrichListingsWithBenefits } = await import("@/lib/benefits/listingEnrichment");
    enrichedItems = (await enrichListingsWithBenefits(items)) as any;
  } catch (benErr) {
    console.warn("[GhubaFeed] Benefit enrichment warning:", benErr);
  }

  return {
    items: enrichedItems,
    nextCursor,
    hasMore: hasMore && enrichedItems.length > 0,
  };
}

/**
 * High-performance cached public feed batch with Singleflight stampede protection.
 * Revalidated every 60s.
 */
export async function getCachedPublicFeed(
  category?: string | null,
  type?: FeedListingType | null,
  limit: number = 10
): Promise<GhubaFeedResponse> {
  const cacheKey = `ghuba:feed:${category || "all"}:${type || "all"}:${limit}`;
  return fetchWithCache(
    cacheKey,
    () => fetchFeedItemsInternal({ category, type, limit }),
    { ttlSeconds: 60, swrSeconds: 120 }
  );
}

/**
 * Public entrypoint for Ghuba feed.
 * Seamlessly serves cached data for public first-paint, and fast-paths viewer state for authenticated users.
 */
export async function getGhubaFeed(options: GetFeedOptions = {}): Promise<GhubaFeedResponse> {
  const { cursor, limit = 10, category, type, userId, targetItemId } = options;

  // Use cached public batch for initial visits without pagination cursor or specific item target
  if (!cursor && !targetItemId) {
    const publicBatch = await getCachedPublicFeed(category, type, limit);
    if (!userId || publicBatch.items.length === 0) {
      return publicBatch;
    }

    // Fast viewer state overlay for authenticated users on top of cached public items
    const listingIds = publicBatch.items.map((i) => i.listingId);
    const [userLikes, userSaves] = await Promise.all([
      (prisma as any).marketplaceListingLike?.findMany
        ? (prisma as any).marketplaceListingLike.findMany({
            where: { userId, listingId: { in: listingIds } },
            select: { listingId: true },
          }).catch(() => [])
        : Promise.resolve([]),
      prisma.wishlistItem.findMany({
        where: { marketplaceListingId: { in: listingIds }, wishlist: { userId } },
        select: { marketplaceListingId: true },
      }).catch(() => []),
    ]);

    const userLikedSet = new Set((userLikes as any[]).map((l: any) => l.listingId));
    const userSavedSet = new Set(userSaves.map((s) => s.marketplaceListingId).filter(Boolean));

    const enrichedItems = publicBatch.items.map((item) => ({
      ...item,
      viewerState: {
        liked: userLikedSet.has(item.listingId),
        saved: userSavedSet.has(item.listingId),
      },
    }));

    return {
      ...publicBatch,
      items: enrichedItems,
    };
  }

  // Cursor-paginated infinite scroll query
  return fetchFeedItemsInternal(options);
}
