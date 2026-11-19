/**
 * app/api/social/advisor/route.ts
 *
 * AI Marketing Advisor interactive queries. Synthesizes real store products,
 * publication history, and performance to deliver data-backed advice.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { marketingAdvisor } from "@/lib/social/marketingAdvisor";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = payloadSchema.safeParse(rawBody);
    if (!parsedBody.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsedBody.data as any;

    const advice = await marketingAdvisor.getAdvice({
      companyId: auth.companyId,
      question: body.question,
    });

    return NextResponse.json({
      success: true,
      advice,
    });
  } catch (error: any) {
    console.error("[POST /api/social/advisor] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to query AI Marketing Advisor" },
      { status: error.statusCode || 500 }
    );
  }
}
