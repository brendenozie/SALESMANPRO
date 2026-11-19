/**
 * app/api/pdf/projects/[id]/pages/route.ts
 *
 * Page-level PDF manipulation endpoints:
 *   - POST (multipart/form-data or JSON with action="merge"): Merges pages from an external PDF into the project.
 *   - POST (JSON with action="extract"): Splits / extracts selected page indices into a standalone PDF binary.
 */

import { NextRequest, NextResponse } from "next/server";
import { getPDFSessionIdentity, ownsPDFProject } from "@/lib/pdf-editor/storage/access";
import { pdfProjectStorage } from "@/lib/pdf-editor/storage/project-storage";
import {
  exportPDF,
  exportSelectedPagesPDF,
  mergeExternalPDFBytes,
} from "@/lib/pdf-editor/engine/exporter";
import { analyzePDF } from "@/lib/pdf-editor/engine/analyzer";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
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
    if (!project || !ownsPDFProject(identity, project)) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const origBytes = await pdfProjectStorage.getOriginalPdf(id);
    if (!origBytes) {
      return NextResponse.json({ error: "Original PDF bytes missing" }, { status: 404 });
    }

    const contentType = req.headers.get("content-type") || "";

    // 1. Multipart form-data: Merge another uploaded PDF into this project
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      const insertAtStr = formData.get("insertAtIndex") as string | null;

      if (!file) {
        return NextResponse.json({ error: "No PDF file provided to merge" }, { status: 400 });
      }
      if (file.size > 50 * 1024 * 1024) {
        return NextResponse.json({ error: "Merged PDF exceeds 50MB size limit" }, { status: 413 });
      }

      const extBytes = new Uint8Array(await file.arrayBuffer());
      const currentExported = await exportPDF(origBytes, project.currentDocument);
      const insertAtIndex = insertAtStr !== null && insertAtStr !== "" ? Number(insertAtStr) : undefined;

      const mergedBytes = await mergeExternalPDFBytes(currentExported, extBytes, insertAtIndex);
      const mergedModel = await analyzePDF(mergedBytes);

      if (project.currentDocument.branding) {
        mergedModel.branding = project.currentDocument.branding;
      }
      if (project.sourceFeature) {
        mergedModel.sourceFeature = project.sourceFeature;
      }

      await pdfProjectStorage.saveOriginalPdf(id, mergedBytes);
      await pdfProjectStorage.saveBaselineDocument(id, mergedModel);

      const updated = await pdfProjectStorage.commitExport(id, project.revision, mergedBytes, {
        currentDocument: mergedModel,
        operations: [],
        updatedAt: new Date().toISOString(),
      });

      await pdfProjectStorage.createVersionSnapshot(id, {
        label: `Merged PDF (${file.name})`,
        mode: "direct",
        createdBy: identity.userId,
        pdfBytes: mergedBytes,
      });

      return NextResponse.json({
        success: true,
        revision: updated.revision,
        document: updated.currentDocument,
        operations: updated.operations,
        versions: (await pdfProjectStorage.getProject(id))?.versions || [],
      });
    }

    // 2. JSON body: Split / Extract pages or Merge via base64
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const action = body.action || "extract";

    if (action === "extract") {
      const pageIndices: number[] = Array.isArray(body.pageIndices)
        ? body.pageIndices.map((n: any) => Number(n))
        : [0];

      const extractedBytes = await exportSelectedPagesPDF(
        origBytes,
        project.currentDocument,
        pageIndices
      );

      const pageLabel = pageIndices.map((i) => i + 1).join("-");
      const safeName = `${project.name.replace(/[^a-zA-Z0-9_-]/g, "_")}_pages_${pageLabel}.pdf`;

      return new NextResponse(Buffer.from(extractedBytes) as any, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "Content-Length": String(extractedBytes.byteLength),
        },
      });
    }

    return NextResponse.json({ error: `Unsupported page action: ${action}` }, { status: 400 });
  } catch (err: any) {
    console.error("[POST /api/pdf/projects/[id]/pages] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Page manipulation failed" },
      { status: 400 }
    );
  }
}

