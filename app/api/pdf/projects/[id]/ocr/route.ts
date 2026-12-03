import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { pdfProjectStorage } from "@/lib/pdf-editor/storage/project-storage";
import { runPageOCR } from "@/lib/pdf-editor/engine/ocr";
import { getPDFSessionIdentity, ownsPDFProject } from "@/lib/pdf-editor/storage/access";
import { PDFProjectConflictError } from "@/lib/pdf-editor/storage/project-storage";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const maxDuration = 60;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { id } = await params;
    const identity = await getPDFSessionIdentity();
    if (!identity) return formatResponse(false, null, "Authentication required", 401);
    const project = await pdfProjectStorage.getProject(id);
    if (!project) {
      return formatResponse(false, null, "PDF project not found", 404);
    }
    if (!ownsPDFProject(project, identity)) return formatResponse(false, null, "PDF project not found", 404);

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { pageId, pageIndex, imageBase64, baseRevision, language, rescanLayout } = body;
    if (!Number.isInteger(baseRevision) || baseRevision < 0) {
      return formatResponse(false, null, {
        code: "REVISION_REQUIRED",
        message: "baseRevision is required for OCR project updates",
        currentRevision: project.revision,
      }, 400);
    }

    // Optional: Re-run upgraded native layout analyzer on original.pdf (preserves user-added elements)
    if (rescanLayout === true) {
      const origBytes = await pdfProjectStorage.getOriginalPdf(id);
      if (!origBytes) {
        return formatResponse(false, null, "Original PDF binary not found for layout rescan", 404);
      }
      const { analyzePDF } = await import("@/lib/pdf-editor/engine/analyzer");
      const freshDoc = await analyzePDF(origBytes);
      // Preserve user-added elements (annotations, added text/shapes/images) per page index
      for (let idx = 0; idx < freshDoc.pages.length; idx++) {
        const prevPage = project.currentDocument.pages[idx];
        if (!prevPage) continue;
        const addedEls = prevPage.elements.filter((e) => e.origin === "added");
        if (addedEls.length > 0) {
          freshDoc.pages[idx].elements.push(
            ...addedEls.map((e) => ({ ...e, pageId: freshDoc.pages[idx].id }))
          );
        }
      }
      freshDoc.branding = project.currentDocument.branding;
      freshDoc.assets = project.currentDocument.assets;
      freshDoc.sourceFeature = project.currentDocument.sourceFeature;

      try {
        const saved = await pdfProjectStorage.updateProject(id, baseRevision, {
          currentDocument: freshDoc,
          operations: [],
          updatedAt: new Date().toISOString(),
        });
        await pdfProjectStorage.saveBaselineDocument(id, freshDoc);
        return formatResponse(
          true,
          {
            rescanned: true,
            pageCount: saved.currentDocument.pages.length,
            document: saved.currentDocument,
            revision: saved.revision,
          },
          "Document layout rescanned successfully",
          200
        );
      } catch (error) {
        if (error instanceof PDFProjectConflictError) {
          return formatResponse(false, {
            code: "REVISION_CONFLICT",
            currentRevision: error.currentProject.revision,
            currentProject: error.currentProject,
          }, "Revision conflict", 409);
        }
        throw error;
      }
    }

    let targetPage = pageId
      ? project.currentDocument.pages.find((p) => p.id === pageId)
      : typeof pageIndex === "number"
      ? project.currentDocument.pages[pageIndex]
      : null;

    if (!targetPage) {
      return formatResponse(false, null, "Target page not found", 404);
    }

    // Determine image data to OCR
    let imageSrc = imageBase64;
    if (!imageSrc) {
      const imgEl = targetPage.elements.find((e) => e.kind === "image" && (e as any).imageData);
      if (imgEl) {
        imageSrc = (imgEl as any).imageData;
      }
    }

    if (!imageSrc) {
      try {
        const origBytes = await pdfProjectStorage.getOriginalPdf(id);
        if (origBytes) {
          const { PDFDocument, PDFName, PDFRawStream, PDFStream, PDFDict } = await import("pdf-lib");
          const pdfDoc = await PDFDocument.load(origBytes, { ignoreEncryption: true });
          const pIdx = typeof pageIndex === "number" ? pageIndex : project.currentDocument.pages.findIndex((p) => p.id === pageId);
          if (pIdx >= 0 && pIdx < pdfDoc.getPageCount()) {
            const pageNode = pdfDoc.getPage(pIdx).node;
            const res = pageNode.Resources();
            const xobjRef = res?.get(PDFName.of("XObject"));
            const xobjDict = xobjRef ? pdfDoc.context.lookup(xobjRef) : undefined;
            if (xobjDict instanceof PDFDict) {
              for (const [, ref] of xobjDict.entries()) {
                const s = pdfDoc.context.lookup(ref);
                if (s instanceof PDFRawStream || s instanceof PDFStream) {
                  const b = typeof (s as any).getContents === "function" ? (s as any).getContents() : (s as any).asUint8Array();
                  if (b && b.length > 50) {
                    imageSrc = `data:image/jpeg;base64,${Buffer.from(b).toString("base64")}`;
                    break;
                  }
                }
              }
            }
          }
        }
      } catch (e) {
        console.warn("OCR fallback original PDF stream extraction error:", e);
      }
    }

    if (!imageSrc) {
      return formatResponse(
        false,
        {
          success: false,
          confidence: 0,
          textElements: [],
          rawText: "",
          error: { code: "OCR_IMAGE_MISSING", message: "No image layer available on this page to OCR" },
        },
        "OCR skipped - no image content",
        422
      );
    }

    const ocrResult = await runPageOCR(
      imageSrc,
      targetPage.id,
      targetPage.width,
      targetPage.height,
      undefined,
      typeof language === "string" ? language : "eng"
    );
    if (!ocrResult.success) {
      const error = ocrResult.error || {
        code: "OCR_FAILED",
        message: "OCR failed",
      };
      return formatResponse(false, ocrResult, error, error.code === "OCR_TIMEOUT" ? 504 : 422);
    }

    // Idempotent OCR merge: replace any prior OCR elements on this page so rescanning never duplicates text
    targetPage.elements = targetPage.elements.filter((e) => e.origin !== "ocr");
    if (ocrResult.textElements.length > 0) {
      targetPage.elements.push(...ocrResult.textElements);
      targetPage.ocrStatus = "done";
      try {
        const saved = await pdfProjectStorage.updateProject(id, baseRevision, {
          currentDocument: project.currentDocument,
          operations: project.operations,
          updatedAt: new Date().toISOString(),
        });
        project.currentDocument = saved.currentDocument;
        project.revision = saved.revision;
      } catch (error) {
        if (error instanceof PDFProjectConflictError) {
          return formatResponse(false, {
            code: "REVISION_CONFLICT",
            currentRevision: error.currentProject.revision,
            currentProject: error.currentProject,
          }, "Revision conflict", 409);
        }
        throw error;
      }
    }

    return formatResponse(
      true,
      {
        ...ocrResult,
        document: project.currentDocument,
        revision: project.revision,
      },
      "OCR completed successfully",
      200
    );
  } catch (err: any) {
    return formatResponse(false, null, "PDF project operation failed", 500);
  }
}
