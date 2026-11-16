/**
 * lib/support/supportIntelligence.ts
 *
 * Phase 5 AI & Operational Intelligence for SalesmanPro Support:
 * - Deterministic + AI-assisted ticket triage (priority, severity, module, sensitivity)
 * - Duplicate ticket & incident spike detection
 * - Conversation summarization & human-in-the-loop agent reply drafts
 */

import prisma from "@/server/db/prismadb";
import { aiService } from "@/lib/ai/aiService";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import {
  searchArticles,
  type SupportEnvironmentType,
  type SupportTicketPriorityType,
  type SupportTicketSeverityType,
} from "./supportService";

export interface TriageResult {
  suggestedPriority: SupportTicketPriorityType;
  suggestedSeverity: SupportTicketSeverityType;
  suggestedEnvironment: SupportEnvironmentType;
  suggestedModule: string;
  isSensitive: boolean;
  reasons: string[];
}

const SENSITIVE_KEYWORDS = [
  "refund",
  "dispute",
  "chargeback",
  "fraud",
  "hack",
  "breach",
  "unauthorized",
  "security",
  "payout",
  "settlement",
  "stolen",
];

const URGENT_KEYWORDS = [
  "down",
  "outage",
  "cannot login",
  "can't login",
  "500",
  "crashed",
  "revenue stop",
  "stk push failing",
  "payment failing",
  "pos frozen",
];

const HIGH_KEYWORDS = [
  "mpesa",
  "m-pesa",
  "payment",
  "checkout",
  "printer",
  "pos",
  "order missing",
  "failed",
  "error",
];

export function triageTicketInput(input: {
  subject: string;
  message: string;
  environment?: string;
  productModule?: string;
}): TriageResult {
  const text = `${input.subject} ${input.message}`.toLowerCase();
  const reasons: string[] = [];

  const isSensitive = SENSITIVE_KEYWORDS.some((kw) => text.includes(kw));
  if (isSensitive) reasons.push("Contains financial, dispute, or security keywords");

  let suggestedPriority: SupportTicketPriorityType = "MEDIUM";
  let suggestedSeverity: SupportTicketSeverityType = "S3_MINOR";

  if (URGENT_KEYWORDS.some((kw) => text.includes(kw)) || text.includes("outage")) {
    suggestedPriority = "URGENT";
    suggestedSeverity = "S1_OUTAGE";
    reasons.push("Matches critical outage or revenue-blocking keywords");
  } else if (HIGH_KEYWORDS.some((kw) => text.includes(kw)) || isSensitive) {
    suggestedPriority = "HIGH";
    suggestedSeverity = "S2_MAJOR";
    reasons.push("Matches high-impact payment, POS, or sensitive keywords");
  }

  let suggestedEnvironment: SupportEnvironmentType =
    (input.environment as SupportEnvironmentType) || "SALESMANPRO_PLATFORM";
  if (!input.environment) {
    if (text.includes("ghuba") || text.includes("seller") || text.includes("rider") || text.includes("delivery")) {
      suggestedEnvironment = "GHUBA_MARKETPLACE";
    } else if (text.includes("school") || text.includes("student") || text.includes("parent") || text.includes("fee")) {
      suggestedEnvironment = "SCHOOL_INSTITUTION";
    }
  }

  let suggestedModule = input.productModule || "general";
  if (!input.productModule) {
    if (text.includes("mpesa") || text.includes("payment") || text.includes("stripe") || text.includes("checkout")) {
      suggestedModule = "payments-mpesa";
    } else if (text.includes("printer") || text.includes("scanner") || text.includes("hardware")) {
      suggestedModule = "printing-hardware";
    } else if (text.includes("pos") || text.includes("cashier")) {
      suggestedModule = "pos";
    } else if (text.includes("domain") || text.includes("website") || text.includes("builder")) {
      suggestedModule = "website-builder";
    } else if (text.includes("android")) {
      suggestedModule = "android-app";
    } else if (text.includes("desktop") || text.includes("windows")) {
      suggestedModule = "desktop-app";
    } else if (text.includes("inventory") || text.includes("stock")) {
      suggestedModule = "inventory";
    }
  }

  return {
    suggestedPriority,
    suggestedSeverity,
    suggestedEnvironment,
    suggestedModule,
    isSensitive,
    reasons,
  };
}

