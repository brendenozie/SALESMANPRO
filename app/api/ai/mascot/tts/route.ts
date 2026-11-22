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
import { enforceApiRouteAccess } from "@/lib/route-access/enforcement";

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

const GEMINI_VOICE_MAP: Record<string, string> = {
  friendly: "Aoede",
  professional: "Kore",
  executive: "Charon",
};

function wrapPcm24kToWav(pcmData: Buffer): Buffer {
  const sampleRate = 24000;
  const channels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmData.length, 40);
  return Buffer.concat([header, pcmData]);
}

async function synthesizeWithGeminiTTS(spokenText: string, voiceType: string): Promise<Buffer | null> {
  const dbKey = await superAdminAIService.getDecryptedApiKey("GEMINI").catch(() => null);
  const apiKey = process.env.GOOGLE_GENAI_API_KEY || process.env.GEMINI_API_KEY || dbKey;
  if (!apiKey) return null;

  const voiceName = GEMINI_VOICE_MAP[voiceType] || "Aoede";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: spokenText }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const inlineAudio = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inlineAudio?.data) return null;
    const rawBuf = Buffer.from(inlineAudio.data, "base64");
    const mime = String(inlineAudio.mimeType || "").toLowerCase();
    return mime.includes("wav") || mime.includes("mpeg") ? rawBuf : wrapPcm24kToWav(rawBuf);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:tts:${clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many voice requests." }, { status: 429 });
  }

  try {
    const session = (await getServerSession(authOptions as any)) as { user?: { id?: string; email?: string; role?: string; companyId?: string; isActive?: boolean; emailVerified?: boolean } } | null;
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 });
    }

    const accessDenial = await enforceApiRouteAccess(req, {
      pathname: "/api/ai/mascot/tts",
      method: "POST",
      requiredFeatureFlag: "ai.mascot",
      user: session.user as any,
      authoritativeCompanyId: session.user.companyId || null,
    });
    if (accessDenial) {
      return accessDenial;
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

    // Tier 1: OpenAI Neural TTS (gpt-4o-mini-tts -> tts-1)
    const dbKey = await superAdminAIService.getDecryptedApiKey("OPENAI").catch(() => null);
    const apiKey = dbKey || process.env.OPENAI_API_KEY;
    if (apiKey) {
      try {
        const openai = new OpenAI({ apiKey, timeout: 15_000 });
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
      } catch (openaiErr: any) {
        console.warn("[MASCOT_TTS_OPENAI_WARN]", openaiErr?.message || openaiErr);
      }
    }

    // Tier 2: Gemini Neural TTS Fallback (Aoede / Kore / Charon)
    const geminiWav = await synthesizeWithGeminiTTS(spokenText, voiceType);
    if (geminiWav) {
      return new NextResponse(new Uint8Array(geminiWav), {
        status: 200,
        headers: {
          "Content-Type": "audio/wav",
          "Cache-Control": "no-store",
          "X-Mascot-Voice-Engine": "gemini-neural-tts",
        },
      });
    }

    // Tier 3: Signal client to use upgraded sentence-chunked browser neural voice fallback
    return NextResponse.json(
      { success: false, error: "Server neural TTS unavailable.", fallbackToBrowser: true },
      { status: 503 },
    );
  } catch (err: any) {
    console.warn("[MASCOT_TTS_WARN]", err?.message || err);
    return NextResponse.json(
      { success: false, error: "Neural TTS synthesis unavailable.", fallbackToBrowser: true },
      { status: 502 },
    );
  }
}
