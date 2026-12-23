/**
 * lib/analytics/aggregationService.ts
 *
 * Core service for aggregating interaction events into precomputed daily metrics
 * and persisting raw telemetry for audit and conversion funnel analysis.
 */

import prisma from "@/server/db/prismadb";
import { TelemetryEventPayload, InteractionChannel } from "./types";

function getISODate(date: Date = new Date()): string {
  return date.toISOString().split("T")[0]; // YYYY-MM-DD
}

/**
 * In-memory cache for fast listing -> (companyId, productId) resolution
 * to avoid repetitive DB queries during high event throughput.
 */
const listingMetadataCache = new Map<
  string,
  { companyId: string | null; productId: string | null; expires: number }
>();

async function getListingMetadata(listingId: string) {
  const now = Date.now();
  const cached = listingMetadataCache.get(listingId);
  if (cached && cached.expires > now) {
    return cached;
  }

  try {
    const listing = await prisma.marketplaceListings.findUnique({
      where: { id: listingId },
      select: { companyId: true, productId: true },
    });

    const meta = {
      companyId: listing?.companyId || null,
      productId: listing?.productId || null,
      expires: now + 300000, // 5 min cache
    };

    listingMetadataCache.set(listingId, meta);
    return meta;
  } catch {
    return { companyId: null, productId: null, expires: now };
  }
}

const productMetadataCache = new Map<
  string,
  { companyId: string | null; expires: number }
>();

async function getProductMetadata(productId: string) {
  const now = Date.now();
  const cached = productMetadataCache.get(productId);
  if (cached && cached.expires > now) {
    return cached;
  }

  try {
    const prod = await prisma.product.findUnique({
      where: { id: productId },
      select: { companyId: true },
    });

    const meta = {
      companyId: prod?.companyId || null,
      expires: now + 300000,
    };

    productMetadataCache.set(productId, meta);
    return meta;
  } catch {
    return { companyId: null, expires: now };
  }
}

const blogOwnerCache = new Map<string, { companyId: string | null; expires: number }>();

/** The company that owns an article. The company id in a browser event is only a claim. */
async function getBlogOwner(blogId: string): Promise<string | null> {
  const now = Date.now();
  const cached = blogOwnerCache.get(blogId);
  if (cached && cached.expires > now) return cached.companyId;
  if (blogOwnerCache.size > 5000) blogOwnerCache.clear();
  try {
    const blog = await prisma.blog.findUnique({ where: { id: blogId }, select: { companyId: true } });
    blogOwnerCache.set(blogId, { companyId: blog?.companyId || null, expires: now + 300_000 });
    return blog?.companyId || null;
  } catch {
    return null;
  }
}

/**
 * Processes a batch of telemetry events asynchronously.
 */
