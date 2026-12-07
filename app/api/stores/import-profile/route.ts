/**
 * app/api/stores/import-profile/route.ts
 *
 * POST /api/stores/import-profile
 * Deterministic "Import My Existing Business" endpoint.
 * Extracts store fields from a public URL or pasted bio text with zero AI dependency.
 */

import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import {
  extractBusinessFromHtml,
  extractBusinessFromText,
  isSafePublicHttpUrl,
} from "@/lib/stores/business-import-extractor";
import { z } from "zod";

export const dynamic = "force-dynamic";

const importSchema = z.object({
  url: z.string().trim().max(500).optional(),
  bioText: z.string().trim().max(5000).optional(),
});

async function importBusinessProfile(req: Request, context: any) {
  if (!context?.user?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return formatResponse(false, null, "Invalid JSON payload", 400);
  }

  const parsed = importSchema.safeParse(body);
  if (!parsed.success) {
    return formatResponse(false, parsed.error.errors, "Invalid input", 400);
  }

  const { url, bioText } = parsed.data;
  if (!url && !bioText) {
    return formatResponse(
      false,
      null,
      "Please provide either a website URL or pasted business bio text.",
      400,
    );
  }

  if (bioText && !url) {
    const profile = extractBusinessFromText(bioText);
    return formatResponse(true, profile, "Business details extracted from text");
  }

  if (url) {
    if (!isSafePublicHttpUrl(url)) {
      return formatResponse(
        false,
        null,
        "Please enter a valid public http(s) website URL.",
        400,
      );
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      const res = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        headers: {
          "User-Agent": "SalesmanPro-BusinessImporter/1.0",
          Accept: "text/html,application/xhtml+xml",
        },
        redirect: "follow",
      });
      clearTimeout(timeout);

      if (!res.ok) {
        return formatResponse(
          false,
          null,
          `Could not fetch website (HTTP ${res.status}). You can paste your bio text instead.`,
          422,
        );
      }

      const rawHtml = (await res.text()).slice(0, 250_000);
      const profile = extractBusinessFromHtml(rawHtml, url);
      return formatResponse(true, profile, "Business details extracted from website");
    } catch (err: any) {
      return formatResponse(
        false,
        null,
        err?.name === "AbortError"
          ? "Website took too long to respond. Paste your business bio text instead."
          : "Could not reach that website. Paste your business bio text instead.",
        422,
      );
    }
  }

  return formatResponse(false, null, "No input provided", 400);
}

export const POST = withApiHandler(importBusinessProfile);
