/**
 * lib/ai/mascot/voiceService.ts
 *
 * Voice & Wake-Word Processing Engine for SalesmanPro AI Mascot.
 * 
 * Features:
 * 1. Dynamic Wake-Word Recognition (e.g., "Hey Selly", "Hi Selly", "Hey Mascot", or custom name).
 * 2. 10-State Voice State Machine.
 * 3. Multilingual Support: English (en-US, en-GB, en-KE) and Kiswahili (sw-KE, sw).
 * 4. Hands-Free Multi-Turn Conversation Continuation (auto follow-up window without re-triggering wake word).
 * 5. Instant Barge-In / Interruption handling (stops mascot speech when user speaks or interrupts).
 * 6. Local processing preserving user privacy and device battery.
 */

import { MascotSettings } from "./types";

export type VoiceState =
  | "idle"
  | "listening_wake_word"
  | "wake_word_detected"
  | "capturing_speech"
  | "transcribing"
  | "understanding"
  | "executing"
  | "speaking"
  | "waiting_approval"
  | "paused"
  | "error";

export interface WakeWordMatchResult {
  matched: boolean;
  phraseMatched?: string;
  commandSnippet?: string; // If user said "Hey Selly show me orders", commandSnippet is "show me orders"
  confidence: number;
}

export interface VoiceLanguageConfig {
  code: string;
  label: string;
  speechRecognitionLang: string;
  speechSynthesisVoiceName?: string;
  wakeWordGreetings: string[];
}

export const SUPPORTED_VOICE_LANGUAGES: Record<string, VoiceLanguageConfig> = {
  "en-US": {
    code: "en-US",
    label: "English (US)",
    speechRecognitionLang: "en-US",
    wakeWordGreetings: ["hey", "hi", "hello", "okay", "ok"],
  },
  "en-KE": {
    code: "en-KE",
    label: "English (Kenya)",
    speechRecognitionLang: "en-KE",
    wakeWordGreetings: ["hey", "hi", "hello", "okay", "ok"],
  },
  "sw-KE": {
    code: "sw-KE",
    label: "Kiswahili (Kenya)",
    speechRecognitionLang: "sw-KE",
    wakeWordGreetings: ["habari", "hujambo", "mambo", "ongea", "hey", "hi", "selly"],
  },
};

export class MascotVoiceEngine {
  /**
   * Evaluates if a transcribed audio segment matches configured wake phrases.
   * Extracts any trailing command uttered immediately in the same breath.
   * e.g., "Hey Selly what are my sales today?" -> matched=true, commandSnippet="what are my sales today?"
   */
  public static evaluateWakeWord(
    transcript: string,
    settings: Pick<MascotSettings, "name" | "wakePhrases" | "language">
  ): WakeWordMatchResult {
    if (!transcript || typeof transcript !== "string") {
      return { matched: false, confidence: 0 };
    }

    const cleaned = transcript.trim().toLowerCase().replace(/[.,!?;:]/g, "");
    const mascotName = (settings.name || "Selly").trim().toLowerCase();

    // Default wake phrases if not provided
    const wakePhrases = settings.wakePhrases && settings.wakePhrases.length > 0
      ? settings.wakePhrases.map((p) => p.trim().toLowerCase())
      : [
          `hey ${mascotName}`,
          `hi ${mascotName}`,
          `okay ${mascotName}`,
          `ok ${mascotName}`,
          mascotName,
          "hey mascot",
        ];

    // Swahili greetings support if language is sw-KE
    if (settings.language === "sw-KE") {
      wakePhrases.push(`habari ${mascotName}`, `mambo ${mascotName}`, `hujambo ${mascotName}`);
    }

    for (const phrase of wakePhrases) {
      if (cleaned === phrase) {
        return { matched: true, phraseMatched: phrase, commandSnippet: "", confidence: 1.0 };
      }

      if (cleaned.startsWith(`${phrase} `)) {
        const command = cleaned.slice(phrase.length).trim();
        return { matched: true, phraseMatched: phrase, commandSnippet: command, confidence: 0.95 };
      }

      // Fuzzy / substring boundary check
      const regex = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      const match = cleaned.match(regex);
      if (match && match.index !== undefined) {
        const command = cleaned.slice(match.index + match[0].length).trim();
        return { matched: true, phraseMatched: phrase, commandSnippet: command, confidence: 0.9 };
      }
    }

    // Phonetic / Name-only fallback (if user simply says "Selly" clearly)
    const words = cleaned.split(/\s+/);
    if (words.includes(mascotName)) {
      const idx = words.indexOf(mascotName);
      const command = words.slice(idx + 1).join(" ");
      return { matched: true, phraseMatched: mascotName, commandSnippet: command, confidence: 0.85 };
    }

    return { matched: false, confidence: 0 };
  }

  /**
   * Generates clean spoken text from raw markdown or operational text.
   * Strips asterisks, backticks, brackets, and table artifacts so TTS sounds natural.
   */
  public static cleanTextForSpeech(text: string): string {
    if (!text) return "";
    return text
      .replace(/[*_#`~>\[\]\(\)]/g, "") // strip markdown
      .replace(/https?:\/\/\S+/g, "link") // replace URLs
      .replace(/KES\s*([\d,]+)/gi, "$1 shillings") // pronounce Kenyan Shillings naturally
      .replace(/USD\s*([\d,]+)/gi, "$1 dollars")
      .replace(/\n+/g, ". ")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  /**
   * Formats greeting based on time of day and selected language.
   */
  public static getContextualGreeting(name: string, language: string = "en-US"): string {
    const hour = new Date().getHours();
    const isSwahili = language.startsWith("sw");

    if (isSwahili) {
      if (hour < 12) return `Habari ya asubuhi! Naitwa ${name}, ninawezaje kukusaidia leo?`;
      if (hour < 17) return `Habari ya mchana! Naitwa ${name}, ninawezaje kukusaidia leo?`;
      return `Habari ya jioni! Naitwa ${name}, ninawezaje kukusaidia leo?`;
    }

    if (hour < 12) return `Good morning! I'm ${name}. How can I assist your business today?`;
    if (hour < 17) return `Good afternoon! I'm ${name}. What can I do for you?`;
    return `Good evening! I'm ${name}. What can I help you with?`;
  }
}

