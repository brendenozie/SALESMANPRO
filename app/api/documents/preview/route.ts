import { NextResponse } from "next/server";
import { generateDocument } from "@/lib/documents/engine";
import { DocumentType } from "@/lib/documents/types";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { type, templateId, companyId = "preview-company", sampleData } = body;

    if (!type || !templateId) {
      return NextResponse.json({ error: "type and templateId are required" }, { status: 400 });
    }

    const result = await generateDocument({
      type: type as DocumentType,
      companyId,
      sourceId: "preview-id",
      templateId,
      isPreview: true,
      sampleData,
    });

    return new NextResponse(result.buffer as any, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="preview-${templateId}.pdf"`,
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error: any) {
    console.error("Document preview error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to generate document preview" },
      { status: 500 }
    );
  }
}
