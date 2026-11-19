import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import { pdfProjectStorage } from "@/lib/pdf-editor/storage/project-storage";
import { exportPDF } from "@/lib/pdf-editor/engine/exporter";
import { validateExportedPDF, ValidationExpectations } from "@/lib/pdf-editor/engine/validator";
import { formatResponse } from "@/lib/formatResponse";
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
    const requestedCompanyId =
      req.headers.get("x-company-id") ||
      req.nextUrl.searchParams.get("companyId") ||
      null;
    const identity = await getPDFSessionIdentity(requestedCompanyId);
    if (!identity) return formatResponse(false, null, "Authentication required", 401);
    const project = await pdfProjectStorage.getProject(id);
    if (!project) {
      return formatResponse(false, null, "PDF project not found", 404);
    }
    if (!ownsPDFProject(project, identity)) return formatResponse(false, null, "PDF project not found", 404);

    const originalBytes = await pdfProjectStorage.getOriginalPdf(id);
    if (!originalBytes) {
      return formatResponse(false, null, "Original PDF asset not found", 404);
    }

    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = requestPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
    const body = parsed_body.data as any;
    const { validate = true, expectations, document: clientDocument, baseRevision } = body;
    if (!Number.isInteger(baseRevision) || baseRevision < 0) {
      return formatResponse(false, null, {
        code: "REVISION_REQUIRED",
        message: "baseRevision is required for export persistence",
        currentRevision: project.revision,
      }, 400);
    }

    // CRITICAL: use client-submitted document (contains all live user edits).
    // Fall back to the stored snapshot only if the client didn't send one.
    const documentModel = clientDocument ?? project.currentDocument;

    // 1. Reconstruct PDF from original bytes + live model
    const exportedBytes = await exportPDF(originalBytes, documentModel, { validate });

    // 2. Optionally validate exported PDF
    const defaultExpectations: ValidationExpectations = {
      expectedPageCount: documentModel.pages.length,
      expectedTextsPresent: [],
      expectedDimensions: documentModel.pages[0]
        ? { width: documentModel.pages[0].width, height: documentModel.pages[0].height }
        : undefined,
    };

    const finalExpectations: ValidationExpectations = expectations
      ? { ...defaultExpectations, ...expectations }
      : defaultExpectations;

    let validationReport = null;
    if (validate) {
      validationReport = await validateExportedPDF(exportedBytes, finalExpectations);
    }

    // 3. Persist the live edits and exported snapshot with revision protection.
    let committedProject;
    try {
      committedProject = await pdfProjectStorage.commitExport(id, baseRevision, exportedBytes, {
        currentDocument: documentModel,
        operations: project.operations,
        updatedAt: new Date().toISOString(),
      });
      if (body.createVersion !== false) {
        await pdfProjectStorage.createVersionSnapshot(id, {
          label: body.versionLabel || `Exported Revision #${committedProject.revision}`,
          mode: body.mode || (project.sourceFeature ? "source" : "direct"),
          createdBy: identity.userId,
          pdfBytes: exportedBytes,
        });
      }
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

    // 4. Stream binary PDF bytes directly for download
    const headers = new Headers({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="exported_document.pdf"`,
      "Content-Length": String(exportedBytes.length),
      "X-PDF-Revision": String(committedProject.revision),
      "X-Validation-Pass": validationReport
        ? validationReport.overallPass
          ? "true"
          : "false"
        : "skipped",
    });
    if (validationReport) {
      // Truncate if too large for a header (limit: ~8 KB)
      const reportStr = JSON.stringify(validationReport);
      if (reportStr.length < 8000) {
        headers.set("X-Validation-Report", reportStr);
      }
    }

    return new Response(Buffer.from(exportedBytes) as any, { status: 200, headers });
  } catch (err: any) {
    console.error("Export error:", err);
    return formatResponse(false, null, "Failed to export PDF", 500);
  }
}
