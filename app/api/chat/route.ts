import { google } from '@ai-sdk/google';
import { streamText } from 'ai';
import { resolveAIAuth } from '@/lib/ai/authHelper';
import { NextResponse } from 'next/server';
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const maxDuration = 30;

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const parsedBody = await parseJsonBody(req, requestPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { messages } = parsedBody.data as any;

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: "Invalid messages payload" }, { status: 400 });
    }

    const result = await streamText({
      model: google('gemini-1.5-pro'),
      messages,
    });

    return result.toTextStreamResponse();
  } catch (error: any) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: error.statusCode || 401 }
    );
  }
}