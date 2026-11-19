import { NextRequest, NextResponse } from "next/server";
import { generateAiSupportResponse } from "@/lib/support/supportService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

// In-memory sliding window rate limiter: max 8 requests per 60 seconds per IP
interface RateLimitBucket {
  timestamps: number[];
}

const rateLimitMap = new Map<string, RateLimitBucket>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 60 seconds
const MAX_REQUESTS_PER_WINDOW = 8; // 8 queries per minute

function checkRateLimit(ip: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  const bucket = rateLimitMap.get(ip) || { timestamps: [] };

  // Remove timestamps outside the sliding window
  bucket.timestamps = bucket.timestamps.filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );

  if (bucket.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldestTimestamp = bucket.timestamps[0];
    const retryAfter = Math.max(
      1,
      Math.ceil((oldestTimestamp + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    return { allowed: false, retryAfter };
  }

  bucket.timestamps.push(now);
  rateLimitMap.set(ip, bucket);

  // Periodic garbage collection for idle IPs
  if (rateLimitMap.size > 2000) {
    for (const [key, b] of rateLimitMap.entries()) {
      if (b.timestamps.length === 0 || now - b.timestamps[b.timestamps.length - 1] > RATE_LIMIT_WINDOW_MS * 2) {
        rateLimitMap.delete(key);
      }
    }
  }

  return { allowed: true };
}

function sanitizeInput(text: string, maxLen = 500): string {
  if (!text) return "";
  // Strip control characters & clamp length
  return text
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, "")
    .trim()
    .slice(0, maxLen);
}

export async function POST(req: NextRequest) {
  try {
    // 1. IP Resolution for rate-limiting
    const forwardedFor = req.headers.get("x-forwarded-for");
    const realIp = req.headers.get("x-real-ip");
    const clientIp = forwardedFor
      ? forwardedFor.split(",")[0].trim()
      : realIp || "127.0.0.1";

    const { allowed, retryAfter } = checkRateLimit(clientIp);
    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Rate limit reached. Please wait ${retryAfter}s before asking another question, or open a support ticket.`,
          retryAfter,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfter),
          },
        }
      );
    }

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const rawQuery = body.query || body.message;

    if (!rawQuery || typeof rawQuery !== "string" || !rawQuery.trim()) {
      return NextResponse.json(
        { success: false, error: "Query or message string is required" },
        { status: 400 }
      );
    }

    // 2. Input Sanitization & Clamping (Prompt Injection Defense)
    const sanitizedQuery = sanitizeInput(rawQuery, 500);

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const sanitizedHistory = rawHistory.slice(-6).map((h: any) => ({
      role: h.role === "assistant" || h.role === "bot" ? "bot" : "user",
      content: sanitizeInput(String(h.content || ""), 500),
    }));

    // 3. Delegate to Unified Support AI Service
    const response = await generateAiSupportResponse(
      sanitizedQuery,
      sanitizedHistory
    );

    return NextResponse.json({
      success: true,
      ...response,
    });
  } catch (err: any) {
    console.error("POST /api/support/ai-chat error:", err);
    return NextResponse.json(
      { success: false, error: "AI Support error" },
      { status: 500 }
    );
  }
}
