/**
 * lib/ai/mascot/conversationIntelligence.ts
 *
 * Conversation Intelligence Layer for SalesmanPro AI Mascot.
 * Provides:
 * 1. Semantic repetition detection & anti-cliché filtering (distinguishes valid consistency from unhelpful repetition).
 * 2. Short follow-up & elliptical command resolution ("Why?", "How much?", "Continue.", "Do that.", "Show me.", "No, I meant the other store.").
 * 3. Dynamic, permission-scoped system prompt construction (injects real authorized capabilities, store vertical, live metrics, and conversation state).
 * 4. Context-aware graceful degradation when external LLM providers are temporarily unavailable (never dumps an identical static menu).
 */

import { MascotCapability, MascotContext } from "./types";
import { BusinessContextMemory } from "./conversationMemory";
import { MascotVoiceEngine } from "./voiceService";

export interface RepetitionCheckResult {
  isRepetitive: boolean;
  similarityScore: number;
  matchedPreviousIndex?: number;
  reason?: string;
}

export interface FollowUpResolution {
  isShortFollowUp: boolean;
  followUpType?:
    | "WHY"
    | "COST_OR_AMOUNT"
    | "CONTINUE"
    | "CONFIRM_ACTION"
    | "SHOW_DATA"
    | "SWITCH_TARGET"
    | "CORRECTION"
    | "GREETING"
    | "COMPARE_PERIOD"
    | "CANCEL_ACTION"
    | "TOPIC_PIVOT"
    | "REPEAT_PREVIOUS_ACTION"
    | "SHOW_MORE";
  enrichedPrompt: string;
  lastAssistantMessage?: string;
  lastUserMessage?: string;
  pivotedClause?: string;
}

const ROBOTIC_OPENERS: RegExp[] = [
  /^(certainly!|absolutely!|great question!|of course!|sure thing!|i would be delighted to assist you[^.!?]*[.!?])\s*/i,
  /^as an ai( assistant| language model)?,?\s*/i,
];

export class MascotConversationIntelligence {
  /**
   * Computes normalized token Jaccard similarity between two texts.
   */
  public static computeSimilarity(a: string, b: string): number {
    const tokenize = (s: string) =>
      new Set(
        (s || "")
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length > 2),
      );
    const setA = tokenize(a);
    const setB = tokenize(b);
    if (setA.size === 0 && setB.size === 0) return 1;
    if (setA.size === 0 || setB.size === 0) return 0;

