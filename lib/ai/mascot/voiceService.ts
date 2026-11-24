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
    settings: Pick<MascotSettings, "name" | "wakePhrases" | "language"> & {
      wakeWordSensitivity?: number;
    }
  ): WakeWordMatchResult {
    if (!transcript || typeof transcript !== "string") {
      return { matched: false, confidence: 0 };
    }

    const sensitivity = Math.min(1.0, Math.max(0.1, settings.wakeWordSensitivity ?? 0.6));
    // Lower sensitivity requires higher confidence (e.g. 0.25 strict -> 0.91; 0.6 balanced -> 0.79; 0.9 high -> 0.69)
    const minConfidence = Number((1.0 - sensitivity * 0.35).toFixed(2));

    const cleaned = transcript.trim().toLowerCase().replace(/[.,!?;:]/g, "");
    const mascotName = (settings.name || "Selly").trim().toLowerCase();

    // Phonetic aliases map for speech-to-text engines that mishear names (e.g., Chrome acoustic models transcribing "Selly" as "Sally", "Shelly", "Selling", "Silly")
    const PHONETIC_MAP: Record<string, string[]> = {
      selly: [
        "sally",
        "sellie",
        "selli",
        "celly",
        "celli",
        "solly",
        "seley",
        "shelly",
        "sheli",
        "sali",
        "celi",
        "selling",
        "silly",
      ],
    };
    // Only expand phonetic aliases when sensitivity >= 0.45 to keep false activations low in strict mode
    const phoneticAliases = sensitivity >= 0.45 ? (PHONETIC_MAP[mascotName] || []) : [];

    // Default wake phrases if not provided
    const baseWakePhrases = settings.wakePhrases && settings.wakePhrases.length > 0
      ? settings.wakePhrases.map((p) => p.trim().toLowerCase())
      : [
        `hey ${mascotName}`,
        `hi ${mascotName}`,
        `hello ${mascotName}`,
        `okay ${mascotName}`,
        `ok ${mascotName}`,
        `hay ${mascotName}`,
        `he ${mascotName}`,
        "hey mascot",
      ];
    // Always ensure core greeting variants are included even if custom wakePhrases array is short
    for (const prefix of ["hey", "hi", "hello", "okay", "ok", "hay"]) {
      const candidate = `${prefix} ${mascotName}`;
      if (!baseWakePhrases.includes(candidate)) {
        baseWakePhrases.push(candidate);
      }
    }

    // Automatically expand base wake phrases with phonetic variants
    const wakePhrasesSet = new Set<string>(baseWakePhrases);
    if (phoneticAliases.length > 0) {
      for (const phrase of baseWakePhrases) {
        if (phrase.includes(mascotName)) {
          for (const alias of phoneticAliases) {
            wakePhrasesSet.add(phrase.replace(new RegExp(`\\b${mascotName}\\b`, "g"), alias));
          }
        }
      }
      if (sensitivity >= 0.55) {
        for (const alias of phoneticAliases) {
          wakePhrasesSet.add(alias);
        }
      }
    }
    const wakePhrases = Array.from(wakePhrasesSet);

    // Swahili greetings support if language is sw-KE
    if (settings.language === "sw-KE") {
      wakePhrases.push(`habari ${mascotName}`, `mambo ${mascotName}`, `hujambo ${mascotName}`);
      for (const alias of phoneticAliases) {
        wakePhrases.push(`habari ${alias}`, `mambo ${alias}`, `hujambo ${alias}`);
      }
    }

    for (const phrase of wakePhrases) {
      // Single-word bare name phrases (e.g., "selly" / "sally") are lower confidence than two-word "hey selly"
      const isSingleWord = !phrase.includes(" ");
      const baseConf = isSingleWord ? 0.85 : 1.0;

      if (cleaned === phrase) {
        if (baseConf >= minConfidence) {
          return { matched: true, phraseMatched: phrase, commandSnippet: "", confidence: baseConf };
        }
      }

      if (cleaned.startsWith(`${phrase} `)) {
        const conf = isSingleWord ? 0.84 : 0.96;
        if (conf >= minConfidence) {
          const command = cleaned.slice(phrase.length).trim();
          return { matched: true, phraseMatched: phrase, commandSnippet: command, confidence: conf };
        }
      }

      // Fuzzy / substring boundary check
      const regex = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      const match = cleaned.match(regex);
      if (match && match.index !== undefined) {
        const conf = isSingleWord ? 0.8 : 0.92;
        if (conf >= minConfidence) {
          const command = cleaned.slice(match.index + match[0].length).trim();
          return { matched: true, phraseMatched: phrase, commandSnippet: command, confidence: conf };
        }
      }
    }

    // Phonetic / Name-only fallback (only allowed at moderate-to-high sensitivity >= 0.55)
    if (sensitivity >= 0.55) {
      const words = cleaned.split(/\s+/);
      const targetNames = [mascotName, ...phoneticAliases];
      for (const name of targetNames) {
        if (words.includes(name)) {
          const conf = name === mascotName ? 0.85 : 0.8;
          if (conf >= minConfidence) {
            const idx = words.indexOf(name);
            const command = words.slice(idx + 1).join(" ");
            return {
              matched: true,
              phraseMatched: name,
              commandSnippet: command,
              confidence: conf,
            };
          }
        }
      }
    }

    return { matched: false, confidence: 0 };
  }

  /**
   * Generates clean spoken text from raw markdown or operational text.
   * Strips code blocks, raw 24-hex ObjectIDs, markdown artifacts, and URLs,
   * and expands Kenyan currencies & business abbreviations for natural prosody.
   */
  public static cleanTextForSpeech(text: string): string {
    if (!text) return "";
    return text
      .replace(/```[\s\S]*?```/g, "") // remove fenced code blocks / JSON
      .replace(/^\|?[\s:-]+\|[\s|:-]*$/gm, "") // strip markdown table divider rows
      .replace(/\|/g, ", ") // replace table pipes with natural pause
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1") // [label](url) -> label
      .replace(/https?:\/\/\S+/g, "") // strip bare URLs cleanly
      .replace(/#?[0-9a-f]{24}\b/gi, "") // strip raw 24-char MongoDB ObjectIDs
      .replace(/\/admin\/[a-z0-9\-_/]+/gi, "") // strip raw internal route paths
      .replace(/\/site\/[a-z0-9\-_/]+/gi, "")
      .replace(/\bSKU\s*[:#]?\s*[A-Z0-9\-_]+/gi, "")
      .replace(/[*_#`~>\[\]]/g, "") // strip markdown formatting
      .replace(/[()]/g, " ")
      .replace(/\bKES\.?\s*([\d,]+(?:\.\d+)?)/gi, "$1 shillings")
      .replace(/\bKshs?\.?\s*([\d,]+(?:\.\d+)?)/gi, "$1 shillings")
      .replace(/\bUSD\.?\s*([\d,]+(?:\.\d+)?)/gi, "$1 dollars")
      .replace(/\bPOS\b/g, "point of sale")
      .replace(/\bAOV\b/g, "average order value")
      .replace(/\bROI\b/g, "return on investment")
      .replace(/\bYoY\b/g, "year over year")
      .replace(/\bMoM\b/g, "month over month")
      .replace(/\beTIMS\b/gi, "e-Tims")
      .replace(/\bKRA\b/g, "K R A")
      .replace(/\bVAT\b/g, "V A T")
      .replace(/\bM-?Pesa\b/gi, "M-Pesa")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "") // strip emojis so TTS never reads emoji names
      .replace(/\n+/g, ". ")
      .replace(/,\s*,+/g, ", ")
      .replace(/\.\s*\./g, ".")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  /**
   * Incrementally extracts completed sentence/phrase segments from a streaming
   * text buffer without breaking numbers (e.g. 42,500.00) or abbreviations (Mr., Dr., KES.).
   * Used by the streaming TTS pipeline so audio starts on the first completed sentence.
   */
  public static extractSpeakableSegments(
    buffer: string,
    minChars = 24,
  ): { ready: string[]; remainder: string } {
    if (!buffer || buffer.length < minChars) {
      return { ready: [], remainder: buffer || "" };
    }

    const ready: string[] = [];
    let working = buffer;
    // Match sentence endings followed by whitespace or newline, avoiding decimal numbers & short abbreviations
    const boundaryRegex = /([.!?])(?:\s+|\n+)/g;

    let lastCut = 0;
    let match: RegExpExecArray | null;
    while ((match = boundaryRegex.exec(working)) !== null) {
      const endIdx = match.index + 1;
      const candidate = working.slice(lastCut, endIdx).trim();
      const prevToken = candidate.split(/\s+/).pop() || "";

      // Do not split after common abbreviations or single-letter initials
      const isAbbrev = /^(mr|mrs|ms|dr|prof|st|vs|etc|e\.g|i\.e|kes|ksh|no|fig)\.$/i.test(prevToken);
      const isDecimal = /\d\.$/.test(prevToken) && /^\d/.test(working.slice(endIdx).trim());

      if (!isAbbrev && !isDecimal && candidate.length >= minChars) {
        const cleaned = this.cleanTextForSpeech(candidate);
        if (cleaned.length >= 6) {
          ready.push(cleaned);
        }
        lastCut = match.index + match[0].length;
      }
    }

    return {
      ready,
      remainder: working.slice(lastCut),
    };
  }

  /**
   * Segments cleaned spoken text into natural sentence-boundary chunks
   * so both streaming TTS and browser SpeechSynthesis maintain natural cadence
   * and never hit Chrome's 15-second utterance cutoff bug.
   */
  public static splitIntoSpeechChunks(text: string, maxChars = 220): string[] {
    const cleaned = this.cleanTextForSpeech(text);
    if (!cleaned) return [];
    if (cleaned.length <= maxChars) return [cleaned];

    const sentences = cleaned.match(/[^.!?]+[.!?]*/g) || [cleaned];
    const chunks: string[] = [];
    let current = "";

    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (!sentence) continue;
      if ((current + " " + sentence).trim().length <= maxChars) {
        current = (current ? `${current} ` : "") + sentence;
      } else {
        if (current) chunks.push(current);
        current = sentence;
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  /**
   * Ranks available browser SpeechSynthesis voices to prefer modern natural/neural
   * voices over legacy robotic OS SAPI5 voices (Microsoft David/Zira).
   */
  public static selectBestBrowserVoice(
    voices: SpeechSynthesisVoice[],
    language = "en-US",
    voiceType = "friendly",
  ): SpeechSynthesisVoice | null {
    if (!voices || voices.length === 0) return null;
    const langPrefix = language.toLowerCase().split("-")[0];

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      let score = 0;
      const name = v.name.toLowerCase();
      const vLang = v.lang.toLowerCase();

      if (vLang === language.toLowerCase()) score += 40;
      else if (vLang.startsWith(langPrefix)) score += 25;

      // Strongly prefer modern neural/online voices
      if (name.includes("natural") || name.includes("online")) score += 50;
      if (name.includes("google")) score += 35;
      if (name.includes("aria") || name.includes("jenny") || name.includes("samantha") || name.includes("serena")) {
        score += 30;
      }
      if (voiceType === "executive" && (name.includes("guy") || name.includes("daniel") || name.includes("ryan"))) {
        score += 20;
      }
      // Penalize legacy robotic SAPI5 voices
      if (name.includes("david") || name.includes("zira") || name.includes("mark")) {
        score -= 35;
      }
      return score;
    };

    return [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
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

  /**
   * Plays an activation chime using the Web Audio API without needing external audio files.
   * Gives instant audible feedback upon wake-word detection ("Hey Selly") without blocking speech recognition.
   */
  public static playWakeChime(): void {
    if (typeof window === "undefined") return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        ctx.resume();
      }
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = "sine";
      osc2.type = "sine";

      osc1.frequency.setValueAtTime(587.33, now); // D5
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.1); // A5

      osc2.frequency.setValueAtTime(880, now + 0.1);
      osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.22); // D6

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc1.stop(now + 0.12);
      osc2.start(now + 0.1);
      osc2.stop(now + 0.35);

      setTimeout(() => {
        try {
          ctx.close();
        } catch {
          // ignore
        }
      }, 500);
    } catch {
      // AudioContext unavailable or restricted
    }
  }
}

