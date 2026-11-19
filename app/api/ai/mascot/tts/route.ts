/**
 * app/api/ai/mascot/tts/route.ts
 *
 * Neural Text-to-Speech (TTS) Streaming Endpoint for SalesmanPro AI Mascot.
 * Replaces robotic browser SAPI5 speech synthesis with natural, warm, conversational
 * neural speech powered by OpenAI `gpt-4o-mini-tts` (with `tts-1` automatic fallback).
 *
 * Security & Controls:
 * - Authenticated session required (NextAuth)
 * - Rate-limited per client IP
 * - Spoken-text normalization (strips markdown, raw IDs, JSON, URLs; expands KES/abbreviations)
 * - Input length bounded to 900 chars for low-latency streaming playback
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import OpenAI from "openai";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { MascotVoiceEngine } from "@/lib/ai/mascot/voiceService";

export const dynamic = "force-dynamic";

const VOICE_PROFILE_MAP: Record<string, { voice: string; instructions: string }> = {
  friendly: {
    voice: "coral",
    instructions:
      "Speak in a warm, natural, calm, and helpful conversational tone like a knowledgeable East African business colleague. Avoid sounding robotic or overly excited. Use natural pauses between sentences.",
  },
  professional: {
    voice: "sage",
    instructions:
      "Speak clearly, calmly, and professionally like a sharp executive business assistant. Maintain steady conversational pacing with natural phrasing.",
  },
  executive: {
    voice: "onyx",
    instructions:
      "Speak with confident, concise, composed executive clarity. Natural cadence, no robotic monotone.",
  },
};

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:tts:${clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many voice requests." }, { status: 429 });
  }

  try {
    const session = (await getServerSession(authOptions as any)) as { user?: { id?: string } } | null;
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const rawText = String(body.text || "").trim();
    if (!rawText) {
      return NextResponse.json({ success: false, error: "Text is required." }, { status: 400 });
    }

    const voiceType = String(body.voiceType || "friendly").toLowerCase();
    const speed = Math.min(1.5, Math.max(0.75, Number(body.speed) || 1.0));
    const language = String(body.language || "en-KE");

    // Optimize text specifically for spoken output (concise, no IDs/markdown/URLs)
    const spokenText = MascotVoiceEngine.cleanTextForSpeech(rawText).slice(0, 900);
    if (!spokenText) {
      return NextResponse.json({ success: false, error: "No speakable text." }, { status: 400 });
    }

    const dbKey = await superAdminAIService.getDecryptedApiKey("OPENAI").catch(() => null);
    const apiKey = dbKey || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "Neural TTS provider not configured.", fallbackToBrowser: true },
        { status: 503 },
      );
    }

    const openai = new OpenAI({ apiKey, timeout: 20_000 });
    const profile = VOICE_PROFILE_MAP[voiceType] || VOICE_PROFILE_MAP.friendly;
    const langHint = language.startsWith("sw")
      ? " Pronounce Kiswahili words and Kenyan names naturally."
      : " Pronounce Kenyan place names (Nairobi, Mombasa, Kisumu, Eldoret) and 'shillings' naturally.";

    let audioResponse: Response;
    try {
      audioResponse = await (openai.audio.speech.create as any)({
        model: "gpt-4o-mini-tts",
        voice: profile.voice,
        input: spokenText,
        instructions: `${profile.instructions}${langHint}`,
        response_format: "mp3",
        speed,
      });
    } catch {
      // Automatic fallback to standard OpenAI tts-1 if gpt-4o-mini-tts is unavailable on account
      const fallbackVoice = profile.voice === "coral" ? "nova" : profile.voice === "sage" ? "alloy" : "onyx";
      audioResponse = await openai.audio.speech.create({
        model: "tts-1",
        voice: fallbackVoice as any,
        input: spokenText,
        response_format: "mp3",
        speed,
      });
    }

    const arrayBuffer = await audioResponse.arrayBuffer();
    return new NextResponse(Buffer.from(arrayBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "X-Mascot-Voice-Engine": "openai-neural-tts",
      },
    });
  } catch (err: any) {
    console.warn("[MASCOT_TTS_WARN]", err?.message || err);
    return NextResponse.json(
      { success: false, error: "Neural TTS synthesis unavailable.", fallbackToBrowser: true },
      { status: 502 },
    );
  }
}