    let intersection = 0;
    for (const token of setA) {
      if (setB.has(token)) intersection++;
    }
    return intersection / (setA.size + setB.size - intersection);
  }

  /**
   * Detects whether a candidate assistant reply is unhelpfully repetitive
   * compared to recent assistant turns, unless the user explicitly asked
   * the exact same question again or asked to repeat.
   */
  public static detectRepetition(params: {
    candidateReply: string;
    userPrompt: string;
    recentHistory: Array<{ role: "user" | "assistant"; content: string }>;
  }): RepetitionCheckResult {
    const { candidateReply, userPrompt, recentHistory } = params;
    const promptLower = (userPrompt || "").trim().toLowerCase();

    // Legitimate repetition: user explicitly asked to repeat or re-state
    if (/\b(repeat|say that again|one more time)\b/i.test(promptLower)) {
      return { isRepetitive: false, similarityScore: 0 };
    }

    const prevAssistantTurns = recentHistory
      .filter((t) => t.role === "assistant")
      .slice(-3);
    const prevUserTurns = recentHistory
      .filter((t) => t.role === "user")
      .slice(-3);

    const lastUserText = prevUserTurns[prevUserTurns.length - 1]?.content?.trim().toLowerCase() || "";
    const sameQuestionAsked =
      lastUserText.length > 0 && this.computeSimilarity(promptLower, lastUserText) > 0.9;

    let maxSim = 0;
    let matchedIdx = -1;
    for (let i = 0; i < prevAssistantTurns.length; i++) {
      const sim = this.computeSimilarity(candidateReply, prevAssistantTurns[i].content);
      if (sim > maxSim) {
        maxSim = sim;
        matchedIdx = i;
      }
    }

    // If user asked a DIFFERENT question, similarity >= 0.65 is unhelpful repetition
    const threshold = sameQuestionAsked ? 0.98 : 0.65;
    if (maxSim >= threshold) {
      return {
        isRepetitive: true,
        similarityScore: maxSim,
        matchedPreviousIndex: matchedIdx,
        reason: `Candidate reply overlaps ${(maxSim * 100).toFixed(0)}% with previous assistant turn.`,
      };
    }

    return { isRepetitive: false, similarityScore: maxSim };
  }

  /**
   * Strips robotic canned openers ("Certainly!", "As an AI assistant...")
   * so responses sound natural, concise, and business-oriented.
   */
  public static polishResponseStyle(text: string): string {
    if (!text) return "";
    let cleaned = text.trim();
    for (const pattern of ROBOTIC_OPENERS) {
      cleaned = cleaned.replace(pattern, "");
    }
    if (cleaned.length > 0) {
      cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
    return cleaned;
  }

  /**
   * Resolves short/elliptical follow-up utterances ("Why?", "How much?", "Continue.",
   * "Do that.", "Show me.", "No, I meant the other store.") against recent turns.
   */
  public static resolveShortFollowUp(params: {
    userPrompt: string;
    recentHistory: Array<{ role: "user" | "assistant"; content: string }>;
  }): FollowUpResolution {
    const raw = (params.userPrompt || "").trim();
    const lower = raw.toLowerCase().replace(/[.!?]+$/, "").trim();

    const lastAssistant = [...params.recentHistory]
      .reverse()
      .find((t) => t.role === "assistant")?.content;
    const lastUser = [...params.recentHistory]
      .reverse()
      .find((t) => t.role === "user")?.content;

    if (
      /^(?:(?:hey|hi|hello|okay|ok)\s+(?:selly|mascot)[,!\s]+)?(hi|hello|hey|habari|mambo|sasa|good morning|good afternoon|good evening)(\s+selly|\s+mascot)?$/i.test(
        lower,
      )
    ) {
      return {
        isShortFollowUp: true,
        followUpType: "GREETING",
        enrichedPrompt: raw,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    if (lower === "why" || lower === "why?" || lower === "how come") {
      return {
        isShortFollowUp: true,
        followUpType: "WHY",
        enrichedPrompt: lastAssistant
          ? `The user asks "Why?" referring to your previous reply: "${lastAssistant.slice(0, 300)}". Explain the underlying reason concisely without repeating the whole previous answer.`
          : `The user asks "Why?". Ask briefly what specific metric, issue, or decision they want explained.`,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    if (/^(how much|what price|what does it cost|what's the cost)$/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "COST_OR_AMOUNT",
        enrichedPrompt: lastAssistant
          ? `The user asks "${raw}" in follow-up to: "${lastAssistant.slice(0, 300)}". Give the exact figure or ask which specific item/service/plan they want priced.`
          : `The user asks "${raw}". Ask which product, service, order, or subscription plan they want the amount for.`,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    if (/^(continue|go on|keep going|more|tell me more|next)$/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "CONTINUE",
        enrichedPrompt: lastAssistant
          ? `The user says "${raw}". Continue seamlessly from your previous reply ("${lastAssistant.slice(0, 260)}") with the next concrete step or additional detail without repeating what you already said.`
          : `The user says "${raw}". Briefly ask what workflow or topic they would like to continue.`,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    if (/^(do that|create it|yes|yes please|go ahead|proceed|confirm)$/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "CONFIRM_ACTION",
        enrichedPrompt: lastAssistant
          ? `The user confirmed "${raw}" referring to your previous message: "${lastAssistant.slice(0, 300)}". Proceed with the concrete next step or present the exact action confirmation details.`
          : `The user said "${raw}". Ask which specific action they would like to run.`,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    if (/^(show me|let me see|open it|view it)$/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "SHOW_DATA",
        enrichedPrompt: lastAssistant
          ? `The user says "${raw}" referring to: "${lastAssistant.slice(0, 300)}". Display the concrete data or verified navigation link.`
          : `The user says "${raw}". Ask which report, page, or record they want to view.`,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    if (/\b(other store|wrong store|different store|switch store)\b/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "SWITCH_TARGET",
        enrichedPrompt: `The user is correcting store scope ("${raw}"). Acknowledge the correction concisely, state the currently active store, and explain how to switch to the other store from the store switcher or /stores without repeating previous store data.`,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    if (/\b(other one|the second one|the first one|not that one)\b/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "CORRECTION",
        enrichedPrompt: lastAssistant
          ? `The user says "${raw}" referring to an alternative item from your previous reply: "${lastAssistant.slice(0, 300)}". Address the other option directly.`
          : `The user says "${raw}". Ask briefly which specific item or option they mean.`,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    // Topic pivot: "Actually, leave that. Let's check my customers instead."
    const pivotMatch = raw.match(
      /^(?:actually|wait|never\s*mind|leave\s+that|forget\s+that|scratch\s+that|hold\s+on)[,.\s]+(?:leave\s+that[,.\s]+|forget\s+that[,.\s]+)?(.+)$/i,
    );
    if (pivotMatch && pivotMatch[1] && pivotMatch[1].trim().length >= 4) {
      const pivotedClause = pivotMatch[1].replace(/\s+instead[.!?]*$/i, "").trim();
      return {
        isShortFollowUp: true,
        followUpType: "TOPIC_PIVOT",
        pivotedClause,
        enrichedPrompt: pivotedClause,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    // Period comparison follow-up: "How does that compare with yesterday?", "What about yesterday?", "Compare with last week"
    if (
      /\b(compare\s+(?:that\s+)?with|how\s+does\s+(?:that|it|this)\s+compare|what\s+about\s+(?:yesterday|today|last\s+week|this\s+week|last\s+month|this\s+month)|vs\s+yesterday|versus\s+yesterday)\b/i.test(
        lower,
      )
    ) {
      return {
        isShortFollowUp: true,
        followUpType: "COMPARE_PERIOD",
        enrichedPrompt: lastAssistant
          ? `The user asks "${raw}" in follow-up to your previous reply: "${lastAssistant.slice(0, 300)}". Compare directly against the requested period without asking them to repeat what metric they meant.`
          : raw,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    // Cancel / abort active item: "Cancel it", "Stop it", "Leave that", "Never mind"
    if (/^(cancel it|stop it|abort it|leave that|never\s*mind|cancel that|forget it)$/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "CANCEL_ACTION",
        enrichedPrompt: lastAssistant
          ? `The user says "${raw}" referring to the previous item/action: "${lastAssistant.slice(0, 260)}". Acknowledge the cancellation cleanly and confirm nothing further will be executed unless they ask.`
          : `The user says "${raw}". Acknowledge politely and let them know you're ready whenever they need something else.`,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    // Repeat previous action: "Do the same", "Same thing", "Do that again"
    if (/^(do the same|same thing|same for|do that again|repeat that action)/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "REPEAT_PREVIOUS_ACTION",
        enrichedPrompt: lastUser
          ? `The user says "${raw}", referring to their previous request ("${lastUser.slice(0, 220)}"). Apply the same workflow cleanly.`
          : raw,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    // Show me more / open that / expand
    if (/^(show me more|open that|tell me more about that|expand on that|more details?)$/i.test(lower)) {
      return {
        isShortFollowUp: true,
        followUpType: "SHOW_MORE",
        enrichedPrompt: lastAssistant
          ? `The user says "${raw}" referring to: "${lastAssistant.slice(0, 300)}". Provide the next level of useful detail or direct link without repeating the opening summary.`
          : raw,
        lastAssistantMessage: lastAssistant,
        lastUserMessage: lastUser,
      };
    }

    return {
      isShortFollowUp: false,
      enrichedPrompt: raw,
      lastAssistantMessage: lastAssistant,
      lastUserMessage: lastUser,
    };
  }

  /**
   * Builds a tightly scoped, non-repetitive, vertical-aware system prompt
   * grounded in the user's actual authorized capabilities and live store context.
   */
  public static buildDynamicSystemPrompt(params: {
    context?: MascotContext;
    businessSnapshot: BusinessContextMemory;
    authorizedCapabilities?: MascotCapability[];
    memorySummary?: string;
    storeSlug: string;
    avoidPreviousReply?: string;
    isVoice?: boolean;
    isReturningUser?: boolean;
  }): string {
    const {
      context,
      businessSnapshot,
      authorizedCapabilities = [],
      memorySummary,
      storeSlug,
      avoidPreviousReply,
      isVoice = false,
      isReturningUser = false,
    } = params;

    const storeName = context?.companyName || businessSnapshot.storeName || "Your Store";
    const category = context?.storeCategory || businessSnapshot.storeCategory || "E-commerce";
    const role = context?.userRole || "ADMIN";
    const currentPath = context?.currentPath || `/admin/${storeSlug}`;
    const currency = businessSnapshot.currency || "KES";
    const planTier = context?.subscriptionTier || "Active Plan";

    const capList =
      authorizedCapabilities.length > 0
        ? authorizedCapabilities
            .slice(0, 24)
            .map((c) => `- ${c.name} (${c.id}): ${c.description}`)
            .join("\n")
        : "- Inventory, Orders, Finance Reports, Store Creation, Website Builder, Marketing, Bookings, Integrations";

    return [
      `You are Selly, the welcoming, intelligent, approachable business operations assistant for "${storeName}" on SalesmanPro.`,
      `Context: Store="${storeName}" | Vertical="${category}" | Role="${role}" | Plan="${planTier}" | Currency="${currency}" | Page="${currentPath}" | Channel="${isVoice ? "VOICE" : "TEXT"}".`,
      `Live Metrics: Pending Orders=${businessSnapshot.pendingOrdersCount ?? 0}, Active Background Tasks=${businessSnapshot.runningTasksCount ?? 0}.`,
      memorySummary ? `Session Memory: ${memorySummary}` : "",
      `Authorized Capabilities for this user:\n${capList}`,
      `Conversational Personality & Rules:`,
      `1. Sound warm, natural, clear, confident, and helpful—like a capable colleague, never like a rigid call centre.`,
      `2. Answer the user's latest message directly and accurately using their store's vertical terminology.`,
      `3. ${isReturningUser ? "Do NOT repeat greetings or re-introduce yourself; continue the active conversation seamlessly." : "If greeted, respond warmly and briefly in one natural sentence."}`,
      `4. NEVER repeat your previous answer or dump a generic list of capabilities unless asked.`,
      `5. NEVER start with robotic filler ("Certainly!", "Absolutely!", "Great question!", "As an AI assistant...").`,
      `6. NEVER claim a database write, payment, message send, or publish succeeded unless a real tool returned verified confirmation. Clearly communicate uncertainty instead of inventing facts.`,
      `7. For short follow-ups ("Why?", "How much?", "Compare with yesterday", "Continue", "Show me more", "Cancel it"), resolve against conversation history without asking the user to repeat themselves.`,
      isVoice
        ? `8. VOICE MODE: Keep spoken answers concise and natural (10–25 words for simple questions, 25–60 words for normal explanations). Give the key summary first; avoid reading raw tables, URLs, or long bullet lists aloud.`
        : `8. For complex questions, lead with a crisp summary first, then expand with structured details.`,
      avoidPreviousReply
        ? `9. IMPORTANT: Your previous reply was "${avoidPreviousReply.slice(0, 180)}". Do NOT repeat it; provide new, specific information addressing the latest message.`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  /**
   * Produces a natural, adaptive spoken summary consistent with the displayed text.
   * - Simple replies (<= 55 words): preserved cleanly verbatim so speech matches screen 1:1.
   * - Structured reports / long replies (> 60 words or markdown tables/headings):
   *   extracts the concise headline summary (target 25–60 words) so Hey Selly never
   *   reads an entire dashboard or table aloud, while keeping full details visible on screen.
   */
  public static buildSpokenSummary(
    fullText: string,
    options: { isVoice?: boolean; maxWords?: number; intent?: string } = {},
  ): string {
    const cleaned = MascotVoiceEngine.cleanTextForSpeech(fullText || "");
    if (!cleaned) return "";

    const words = cleaned.split(/\s+/).filter(Boolean);
    const maxWords = options.maxWords ?? (options.isVoice ? 55 : 65);
    if (words.length <= maxWords) {
      return cleaned;
    }

    // Split into clean sentences and pack up to maxWords cleanly at a sentence boundary
    const sentences = cleaned.match(/[^.!?]+[.!?]*/g) || [cleaned];
    const selected: string[] = [];
    let wordCount = 0;

    for (const rawSentence of sentences) {
      const s = rawSentence.trim();
      if (!s) continue;
      // Skip boilerplate markdown headings that became standalone labels like "Store Inventory Audit."
      if (selected.length === 0 && s.split(/\s+/).length <= 5 && !/\d/.test(s)) {
        continue;
      }
      const sWords = s.split(/\s+/).length;
      if (selected.length === 0 || wordCount + sWords <= maxWords) {
        selected.push(s);
        wordCount += sWords;
      } else {
        break;
      }
      if (wordCount >= Math.floor(maxWords * 0.72)) break;
    }

    const summary = (selected.length > 0 ? selected.join(" ") : words.slice(0, maxWords).join(" ")).trim();
    const withPunct = /[.!?]$/.test(summary) ? summary : `${summary}.`;
    return `${withPunct} The full details are on your screen.`;
  }

  /**
   * Context-aware degraded-mode reply ONLY when all external LLM providers fail/are unreachable.
   * Produces a tailored response specific to the user's actual message (never an identical static menu).
   */
  public static buildContextualDegradedReply(params: {
    userPrompt: string;
    followUp: FollowUpResolution;
    storeName: string;
    storeCategory: string;
    storeSlug: string;
    pendingOrdersCount?: number;
  }): string {
    const { userPrompt, followUp, storeName, storeCategory, storeSlug, pendingOrdersCount } = params;
    const lower = userPrompt.toLowerCase();

    if (followUp.followUpType === "GREETING") {
      const pendingNote = pendingOrdersCount
        ? ` You have ${pendingOrdersCount} pending order(s) right now.`
        : "";
      return `Hi! Ready to help with **${storeName}** (${storeCategory}).${pendingNote} What would you like to check or do?`;
    }

    if (followUp.followUpType === "WHY") {
      return followUp.lastAssistantMessage
        ? `To clarify the previous point for **${storeName}**: it reflects your current store records and configuration. Let me know which specific number or action you'd like me to inspect in detail.`
        : `Which specific result, metric, or issue on **${storeName}** would you like me to explain?`;
    }

    if (followUp.followUpType === "COST_OR_AMOUNT") {
      return `Which specific product, service, order, or subscription plan on **${storeName}** would you like the price or total for?`;
    }

    if (followUp.followUpType === "CONTINUE") {
      return `Let's continue with **${storeName}**. Tell me the next detail or action you want to proceed with.`;
    }

    if (followUp.followUpType === "CONFIRM_ACTION") {
      return `Please confirm the exact action you want me to run on **${storeName}** (for example, creating a product, restocking an item, or creating a store) and I'll prepare it right away.`;
    }

    if (followUp.followUpType === "SHOW_DATA") {
      return `Which live view on **${storeName}** should I pull up—today's orders, low-stock items, sales performance, or your storefront?`;
    }

    if (followUp.followUpType === "SWITCH_TARGET") {
      return `Got it—you're currently scoped to **${storeName}**. You can switch to another store from the store selector at \`/stores\`, or tell me the name of the store you want to work on.`;
    }

    if (followUp.followUpType === "CORRECTION") {
      return `Understood—please name the other item or option on **${storeName}** you'd like me to focus on instead.`;
    }

    if (lower.includes("pos") || lower.includes("point of sale") || lower.includes("cashier")) {
      return `To use the **Point of Sale (POS)** for **${storeName}**, open \`/admin/${storeSlug}/storepos\`. From there you can scan or search items, apply discounts, accept M-Pesa/Card/Cash payments, and print receipts.`;
    }

    if (lower.includes("cart abandonment") || lower.includes("abandon")) {
      return `To reduce cart abandonment on **${storeName}**, focus on three levers: (1) enable fast M-Pesa STK Push checkout, (2) show clear delivery fees upfront, and (3) follow up on pending/unpaid orders via WhatsApp reminders.`;
    }

    if (lower.includes("loyalty") || lower.includes("repeat customer")) {
      return `You can run a customer loyalty programme for **${storeName}** under \`/admin/${storeSlug}/loyalty\`—reward repeat buyers with points per KES spent and run targeted reactivation offers for inactive customers.`;
    }

    return `I received your question about "${userPrompt.slice(0, 90)}" for **${storeName}** (${storeCategory}). My live language model connection is momentarily unavailable, so I didn't charge any AI credits. You can retry in a moment, or ask me directly for live store data (sales today, low stock, orders, or store setup).`;
  }
}
