/**
 * app/api/ai/mascot/documents/manipulate/route.ts
 *
 * AI-assisted batch manipulation endpoint for staged Mascot catalog items.
 * Runs deterministic rules first, then falls back to Gemini for complex edits
 * (e.g., SEO description rewriting, auto-categorization, title polishing).
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { parseJsonBody } from "@/lib/api/parseBody";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { DocumentActionType, StagedCatalogItem } from "@/lib/ai/mascot/documentTypes";
import { manipulateStagedCatalog } from "@/lib/ai/mascot/stagedCatalogManipulator";

const payloadSchema = z.object({
  items: z.array(z.any()),
  actionType: z.string(),
  instruction: z.string().min(1),
  companyId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const parsed = await parseJsonBody(req, payloadSchema);
    if (!parsed.success) return parsed.response;

    const { items, actionType, instruction, companyId } = parsed.data;
    await MascotContextResolver.resolveContext({ req, companyId });

    const typedItems = items as StagedCatalogItem[];
    const typedAction = actionType as DocumentActionType;

    // 1. Fast deterministic pass first
    const deterministic = manipulateStagedCatalog({
      items: typedItems,
      actionType: typedAction,
      instruction,
    });

    if (deterministic.changesSummary.length > 0) {
      return NextResponse.json({
        success: true,
        items: deterministic.items,
        actionType: deterministic.actionType,
        changesSummary: deterministic.changesSummary,
        usedAI: false,
      });
    }

    // 2. AI fallback for description rewriting, categorization, title polishing, etc.
    const isKilled = await superAdminAIService.getGlobalKillSwitch().catch(() => false);
    const apiKey =
      !isKilled &&
      (process.env.GOOGLE_GENAI_API_KEY ||
        process.env.GEMINI_API_KEY ||
        (await superAdminAIService.getDecryptedApiKey("GEMINI").catch(() => null)));

    if (!apiKey) {
      return NextResponse.json({
        success: true,
        items: typedItems,
        actionType: typedAction,
        changesSummary: [
          "AI manipulation is unavailable (no Gemini key configured). Try deterministic commands like 'increase prices by 10%' or 'set category to Electronics'.",
        ],
        usedAI: false,
      });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;
    const compactItems = typedItems.map((it) => ({
      id: it.id,
      name: it.name,
      sku: it.sku || "",
      category: it.category || "General",
      description: it.description || "",
      sellingPrice: it.sellingPrice,
      quantity: it.quantity,
      brand: it.brand || "",
      condition: it.condition || "New",
      include: it.include,
    }));

    const prompt = `You are a catalog merchandising assistant for SalesmanPro & Ghuba Marketplace.
Apply the admin's instruction to the staged catalog items JSON below.
Admin instruction: "${instruction.slice(0, 400)}"

Staged items:
${JSON.stringify(compactItems)}

Rules:
- Preserve every item's "id" and "include" unless the instruction explicitly asks to exclude/remove items.
- Keep numeric "sellingPrice" and "quantity" as valid non-negative numbers.
- Return ONLY valid JSON with shape:
{
  "items": [ { "id": "...", "name": "...", "sku": "...", "category": "...", "description": "...", "sellingPrice": number, "quantity": number, "brand": "...", "condition": "...", "include": boolean } ],
  "changesSummary": ["short summary of changes made"]
}`;

    const aiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!aiRes.ok) {
      throw new Error(`Gemini manipulate HTTP ${aiRes.status}`);
    }

    const aiJson = await aiRes.json();
    const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error("Empty AI response");
    }

    const aiParsed = JSON.parse(rawText);
    const updatedMap = new Map<string, any>();
    if (Array.isArray(aiParsed.items)) {
      for (const u of aiParsed.items) {
        if (u?.id) updatedMap.set(String(u.id), u);
      }
    }

    const mergedItems: StagedCatalogItem[] = typedItems.map((orig) => {
      const u = updatedMap.get(orig.id);
      if (!u) return orig;
      return {
        ...orig,
        name: typeof u.name === "string" && u.name.trim() ? u.name.trim() : orig.name,
        sku: typeof u.sku === "string" && u.sku.trim() ? u.sku.trim() : orig.sku,
        category: typeof u.category === "string" && u.category.trim() ? u.category.trim() : orig.category,
        description: typeof u.description === "string" ? u.description.trim() : orig.description,
        sellingPrice: Number.isFinite(Number(u.sellingPrice)) ? Math.max(0, Number(u.sellingPrice)) : orig.sellingPrice,
        quantity: Number.isFinite(Number(u.quantity)) ? Math.max(0, Math.floor(Number(u.quantity))) : orig.quantity,
        brand: typeof u.brand === "string" && u.brand.trim() ? u.brand.trim() : orig.brand,
        condition: typeof u.condition === "string" && u.condition.trim() ? u.condition.trim() : orig.condition,
        include: typeof u.include === "boolean" ? u.include : orig.include,
      };
    });

    const summary =
      Array.isArray(aiParsed.changesSummary) && aiParsed.changesSummary.length > 0
        ? aiParsed.changesSummary.map(String)
        : ["Applied AI catalog updates"];

    return NextResponse.json({
      success: true,
      items: mergedItems,
      actionType: deterministic.actionType,
      changesSummary: summary,
      usedAI: true,
    });
  } catch (err: any) {
    console.error("[MASCOT_DOCUMENT_MANIPULATE_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to manipulate catalog items" },
      { status: 400 }
    );
  }
}
