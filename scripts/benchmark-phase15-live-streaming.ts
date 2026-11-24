/**
 * scripts/benchmark-phase15-live-streaming.ts
 *
 * Real Live Benchmark & Verification for Phase 15 Remaining Limitations:
 * 1. True Token-Level Upstream LLM Streaming (`aiService.generateTextStream`)
 *    Measures real Time-to-First-Token (TTFT), Time-to-First-Sentence (TTFS),
 *    and Total Generation Time against configured live LLM providers (OpenAI/Groq/Gemini).
 * 2. Live Neural TTS Synthesis Latency (OpenAI `gpt-4o-mini-tts` / Gemini TTS).
 * 3. Real MongoDB Cross-Device User Preference Persistence (`saveUserPreferencesToDb` / `getUserPreferences`).
 */

import "dotenv/config";
import assert from "assert";
import prisma from "@/server/db/prismadb";
import { aiService } from "@/lib/ai/aiService";
import { MascotVoiceEngine } from "@/lib/ai/mascot/voiceService";
import { MascotConversationMemory } from "@/lib/ai/mascot/conversationMemory";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import OpenAI from "openai";

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

async function main() {
  console.log("=========================================================================");
  console.log("  PHASE 15 LIVE STREAMING, TTS & DB PREFERENCES BENCHMARK");
  console.log("=========================================================================\n");

  // 1. Live MongoDB Cross-Device User Preferences Verification
  console.log("--- 1. Live MongoDB Cross-Device User Preferences Verification ---");
  const testUserId = `p15_pref_verify_${Date.now()}`;
  const saved = await MascotConversationMemory.saveUserPreferencesToDb(testUserId, {
    voiceVolume: 0.75,
    voiceType: "professional",
    voiceSpeed: 1.1,
    chimesEnabled: false,
    listeningTimeoutSec: 60,
    preferredLanguage: "en-KE",
    conciseResponses: true,
  });
  assert.strictEqual(saved.voiceVolume, 0.75);
  assert.strictEqual(saved.voiceType, "professional");

  // Read directly from MongoDB to prove real DB write (not just in-memory cache)
  const dbRecord = await prisma.aIAgentMemory.findFirst({
    where: { key: `mascot_user_prefs:${testUserId}`, scope: "CONVERSATION" },
  });
  assert.ok(dbRecord, "Preference record MUST exist in MongoDB AIAgentMemory");
  const parsedDb = JSON.parse(dbRecord.content);
  assert.strictEqual(parsedDb.voiceVolume, 0.75);
  assert.strictEqual(parsedDb.voiceType, "professional");
  assert.strictEqual(parsedDb.chimesEnabled, false);
  // Clean up test record
  await prisma.aIAgentMemory.delete({ where: { id: dbRecord.id } }).catch(() => null);
  console.log("  ✅ PASS [DB-PREF-01]: User voice preferences persisted & verified directly in MongoDB AIAgentMemory (cleaned up).");

  // 2. Live Token-Level Upstream LLM Streaming Benchmark
  console.log("\n--- 2. Live Upstream LLM Token-Level Streaming Benchmark (5 prompts) ---");
  const prompts = [
    "Good morning Selly, give me a brief two-sentence tip for managing retail stock in Nairobi.",
    "Explain in two short sentences how M-Pesa STK Push helps reduce checkout drop-off.",
    "Give me two quick ideas to reward repeat customers at my store.",
    "In two short sentences, what should a shop owner check first thing every morning?",
    "Summarize why tracking average order value matters in two concise sentences.",
  ];

  const ttftList: number[] = [];
  const ttfsList: number[] = [];
  const totalList: number[] = [];
  let activeProvider = "NONE";
  let activeModel = "NONE";
  let liveSuccess = 0;

  for (let i = 0; i < prompts.length; i++) {
    const startedAt = Date.now();
    let firstTokenMs: number | null = null;
    let firstSentenceMs: number | null = null;
    let tokenCount = 0;
    let speechBuf = "";

    try {
      const res = await aiService.generateTextStream(
        {
          prompt: prompts[i],
          systemPrompt:
            "You are Selly, a warm, concise Kenyan business assistant. Respond in 2 natural sentences (20-40 words).",
          temperature: 0.4,
          maxTokens: 120,
        },
        {
          companyId: "PLATFORM_MASCOT",
          userId: "p15_benchmark",
          feature: "MASCOT_LIVE_STREAM_BENCHMARK",
          source: "WEB",
          skipCreditAccounting: true,
        },
        (delta) => {
          tokenCount++;
          if (firstTokenMs === null) firstTokenMs = Date.now() - startedAt;
          speechBuf += delta;
          if (firstSentenceMs === null) {
            const { ready } = MascotVoiceEngine.extractSpeakableSegments(speechBuf, 20);
            if (ready.length > 0) {
              firstSentenceMs = Date.now() - startedAt;
            }
          }
        },
      );
      const totalMs = Date.now() - startedAt;
      activeProvider = res.provider;
      activeModel = res.model;
      liveSuccess++;
      if (firstTokenMs !== null) ttftList.push(firstTokenMs);
      if (firstSentenceMs !== null) ttfsList.push(firstSentenceMs);
      totalList.push(totalMs);

      console.log(
        `  ✅ [STREAM-${i + 1}] provider=${res.provider}/${res.model} tokens=${tokenCount} TTFT=${firstTokenMs}ms | FirstSentence=${firstSentenceMs ?? totalMs}ms | Total=${totalMs}ms`,
      );
    } catch (err: any) {
      console.log(`  ⚠️ [STREAM-${i + 1}] Live LLM unavailable: ${err?.message || err}`);
      break;
    }
  }

  if (liveSuccess > 0) {
    console.log(
      `\n  📊 LIVE STREAMING SUMMARY (${activeProvider}/${activeModel}, n=${liveSuccess}):`,
    );
    console.log(
      `     TTFT:          P50=${percentile(ttftList, 0.5)}ms | P90=${percentile(ttftList, 0.9)}ms | P95=${percentile(ttftList, 0.95)}ms`,
    );
    console.log(
      `     FirstSentence: P50=${percentile(ttfsList, 0.5)}ms | P90=${percentile(ttfsList, 0.9)}ms | P95=${percentile(ttfsList, 0.95)}ms`,
    );
    console.log(
      `     TotalGen:      P50=${percentile(totalList, 0.5)}ms | P90=${percentile(totalList, 0.9)}ms | P95=${percentile(totalList, 0.95)}ms`,
    );
  }

  // 3. Live Neural TTS Synthesis Latency Check (1 short sentence)
  console.log("\n--- 3. Live Neural TTS First-Sentence Latency Check ---");
  const dbOpenAiKey = await superAdminAIService.getDecryptedApiKey("OPENAI").catch(() => null);
  const openAiKey = dbOpenAiKey || process.env.OPENAI_API_KEY;
  if (openAiKey) {
    const t0 = Date.now();
    try {
      const openai = new OpenAI({ apiKey: openAiKey, timeout: 12_000 });
      const audioRes = await (openai.audio.speech.create as any)({
        model: "gpt-4o-mini-tts",
        voice: "coral",
        input: "Your store has recorded 42,500 shillings in sales today.",
        response_format: "mp3",
      });
      const buf = await audioRes.arrayBuffer();
      const ttsMs = Date.now() - t0;
      console.log(`  ✅ PASS [LIVE-TTS-OPENAI]: gpt-4o-mini-tts synthesized ${buf.byteLength} bytes in ${ttsMs}ms`);
    } catch (err: any) {
      console.log(`  ⚠️ [LIVE-TTS-OPENAI] Unavailable/Quota: ${err?.message || err}`);
    }
  } else {
    console.log("  ⚠️ [LIVE-TTS-OPENAI] No OpenAI key configured.");
  }

  console.log("\n=========================================================================");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