export async function processTelemetryBatch(events: TelemetryEventPayload[]): Promise<{
  processed: number;
  aggregated: number;
}> {
  if (!events || events.length === 0) {
    return { processed: 0, aggregated: 0 };
  }

  const today = getISODate();
  const rawEventsToCreate: any[] = [];

  // Group events by (listingId, date, channel) and (companyId, date, channel)
  const listingIncrements = new Map<string, {
    listingId: string;
    productId?: string;
    companyId: string;
    date: string;
    channel: InteractionChannel;
    increments: Record<string, number>;
  }>();

  const storeIncrements = new Map<string, {
    companyId: string;
    date: string;
    channel: InteractionChannel;
    increments: Record<string, number>;
  }>();

  const ghubaIncrements = new Map<string, {
    date: string;
    channel: InteractionChannel;
    increments: Record<string, number>;
  }>();

  const blogIncrements = new Map<string, {
    blogId: string;
    companyId: string;
    date: string;
    channel: InteractionChannel;
    increments: Record<string, number>;
  }>();

  const podcastIncrements = new Map<string, {
    podcastId: string;
    companyId: string;
    date: string;
    channel: InteractionChannel;
    increments: Record<string, number>;
  }>();

  for (const ev of events) {
    if (!ev.eventType) continue;

    let listingId = ev.marketplaceListingId;
    let productId = ev.productId;
    let companyId = ev.companyId;
    const channel: InteractionChannel = ev.channel || "STORE";

    // Auto-resolve ownership if missing and listingId is present
    if (listingId && (!companyId || !productId)) {
      const meta = await getListingMetadata(listingId);
      if (meta.companyId && !companyId) companyId = meta.companyId;
      if (meta.productId && !productId) productId = meta.productId;
    }

    // Auto-resolve companyId from productId if still missing
    if (productId && !companyId) {
      const meta = await getProductMetadata(productId);
      if (meta.companyId) companyId = meta.companyId;
    }

    // Determine metric increment field
    const field = mapEventTypeToMetricField(ev.eventType);
    const orderRevenue = ev.eventType === "ORDER_PAID"
      ? (Number(ev.metadata?.orderTotal || ev.metadata?.amount || ev.metadata?.price) || 0)
      : 0;

    // Accumulate ListingDailyMetric
    if (listingId && companyId && field) {
      const key = `${listingId}_${today}_${channel}`;
      let item = listingIncrements.get(key);
      if (!item) {
        item = {
          listingId,
          productId: productId || undefined,
          companyId,
          date: today,
          channel,
          increments: {},
        };
        listingIncrements.set(key, item);
      }
      item.increments[field] = (item.increments[field] || 0) + 1;

      // Accrue authoritative revenue on ORDER_PAID
      if (orderRevenue > 0) {
        item.increments["revenue"] = (item.increments["revenue"] || 0) + orderRevenue;
      }

      // Handle unique viewers / unique impressions
      if (field === "impressions") {
        item.increments["uniqueImpressions"] = (item.increments["uniqueImpressions"] || 0) + 1;
      }
      if (field === "views") {
        item.increments["uniqueViews"] = (item.increments["uniqueViews"] || 0) + 1;
      }
    }

    // Accumulate StoreDailyMetric
    if (companyId && field) {
      const key = `${companyId}_${today}_${channel}`;
      let item = storeIncrements.get(key);
      if (!item) {
        item = {
          companyId,
          date: today,
          channel,
          increments: {},
        };
        storeIncrements.set(key, item);
      }
      item.increments[field] = (item.increments[field] || 0) + 1;

      // Accrue authoritative revenue on ORDER_PAID
      if (orderRevenue > 0) {
        item.increments["revenue"] = (item.increments["revenue"] || 0) + orderRevenue;
      }

      if (field === "impressions") {
        item.increments["uniqueImpressions"] = (item.increments["uniqueImpressions"] || 0) + 1;
      }
      if (field === "views") {
        item.increments["uniqueViews"] = (item.increments["uniqueViews"] || 0) + 1;
      }
    }

    // Accumulate GhubaDailyMetric
    if (field) {
      const key = `${today}_${channel}`;
      let item = ghubaIncrements.get(key);
      if (!item) {
        item = {
          date: today,
          channel,
          increments: {},
        };
        ghubaIncrements.set(key, item);
      }
      item.increments[field] = (item.increments[field] || 0) + 1;

      // Accrue authoritative revenue on ORDER_PAID
      if (orderRevenue > 0) {
        item.increments["revenue"] = (item.increments["revenue"] || 0) + orderRevenue;
      }

      if (field === "impressions") {
        item.increments["uniqueImpressions"] = (item.increments["uniqueImpressions"] || 0) + 1;
      }
      if (field === "views") {
        item.increments["uniqueViews"] = (item.increments["uniqueViews"] || 0) + 1;
      }
    }

    // Accumulate BlogDailyMetric
    if (ev.blogId && (companyId = (await getBlogOwner(ev.blogId)) || undefined)) {
      const blogField = mapBlogEventType(ev.eventType);
      if (blogField) {
        const key = `${ev.blogId}_${today}_${channel}`;
        let item = blogIncrements.get(key);
        if (!item) {
          item = { blogId: ev.blogId, companyId, date: today, channel, increments: {} };
          blogIncrements.set(key, item);
        }
        item.increments[blogField] = (item.increments[blogField] || 0) + 1;
        if (ev.eventType === "BLOG_PURCHASE" && ev.metadata?.amount) {
          item.increments["revenue"] = (item.increments["revenue"] || 0) + Number(ev.metadata.amount);
        }
      }
    }

    // Accumulate PodcastDailyMetric
    if (ev.podcastId && companyId) {
      const podcastField = mapPodcastEventType(ev.eventType);
      if (podcastField) {
        const key = `${ev.podcastId}_${today}_${channel}`;
        let item = podcastIncrements.get(key);
        if (!item) {
          item = { podcastId: ev.podcastId, companyId, date: today, channel, increments: {} };
          podcastIncrements.set(key, item);
        }
        item.increments[podcastField] = (item.increments[podcastField] || 0) + 1;
        if (ev.eventType === "PODCAST_PURCHASE" && ev.metadata?.amount) {
          item.increments["revenue"] = (item.increments["revenue"] || 0) + Number(ev.metadata.amount);
        }
      }
    }

    // Prepare raw event for persistence (sampling high-volume impressions if needed)
    rawEventsToCreate.push({
      eventType: ev.eventType as any,
      marketplaceListingId: listingId || null,
      productId: productId || null,
      blogId: ev.blogId || null,
      podcastId: ev.podcastId || null,
      companyId: companyId || null,
      storeId: ev.storeId || null,
      userId: ev.userId || null,
      consumerId: ev.consumerId || null,
      customerId: ev.customerId || null,
      anonymousVisitorId: ev.anonymousVisitorId || null,
      sessionId: ev.sessionId || null,
      orderId: ev.orderId || null,
      channel: channel as any,
      sourcePage: ev.sourcePage || null,
      sourceSection: ev.sourceSection || null,
      referrer: ev.referrer || null,
      deviceType: ev.deviceType || null,
      country: ev.country || null,
      metadata: ev.metadata || undefined,
      dedupeKey: ev.dedupeKey || null,
    });
  }

  // 1. Batch insert raw interaction events
  if (rawEventsToCreate.length > 0) {
    try {
      await prisma.productInteractionEvent.createMany({
        data: rawEventsToCreate,
      });
    } catch (err: any) {
      console.warn("[AggregationService] Failed to persist raw interaction events:", err.message);
    }
  }

  // 2. Atomic upsert to ListingDailyMetric
  for (const item of listingIncrements.values()) {
    try {
      const incrementObj: Record<string, { increment: number }> = {};
      const initialData: Record<string, any> = {
        marketplaceListingId: item.listingId,
        productId: item.productId,
        companyId: item.companyId,
        date: item.date,
        channel: item.channel as any,
      };

      for (const [f, val] of Object.entries(item.increments)) {
        incrementObj[f] = { increment: val };
        initialData[f] = val;
      }

      await prisma.listingDailyMetric.upsert({
        where: {
          marketplaceListingId_date_channel: {
            marketplaceListingId: item.listingId,
            date: item.date,
            channel: item.channel as any,
          },
        },
        create: initialData as any,
        update: incrementObj as any,
      });
    } catch (err: any) {
      console.warn(`[AggregationService] Error upserting ListingDailyMetric for ${item.listingId}:`, err.message);
    }
  }

  // 3. Atomic upsert to StoreDailyMetric
  for (const item of storeIncrements.values()) {
    try {
      const incrementObj: Record<string, { increment: number }> = {};
      const initialData: Record<string, any> = {
        companyId: item.companyId,
        date: item.date,
        channel: item.channel as any,
      };

      for (const [f, val] of Object.entries(item.increments)) {
        incrementObj[f] = { increment: val };
        initialData[f] = val;
      }

      await prisma.storeDailyMetric.upsert({
        where: {
          companyId_date_channel: {
            companyId: item.companyId,
            date: item.date,
            channel: item.channel as any,
          },
        },
        create: initialData as any,
        update: incrementObj as any,
      });
    } catch (err: any) {
      console.warn(`[AggregationService] Error upserting StoreDailyMetric for ${item.companyId}:`, err.message);
    }
  }

  // 4. Atomic upsert to GhubaDailyMetric
  for (const item of ghubaIncrements.values()) {
    try {
      const incrementObj: Record<string, { increment: number }> = {};
      const initialData: Record<string, any> = {
        date: item.date,
        channel: item.channel as any,
      };

      for (const [f, val] of Object.entries(item.increments)) {
        incrementObj[f] = { increment: val };
        initialData[f] = val;
      }

      await prisma.ghubaDailyMetric.upsert({
        where: {
          date_channel: {
            date: item.date,
            channel: item.channel as any,
          },
        },
        create: initialData as any,
        update: incrementObj as any,
      });
    } catch (err: any) {
      console.warn(`[AggregationService] Error upserting GhubaDailyMetric for ${item.date}:`, err.message);
    }
  }

  // 5. Atomic upsert to BlogDailyMetric
  for (const item of blogIncrements.values()) {
    try {
      const incrementObj: Record<string, { increment: number }> = {};
      const initialData: Record<string, any> = {
        blogId: item.blogId,
        companyId: item.companyId,
        date: item.date,
        channel: item.channel as any,
      };

      for (const [f, val] of Object.entries(item.increments)) {
        incrementObj[f] = { increment: val };
        initialData[f] = val;
      }

      await prisma.blogDailyMetric.upsert({
        where: {
          blogId_date_channel: {
            blogId: item.blogId,
            date: item.date,
            channel: item.channel as any,
          },
        },
        create: initialData as any,
        update: incrementObj as any,
      });
    } catch (err: any) {
      console.warn(`[AggregationService] Error upserting BlogDailyMetric for ${item.blogId}:`, err.message);
    }
  }

  // 6. Atomic upsert to PodcastDailyMetric
  for (const item of podcastIncrements.values()) {
    try {
      const incrementObj: Record<string, { increment: number }> = {};
      const initialData: Record<string, any> = {
        podcastId: item.podcastId,
        companyId: item.companyId,
        date: item.date,
        channel: item.channel as any,
      };

      for (const [f, val] of Object.entries(item.increments)) {
        incrementObj[f] = { increment: val };
        initialData[f] = val;
      }

      await prisma.podcastDailyMetric.upsert({
        where: {
          podcastId_date_channel: {
            podcastId: item.podcastId,
            date: item.date,
            channel: item.channel as any,
          },
        },
        create: initialData as any,
        update: incrementObj as any,
      });
    } catch (err: any) {
      console.warn(`[AggregationService] Error upserting PodcastDailyMetric for ${item.podcastId}:`, err.message);
    }
  }

  return {
    processed: events.length,
    aggregated: listingIncrements.size + storeIncrements.size + ghubaIncrements.size + blogIncrements.size + podcastIncrements.size,
  };
}

