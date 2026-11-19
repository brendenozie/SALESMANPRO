import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ghuba/feed/analytics/route.ts
 *
 * POST /api/ghuba/feed/analytics
 * Batched, high-performance asynchronous ingestion for feed impressions,
 * user interactions, and continuous Quality of Experience (QoE) video telemetry.
 * Tracks rebuffering rates across Kenyan mobile telcos (Safaricom, Airtel, Telkom).
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { resolveKenyaTelco } from "@/lib/analytics/kenya-telco";
import { getRedisClient, isRedisAvailable } from "@/lib/redis";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
interface FeedEvent {
  type:
    | "FEED_IMPRESSION"
    | "QOE_TELEMETRY"
    | "MEDIA_PLAY"
    | "MEDIA_25"
    | "MEDIA_50"
    | "MEDIA_75"
    | "MEDIA_COMPLETE"
    | "MEDIA_ERROR"
    | "MEDIA_STARTUP_LATENCY"
    | "IMAGE_LOAD_LATENCY"
    | "LISTING_OPEN"
    | "LIKE"
    | "COMMENT"
    | "SHARE"
    | "SAVE"
    | "ADD_TO_CART"
    | "BUY_NOW"
    | "BOOK"
    | "CONTACT";
  listingId: string;
  durationMs?: number;
  timestamp?: number;
  metadata?: Record<string, any>;
}

export async function POST(request: NextRequest) {
  const _clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions).catch(() => null);
    const userId = (session?.user as any)?.id || null;

    // Resolve client IP for carrier analysis in Kenya
    const forwardedFor = request.headers.get("x-forwarded-for");
    const realIp = request.headers.get("x-real-ip");
    const clientIp = forwardedFor ? forwardedFor.split(",")[0].trim() : realIp || null;

    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const rawEvents: FeedEvent[] = Array.isArray(body?.events)
      ? body.events
      : body?.type && body?.listingId
      ? [body]
      : [];

    if (rawEvents.length === 0) {
      return NextResponse.json({ success: true, processed: 0 });
    }

    // Sanitize events
    const validEvents = rawEvents
      .filter((e) => e && typeof e.listingId === "string" && typeof e.type === "string")
      .slice(0, 50); // Cap batch at 50

    // Process QoE Telemetry & Kenyan Telco Metrics in background
    const qoeEvents = validEvents.filter((e) => e.type === "QOE_TELEMETRY");
    if (qoeEvents.length > 0 && isRedisAvailable()) {
      try {
        const redis = getRedisClient();
        const dateKey = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

        for (const qe of qoeEvents) {
          const clientCarrierHint = qe.metadata?.network?.carrierHint;
          const carrier = resolveKenyaTelco(clientCarrierHint, clientIp);
          const playSec = Number(qe.metadata?.totalPlayDurationSec || 0);
          const bufSec = Number(qe.metadata?.totalBufferingDurationSec || 0);
          const ttff = Number(qe.metadata?.timeToFirstFrameMs || 0);

          const redisKey = `reels:qoe:${dateKey}:${carrier.toLowerCase()}`;
          const pipeline = redis.pipeline();

          if (playSec > 0) pipeline.hincrbyfloat(redisKey, "total_play_sec", playSec);
          if (bufSec > 0) {
            pipeline.hincrbyfloat(redisKey, "total_buf_sec", bufSec);
            pipeline.hincrby(redisKey, "rebuffer_events", 1);
          }
          if (ttff > 0) {
            pipeline.hincrby(redisKey, "ttff_sum_ms", ttff);
            pipeline.hincrby(redisKey, "ttff_count", 1);
          }
          pipeline.hincrby(redisKey, "total_sessions", 1);
          pipeline.expire(redisKey, 86400 * 14); // 14-day retention

          pipeline.exec().catch(() => {});
        }
      } catch (redisErr) {
        // Telemetry must never crash the request
      }
    }

    // Record UserActivity asynchronously if user is signed in
    if (userId && validEvents.length > 0) {
      const activities = validEvents.map((event) => ({
        userId,
        marketplaceListingId: /^[0-9a-fA-F]{24}$/.test(event.listingId)
          ? event.listingId
          : undefined,
        activityType: `FEED_${event.type}`,
        details: {
          durationMs: event.durationMs || 0,
          metadata: {
            ...(event.metadata || {}),
            carrier: resolveKenyaTelco(event.metadata?.network?.carrierHint, clientIp),
          },
          clientTimestamp: event.timestamp || Date.now(),
        },
      }));

      // Fire-and-forget database writes without blocking
      prisma.userActivity.createMany({ data: activities }).catch((err) => {
        console.warn("[ANALYTICS_USER_ACTIVITY_WARN]", err.message);
      });
    }

    return NextResponse.json({ success: true, processed: validEvents.length });
  } catch (error: any) {
    console.warn("[ANALYTICS_INGEST_WARN]", error?.message);
    return NextResponse.json({ success: false, error: error?.message }, { status: 200 });
  }
}
