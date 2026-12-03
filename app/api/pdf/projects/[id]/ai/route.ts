/**
 * app/api/pdf/projects/[id]/ai/route.ts
 *
 * Phase Nine — AI-Assisted PDF Editing Service integrated with SalesmanPro's
 * Central AI Platform (aiService) and Authoritative Tenant Credit Ledger (creditLedger).
 *
 * Features:
 *   - Enforces tenant AI credit accounting, reservation, and usage logging via `aiService.generateText` & `creditLedger`.
 *   - Routes through `IntelligentRouter`, `PromptGuard`, and `superAdminAIService` kill-switch.
 *   - Falls back gracefully to deterministic linguistic/structural analysis when in zero-credit/offline dev mode.
 *
 * CRITICAL SAFETY RULE:
 *   All AI text/formatting modifications return structured Preview Proposals.
 *   Nothing is mutated silently—the user previews and confirms every proposed edit.
 */

import { NextRequest, NextResponse } from "next/server";
import { getPDFSessionIdentity, ownsPDFProject } from "@/lib/pdf-editor/storage/access";
import { pdfProjectStorage } from "@/lib/pdf-editor/storage/project-storage";
import { aiService } from "@/lib/ai/aiService";
import { creditLedger } from "@/lib/ai/creditLedger";
import { AIPlatformError } from "@/lib/ai/types";
import type { PDFTextElement } from "@/lib/pdf-editor/model/types";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export interface AIPreviewProposal {
  id: string;
  type: "rewrite" | "grammar" | "heading" | "insert_section" | "translate";
  pageId: string;
  elementId?: string;
  label: string;
  originalText?: string;
  proposedText: string;
  proposedFontSize?: number;
  proposedFontWeight?: "normal" | "bold";
  reason: string;
}