export async function detectDuplicateOrSpike(params: {
  ticketId?: string;
  subject: string;
  companyId?: string | null;
  productModule?: string | null;
}) {
  const since24h = new Date(Date.now() - 24 * 3600_000);
  const since2h = new Date(Date.now() - 2 * 3600_000);

  const words = params.subject
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  let duplicateTickets: Array<{ id: string; ticketNumber: string; subject: string; status: string }> = [];

  if (words.length > 0 && params.companyId) {
    const recentSameTenant = await prisma.supportTicket.findMany({
      where: {
        companyId: params.companyId,
        createdAt: { gte: since24h },
        status: { notIn: ["CLOSED"] },
        ...(params.ticketId ? { id: { not: params.ticketId } } : {}),
      },
      select: { id: true, ticketNumber: true, subject: true, status: true },
      take: 25,
    });

    duplicateTickets = recentSameTenant.filter((t) => {
      const target = t.subject.toLowerCase();
      const hits = words.filter((w) => target.includes(w)).length;
      return hits >= Math.min(2, words.length);
    });
  }

  let recentModuleCount = 0;
  if (params.productModule && params.productModule !== "general") {
    recentModuleCount = await prisma.supportTicket.count({
      where: {
        productModule: params.productModule,
        createdAt: { gte: since2h },
      },
    });
  }

  return {
    duplicateTickets,
    recentModuleCount,
    isIncidentSpike: recentModuleCount >= 3,
  };
}

export async function summarizeAndDraftReply(ticketId: string) {
  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    include: {
      messages: {
        where: { isInternal: false },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!ticket) throw new Error("Ticket not found");

  const fullText = ticket.messages.map((m) => `${m.senderRole}: ${m.message}`).join("\n");
  const triage = triageTicketInput({
    subject: ticket.subject,
    message: fullText,
    environment: ticket.environment,
    productModule: ticket.productModule || undefined,
  });

  const [spikeInfo, matchingArticles, isKilled] = await Promise.all([
    detectDuplicateOrSpike({
      ticketId: ticket.id,
      subject: ticket.subject,
      companyId: ticket.companyId,
      productModule: ticket.productModule || triage.suggestedModule,
    }),
    searchArticles(`${ticket.subject} ${triage.suggestedModule}`, undefined, 3),
    superAdminAIService.getGlobalKillSwitch().catch(() => false),
  ]);

  let summary = `Customer ${ticket.customerName} reported "${ticket.subject}" (${ticket.messages.length} public message(s), status: ${ticket.status}).`;
  let suggestedReply = matchingArticles[0]
    ? `Hello ${ticket.customerName},\n\nThank you for reaching out regarding "${ticket.subject}". Please review our guide "${matchingArticles[0].title}" (/help-center/${matchingArticles[0].slug}) while we investigate this for you.\n\nBest regards,\nSalesmanPro Support`
    : `Hello ${ticket.customerName},\n\nThank you for contacting SalesmanPro Support regarding "${ticket.subject}". Our engineering team is reviewing your request and will update you shortly.\n\nBest regards,\nSalesmanPro Support`;

  if (!isKilled) {
    try {
      const kbContext = matchingArticles
        .map((a: any) => `- ${a.title} (/help-center/${a.slug}): ${a.summary || ""}`)
        .join("\n");

      const aiRes = await aiService.generateText(
        {
          systemPrompt: `You are an internal Support Operations Copilot assisting a human agent.
Produce valid JSON with exactly two string keys: "summary" and "suggestedReply".
- "summary": 2-3 concise sentences summarizing the customer's issue, key details, and current status.
- "suggestedReply": A polite, actionable draft reply for the agent to review (NEVER promise refunds or policy exceptions).
KB Context:\n${kbContext || "None"}`,
          prompt: `Ticket ${ticket.ticketNumber} | Subject: ${ticket.subject} | Module: ${triage.suggestedModule}\n\nConversation:\n${fullText.slice(0, 3500)}`,
          maxTokens: 500,
          temperature: 0.2,
        },
        {
          companyId: "PLATFORM_SUPER_ADMIN",
          source: "WEB",
          feature: "support_agent_copilot",
          actionId: "SUPPORT_AGENT_ASSIST",
          bypassCredits: true,
          skipCreditAccounting: true,
        }
      );

      if (aiRes?.text) {
        const jsonMatch = aiRes.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (typeof parsed.summary === "string" && parsed.summary.trim()) {
            summary = parsed.summary.trim();
          }
          if (typeof parsed.suggestedReply === "string" && parsed.suggestedReply.trim()) {
            suggestedReply = parsed.suggestedReply.trim();
          }
        }
      }
    } catch {
      // Fall back to deterministic summary & draft
    }
  }

  return {
    summary,
    suggestedReply,
    requiresHumanApproval: triage.isSensitive,
    triage,
    ...spikeInfo,
    suggestedArticles: matchingArticles.map((a: any) => ({
      title: a.title,
      slug: a.slug,
    })),
  };
}
