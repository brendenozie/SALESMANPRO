import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/live/token/route.ts
 *
 * Secure Ephemeral Token Minting Endpoint for Gemini 3.8 Live Streaming.
 * Allows authenticated frontend clients (Merchant Dashboard, Mascot, Mobile App)
 * to open real-time bidirectional WebSocket voice sessions without exposing the backend API key.
 */

import { NextRequest, NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { geminiLiveService } from "@/lib/ai/live/geminiLiveService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);

    const rawBody = await req.json().catch(() => ({}));
    const parsedBody = payloadSchema.safeParse(rawBody);
    if (!parsedBody.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsedBody.data as any;
    const voiceName = body.voiceName || "Puck";

    const tokenData = await geminiLiveService.createEphemeralToken({
      companyId: auth.companyId,
      userId: auth.userId,
      role: auth.role,
      voiceName,
    });

    return NextResponse.json({
      success: true,
      token: tokenData.token,
      expiresAt: tokenData.expiresAt,
      model: tokenData.model,
      websocketUrl: tokenData.websocketUrl,
      companyId: tokenData.companyId,
    });
  } catch (err: any) {
    const status = err.statusCode || 500;
    return NextResponse.json(
      {
        success: false,
        error: "Failed to generate live session token",
      },
      { status }
    );
  }
}

