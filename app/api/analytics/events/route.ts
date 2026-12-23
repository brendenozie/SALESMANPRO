/**
 * app/api/analytics/events/route.ts
 *
 * Lightweight, high-throughput ingestion endpoint for product interaction telemetry.
 * POST /api/analytics/events
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { enqueueTelemetryBatch } from "@/lib/analytics/queue/analyticsQueue";
import { TelemetryBatchRequest, TelemetryEventPayload } from "@/lib/analytics/types";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
// Maximum allowable batch payload size (64KB)
const MAX_PAYLOAD_BYTES = 64 * 1024;
const MAX_EVENTS_PER_BATCH = 50;

// Events that can only be emitted by authoritative server-side hooks, not raw client endpoints
// Content sales are counted from confirmed ContentAccess records, so a browser cannot report one.
const PROTECTED_SERVER_EVENTS = new Set(["ORDER_PAID", "BLOG_PURCHASE", "PODCAST_PURCHASE"]);

// Rate limiting: max 150 events per minute per IP / visitor
const clientRateLimitMap = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(clientKey: string, batchSize: number): boolean {
  const now = Date.now();
  const entry = clientRateLimitMap.get(clientKey);
  if (!entry || now > entry.resetAt) {
    clientRateLimitMap.set(clientKey, { count: batchSize, resetAt: now + 60000 });
    return true;
  }
  if (entry.count + batchSize > 150) {
    return false;
  }
  entry.count += batchSize;
  return true;
}

export async function POST(request: NextRequest) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const contentLength = parseInt(request.headers.get("content-length") || "0", 10);
    if (contentLength > MAX_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: "Payload exceeds size limit" },
        { status: 413 }
      );
    }

    const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown_ip";
    const parsed_body = await parseJsonBody(request, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body: TelemetryBatchRequest = parsed_body.data as any;
    if (!body || !Array.isArray(body.events) || body.events.length === 0) {
      return NextResponse.json(
        { error: "Invalid payload: 'events' array required" },
        { status: 400 }
      );
    }

    // Rate-limiting check
    if (!checkRateLimit(clientIp, body.events.length)) {
      return NextResponse.json(
        { error: "Too many analytics events. Rate limit exceeded." },
        { status: 429 }
      );
    }

    // Occasional cleanup of rate limit map
    if (clientRateLimitMap.size > 2000) {
      const now = Date.now();
      for (const [k, v] of clientRateLimitMap.entries()) {
        if (now > v.resetAt) clientRateLimitMap.delete(k);
      }
    }

    // Cap batch size to prevent abuse
    const rawEvents = body.events.slice(0, MAX_EVENTS_PER_BATCH);

    // Attempt to extract session user identity if present
    let authUserId: string | undefined;
    try {
      const session = await getServerSession(authOptions);
      if (session?.user && (session.user as any).id) {
        authUserId = (session.user as any).id;
      }
    } catch {
      // Non-fatal, proceed as anonymous/client-provided
    }

    const sanitizedEvents: TelemetryEventPayload[] = [];

    for (const ev of rawEvents) {
      if (!ev || typeof ev.eventType !== "string") continue;

      // Disallow client forgery of server-verified revenue/paid events
      if (PROTECTED_SERVER_EVENTS.has(ev.eventType)) {
        continue;
      }

      // Discard invalid IDs or oversized metadata
      const sanitizedMeta = ev.metadata && typeof ev.metadata === "object"
        ? JSON.parse(JSON.stringify(ev.metadata).slice(0, 1024))
        : undefined;

      // Resolve channel fallback accurately
      const resolvedChannel = ev.channel || (ev.sourcePage?.startsWith("/ghuba") ? "GHUBA" : "STORE");

      sanitizedEvents.push({
        eventType: ev.eventType,
        marketplaceListingId: typeof ev.marketplaceListingId === "string" ? ev.marketplaceListingId.slice(0, 36) : undefined,
        productId: typeof ev.productId === "string" ? ev.productId.slice(0, 36) : undefined,
        blogId: typeof ev.blogId === "string" ? ev.blogId.slice(0, 36) : undefined,
        podcastId: typeof ev.podcastId === "string" ? ev.podcastId.slice(0, 36) : undefined,
        companyId: typeof ev.companyId === "string" ? ev.companyId.slice(0, 36) : undefined,
        storeId: typeof ev.storeId === "string" ? ev.storeId.slice(0, 64) : undefined,
        userId: authUserId || (typeof ev.userId === "string" ? ev.userId.slice(0, 36) : undefined),
        consumerId: typeof ev.consumerId === "string" ? ev.consumerId.slice(0, 36) : undefined,
        customerId: typeof ev.customerId === "string" ? ev.customerId.slice(0, 36) : undefined,
        anonymousVisitorId: typeof ev.anonymousVisitorId === "string" ? ev.anonymousVisitorId.slice(0, 64) : undefined,
        sessionId: typeof ev.sessionId === "string" ? ev.sessionId.slice(0, 64) : undefined,
        channel: resolvedChannel as any,
        sourcePage: typeof ev.sourcePage === "string" ? ev.sourcePage.slice(0, 128) : undefined,
        sourceSection: typeof ev.sourceSection === "string" ? ev.sourceSection.slice(0, 64) : undefined,
        referrer: typeof ev.referrer === "string" ? ev.referrer.slice(0, 128) : undefined,
        deviceType: ev.deviceType || "DESKTOP",
        country: typeof ev.country === "string" ? ev.country.slice(0, 3) : undefined,
        metadata: sanitizedMeta,
        dedupeKey: typeof ev.dedupeKey === "string" ? ev.dedupeKey.slice(0, 128) : undefined,
        timestamp: typeof ev.timestamp === "number" ? ev.timestamp : Date.now(),
      });
    }

    if (sanitizedEvents.length === 0) {
      return NextResponse.json({ success: true, accepted: 0 }, { status: 202 });
    }

    // Queue for asynchronous processing
    await enqueueTelemetryBatch(sanitizedEvents);

    return NextResponse.json(
      {
        success: true,
        accepted: sanitizedEvents.length,
      },
      { status: 202 }
    );
  } catch (error: any) {
    console.warn("[ANALYTICS_INGESTION_ERROR]", error?.message);
    return NextResponse.json(
      { error: "Failed to process telemetry" },
      { status: 500 }
    );
  }
}