function mapBlogEventType(eventType: string): string | null {
  switch (eventType) {
    case "BLOG_IMPRESSION":
      return "impressions";
    case "BLOG_VIEW":
      return "views";
    case "BLOG_READ":
      return "reads";
    case "BLOG_LIKE":
      return "likes";
    case "BLOG_SHARE":
      return "shares";
    case "BLOG_BOOKMARK":
      return "bookmarks";
    case "BLOG_PAYWALL_VIEW":
      return "paywallViews";
    case "BLOG_PURCHASE":
      return "unlocks";
    default:
      return null;
  }
}

function mapPodcastEventType(eventType: string): string | null {
  switch (eventType) {
    case "PODCAST_IMPRESSION":
      return "impressions";
    case "PODCAST_PLAY_START":
      return "playStarts";
    case "PODCAST_PLAY_COMPLETE":
      return "completions";
    case "PODCAST_LIKE":
      return "likes";
    case "PODCAST_SHARE":
      return "shares";
    case "PODCAST_BOOKMARK":
      return "bookmarks";
    case "PODCAST_PAYWALL_VIEW":
      return "paywallViews";
    case "PODCAST_PURCHASE":
      return "unlocks";
    default:
      return null;
  }
}

function mapEventTypeToMetricField(eventType: string): string | null {
  switch (eventType) {
    case "PRODUCT_IMPRESSION":
      return "impressions";
    case "PRODUCT_VIEW":
    case "PRODUCT_DETAIL_OPEN":
      return "views";
    case "PRODUCT_CARD_CLICK":
      return "cardClicks";
    case "PRODUCT_LIKE":
      return "likes";
    case "PRODUCT_WISHLIST_ADD":
      return "wishlistAdds";
    case "PRODUCT_COMMENT_CREATE":
    case "PRODUCT_COMMENT_REPLY":
      return "comments";
    case "PRODUCT_SHARE":
      return "shares";
    case "PRODUCT_SAVE":
      return "saves";
    case "PRODUCT_ADD_TO_CART":
      return "addToCarts";
    case "CHECKOUT_STARTED":
      return "checkoutStarts";
    case "ORDER_CREATED":
      return "orders";
    case "ORDER_PAID":
      return "paidOrders";
    default:
      return null;
  }
}