function deterministicRewrite(text: string, tone: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return text;

  let improved = clean
    .replace(/\bi\b/g, "I")
    .replace(/\bteh\b/gi, "the")
    .replace(/\brecieve\b/gi, "receive")
    .replace(/\boccured\b/gi, "occurred")
    .replace(/\bseperate\b/gi, "separate")
    .replace(/\s+([,.;:?!])/g, "$1");

  improved = improved.charAt(0).toUpperCase() + improved.slice(1);

  if (tone === "concise") {
    improved = improved
      .replace(/\bdue to the fact that\b/gi, "because")
      .replace(/\bin order to\b/gi, "to")
      .replace(/\bat this point in time\b/gi, "currently")
      .replace(/\bfor the purpose of\b/gi, "for");
  } else if (tone === "executive" || tone === "professional") {
    if (!/[.!?]$/.test(improved) && improved.split(" ").length > 5) {
      improved += ".";
    }
    improved = improved
      .replace(/\bplease pay\b/gi, "Kindly remit settlement")
      .replace(/\bthanks\b/gi, "Thank you for your valued partnership");
  } else if (tone === "academic") {
    improved = improved
      .replace(/\bgood work\b/gi, "Demonstrates commendable scholastic proficiency")
      .replace(/\bneeds to try harder\b/gi, "Encouraged to apply greater analytical diligence");
  }

  return improved === clean && tone !== "grammar"
    ? `${improved}${/[.!?]$/.test(improved) ? "" : "."}`
    : improved;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const identity = await getPDFSessionIdentity();
    if (!identity) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { id } = await params;
    const project = await pdfProjectStorage.getProject(id);
    if (!project || !ownsPDFProject(project, identity)) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const action: "summarize" | "extract" | "rewrite" | "suggest_edits" | "translate" =
      body.action || body.task || "summarize";
    const pageIndex = typeof body.pageIndex === "number" ? body.pageIndex : undefined;

    const companyId = project.companyId || identity.companyId;
    const userId = identity.userId;

    // Query current tenant AI credit balance from the authoritative CreditLedger
    const currentBalance = await creditLedger.getBalance(companyId).catch(() => 0);

    const doc = project.currentDocument;
    const targetPages =
      pageIndex !== undefined && doc.pages[pageIndex] ? [doc.pages[pageIndex]] : doc.pages;

    const allTextElements: Array<{ pageIdx: number; pageId: string; el: PDFTextElement }> = [];
    doc.pages.forEach((p, idx) => {
      if (pageIndex !== undefined && idx !== pageIndex) return;
      p.elements.forEach((e) => {
        if (e.kind === "text" && e.text.trim()) {
          allTextElements.push({ pageIdx: idx, pageId: p.id, el: e });
        }
      });
    });

    const fullText = allTextElements.map((item) => item.el.text).join("\n");

    // 1. Summarize Document / Page via CentralAIService & CreditLedger
    if (action === "summarize") {
      const headings = allTextElements
        .filter((t) => t.el.fontSize >= 13 || t.el.fontWeight === "bold")
        .map((t) => t.el.text.trim())
        .slice(0, 6);

      const wordCount = fullText.split(/\s+/).filter(Boolean).length;
      const sentences = fullText
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 20);

      let summaryText = sentences.slice(0, 4).join(" ") || fullText.slice(0, 320);
      let creditsConsumed = 0;

      if (fullText.length > 20) {
        try {
          const aiOutput = await aiService.generateText(
            {
              prompt: `Summarize the following PDF document concisely in 3 bullet points:\n\n${fullText.slice(0, 6000)}`,
              systemPrompt:
                "You are SalesmanPro's Enterprise PDF Document Analyst. Provide concise, accurate summaries.",
              maxTokens: 400,
            },
            {
              companyId,
              userId,
              feature: "pdf_editor_summarize",
              actionId: "pdf.summarize",
              source: "WEB",
              stage: "DATA_SYNTHESIS",
              bypassCredits: currentBalance <= 0 && process.env.NODE_ENV === "development",
            }
          );
          if (aiOutput?.text?.trim()) {
            summaryText = aiOutput.text.trim();
            creditsConsumed = aiOutput.creditsConsumed || 0;
          }
        } catch (aiErr: any) {
          if (aiErr instanceof AIPlatformError && aiErr.code === "INSUFFICIENT_CREDITS") {
            return NextResponse.json(
              {
                error: aiErr.message,
                code: aiErr.code,
                creditsRequired: (aiErr.details as any)?.required || 1,
                creditsAvailable: currentBalance,
              },
              { status: 402 }
            );
          }
        }
      }

      const balanceAfter = await creditLedger.getBalance(companyId).catch(() => currentBalance);

      return NextResponse.json({
        success: true,
        action: "summarize",
        summary: summaryText,
        keyPoints: headings.length > 0 ? headings : sentences.slice(0, 3),
        creditsConsumed,
        remainingCredits: balanceAfter,
        metrics: {
          pageCount: targetPages.length,
          textBlockCount: allTextElements.length,
          wordCount,
          keyHeadings: headings,
        },
      });
    }

    // 2. Extract Structured Information (Charges 1 credit via CreditLedger)
    if (action === "extract") {
      let creditsConsumed = 0;
      try {
        await creditLedger.chargeCredits({
          companyId,
          userId,
          amount: 1,
          feature: "pdf_editor_extract",
          description: `PDF Structured Data Extraction (${project.name})`,
        });
        creditsConsumed = 1;
      } catch (chargeErr: any) {
        if (chargeErr instanceof AIPlatformError && chargeErr.code === "INSUFFICIENT_CREDITS") {
          return NextResponse.json(
            {
              error: chargeErr.message || "Insufficient AI credits",
              code: chargeErr.code,
              creditsRequired: 1,
              creditsAvailable: currentBalance,
            },
            { status: 402 }
          );
        }
        return NextResponse.json(
          {
            error: chargeErr?.message || "Insufficient AI credits",
            code: "INSUFFICIENT_CREDITS",
            creditsRequired: 1,
            creditsAvailable: currentBalance,
          },
          { status: 402 }
        );
      }

      const amounts = Array.from(
        new Set(
          fullText.match(
            /(?:KES|USD|EUR|GBP|Ksh|\$|€|£)\s*[\d,]+(?:\.\d{2})?|[\d,]+(?:\.\d{2})?\s*(?:%|KES|USD)/gi
          ) || []
        )
      ).slice(0, 15);

      const dates = Array.from(
        new Set(
          fullText.match(
            /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi
          ) || []
        )
      ).slice(0, 12);

      const references = Array.from(
        new Set(
          fullText.match(
            /\b(?:INV|QUO|PO|REC|FRCP|CERT|SOA|REP|ADM|SJA)[-/][A-Z0-9-/]{3,18}\b/g
          ) || []
        )
      ).slice(0, 12);

      const emails = Array.from(
        new Set(fullText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [])
      );

      const tablesCount = targetPages.reduce((sum, p) => sum + (p.tables?.length || 0), 0);
      const balanceAfter = await creditLedger.getBalance(companyId).catch(() => currentBalance);

      return NextResponse.json({
        success: true,
        action: "extract",
        creditsConsumed,
        remainingCredits: balanceAfter,
        extracted: {
          documentTitle: doc.metadata.title || project.name,
          documentNumbers: references,
          references,
          dates,
          amounts,
          emails,
          tablesDetected: tablesCount,
          detectedTables: tablesCount,
          sourceFeature: project.sourceFeature
            ? {
                featureName: project.sourceFeature.featureName,
                documentType: project.sourceFeature.documentType,
                documentNumber: project.sourceFeature.documentNumber,
              }
            : null,
        },
      });
    }

    // 3. Rewrite / Improve Selected Text via CentralAIService & CreditLedger
    if (action === "rewrite") {
      const elementId = String(body.elementId || "");
      const tone = String(body.tone || "professional");
      const customPrompt = body.prompt ? String(body.prompt) : "";

      const targetHit = allTextElements.find((t) => t.el.id === elementId) || allTextElements[0];
      if (!targetHit) {
        return NextResponse.json({ error: "No text element available to rewrite" }, { status: 400 });
      }

      let proposedText = deterministicRewrite(targetHit.el.text, tone);
      let creditsConsumed = 0;

      try {
        const instruction = customPrompt
          ? `${customPrompt}\n\nOriginal text: "${targetHit.el.text}"\n\nReturn ONLY the rewritten text without quotes.`
          : `Rewrite the following PDF text in a ${tone} tone, fixing any grammar or spelling issues. Return ONLY the rewritten text without quotes:\n\n${targetHit.el.text}`;

        const aiOutput = await aiService.generateText(
          {
            prompt: instruction,
            systemPrompt:
              "You are an expert commercial and academic document editor. Return only the improved text.",
            maxTokens: 300,
          },
          {
            companyId,
            userId,
            feature: "pdf_editor_rewrite",
            actionId: "pdf.rewrite",
            source: "WEB",
            stage: "CONTENT_GENERATION",
            bypassCredits: currentBalance <= 0 && process.env.NODE_ENV === "development",
          }
        );

        const cleaned = aiOutput?.text?.trim()?.replace(/^["']|["']$/g, "");
        if (cleaned) {
          proposedText = cleaned;
          creditsConsumed = aiOutput.creditsConsumed || 0;
        }
      } catch (aiErr: any) {
        if (aiErr instanceof AIPlatformError && aiErr.code === "INSUFFICIENT_CREDITS") {
          return NextResponse.json(
            {
              error: aiErr.message,
              code: aiErr.code,
              creditsRequired: (aiErr.details as any)?.required || 1,
              creditsAvailable: currentBalance,
            },
            { status: 402 }
          );
        }
      }

      const balanceAfter = await creditLedger.getBalance(companyId).catch(() => currentBalance);

      const proposal: AIPreviewProposal = {
        id: `ai_prop_${Date.now().toString(36)}`,
        type: tone === "grammar" ? "grammar" : "rewrite",
        pageId: targetHit.pageId,
        elementId: targetHit.el.id,
        label: `Rewrite (${tone})`,
        originalText: targetHit.el.text,
        proposedText,
        reason: `Proposed ${tone} refinement for "${targetHit.el.text.slice(0, 36)}..." (Preview before applying).`,
      };

      return NextResponse.json({
        success: true,
        action: "rewrite",
        creditsConsumed,
        remainingCredits: balanceAfter,
        proposals: [proposal],
      });
    }

    // 4. Suggest Edits / Formatting / Headings across the page
    if (action === "suggest_edits") {
      let creditsConsumed = 0;
      try {
        await creditLedger.chargeCredits({
          companyId,
          userId,
          amount: 1,
          feature: "pdf_editor_suggest_edits",
          description: `PDF Page Review & Polish (${project.name})`,
        });
        creditsConsumed = 1;
      } catch (chargeErr: any) {
        if (chargeErr instanceof AIPlatformError && chargeErr.code === "INSUFFICIENT_CREDITS") {
          return NextResponse.json(
            {
              error: chargeErr.message || "Insufficient AI credits",
              code: chargeErr.code,
              creditsRequired: 1,
              creditsAvailable: currentBalance,
            },
            { status: 402 }
          );
        }
        return NextResponse.json(
          {
            error: chargeErr?.message || "Insufficient AI credits",
            code: "INSUFFICIENT_CREDITS",
            creditsRequired: 1,
            creditsAvailable: currentBalance,
          },
          { status: 402 }
        );
      }

      const proposals: AIPreviewProposal[] = [];

      for (const item of allTextElements) {
        const txt = item.el.text.trim();
        if (!txt || !item.el.editable) continue;

        const grammarFixed = deterministicRewrite(txt, "grammar");
        if (grammarFixed !== txt) {
          proposals.push({
            id: `ai_gram_${item.el.id}`,
            type: "grammar",
            pageId: item.pageId,
            elementId: item.el.id,
            label: "Fix Grammar & Punctuation",
            originalText: txt,
            proposedText: grammarFixed,
            reason: "Corrects capitalization, spacing, or spelling.",
          });
        }

        if (
          item.el.role === "heading" &&
          item.el.fontWeight === "normal" &&
          txt.length < 60
        ) {
          proposals.push({
            id: `ai_hdg_${item.el.id}`,
            type: "heading",
            pageId: item.pageId,
            elementId: item.el.id,
            label: "Emphasize Section Heading",
            originalText: txt,
            proposedText: txt.toUpperCase(),
            proposedFontWeight: "bold",
            proposedFontSize: Math.max(14, item.el.fontSize),
            reason: "Strengthens visual hierarchy for section heading.",
          });
        }
      }

      if (proposals.length === 0 && allTextElements.length > 0) {
        const first = allTextElements[0];
        proposals.push({
          id: `ai_pol_${first.el.id}`,
          type: "rewrite",
          pageId: first.pageId,
          elementId: first.el.id,
          label: "Executive Polish",
          originalText: first.el.text,
          proposedText: deterministicRewrite(first.el.text, "executive"),
          reason: "Polishes phrasing for formal institutional presentation.",
        });
      }

      const balanceAfter = await creditLedger.getBalance(companyId).catch(() => currentBalance);

      return NextResponse.json({
        success: true,
        action: "suggest_edits",
        creditsConsumed,
        remainingCredits: balanceAfter,
        proposals: proposals.slice(0, 6),
      });
    }

    // ── 5. IN-PLACE DOCUMENT / PAGE / ELEMENT TRANSLATION ────────────────────
    if (action === "translate") {
      const targetLanguage = String(body.targetLanguage || "English").trim();
      const targetElementId = typeof body.elementId === "string" ? body.elementId : undefined;
      const scopeItems = targetElementId
        ? allTextElements.filter((x) => x.el.id === targetElementId)
        : allTextElements.slice(0, 80);

      const itemsPayload = scopeItems
        .filter((x) => x.el.text.trim().length > 0 && x.el.editable)
        .map((x) => ({ id: x.el.id, text: x.el.text }));

      const proposals: AIPreviewProposal[] = [];
      let creditsConsumed = 0;

      if (itemsPayload.length > 0) {
        try {
          const aiRes = await aiService.generateText({
            companyId,
            userId,
            feature: "pdf_editor_translate",
            systemPrompt:
              `You are a precise professional document translator. Translate each item's "text" into ${targetLanguage}. ` +
              `Preserve proper nouns, passport/registration numbers, email addresses, URLs, and numeric amounts verbatim. ` +
              `Keep translated length close to the original so it fits inside the PDF layout. ` +
              `Return ONLY a JSON array of objects: [{"id":"...","translated":"..."}].`,
            prompt: JSON.stringify(itemsPayload),
          });
          creditsConsumed = (aiRes as any)?.creditsConsumed || 0;
          const rawOut = String((aiRes as any)?.text || (aiRes as any)?.content || "").trim();
          const jsonMatch = rawOut.match(/\[[\s\S]*\]/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]) as Array<{ id: string; translated: string }>;
            for (const entry of parsed) {
              const found = scopeItems.find((x) => x.el.id === entry.id);
              if (!found || !entry.translated || entry.translated.trim() === found.el.text.trim()) continue;
              proposals.push({
                id: `ai_tr_${found.el.id}`,
                type: "translate",
                pageId: found.pageId,
                elementId: found.el.id,
                label: `Translate to ${targetLanguage}`,
                originalText: found.el.text,
                proposedText: entry.translated.trim(),
                reason: `Translated into ${targetLanguage} while preserving layout coordinates.`,
              });
            }
          }
        } catch (aiErr: any) {
          if (aiErr instanceof AIPlatformError) {
            return NextResponse.json(
              { error: aiErr.message, code: aiErr.code },
              { status: 402 }
            );
          }
          console.warn("[PDF Translate] AI service fallback:", aiErr?.message);
        }
      }

      const balanceAfter = await creditLedger.getBalance(companyId).catch(() => currentBalance);
      return NextResponse.json({
        success: true,
        action: "translate",
        targetLanguage,
        creditsConsumed,
        remainingCredits: balanceAfter,
        proposals,
      });
    }

    return NextResponse.json({ error: `Unsupported AI action: ${action}` }, { status: 400 });
  } catch (err: any) {
    console.error("[POST /api/pdf/projects/[id]/ai] Error:", err);
    return NextResponse.json(
      { error: err?.message || "AI assistant request failed" },
      { status: 500 }
    );
  }
}
