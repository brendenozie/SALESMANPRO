import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { pdfProjectStorage } from "@/lib/pdf-editor/storage/project-storage";
import { getPDFSessionIdentity, ownsPDFProject } from "@/lib/pdf-editor/storage/access";
import { PDFProjectConflictError } from "@/lib/pdf-editor/storage/project-storage";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(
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

    // Check if client requested raw binary stream (for PDF.js canvas rendering)
    const binaryType = req.nextUrl.searchParams.get("binary");
    if (binaryType === "original") {
      const origBytes = await pdfProjectStorage.getOriginalPdf(id);
      if (!origBytes) return formatResponse(false, null, "Original PDF asset not found", 404);
      return new Response(Buffer.from(origBytes) as any, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${encodeURIComponent(project.name)}"`,
          "Content-Length": String(origBytes.length),
        },
      });
    }

    if (binaryType === "exported") {
      const expBytes = await pdfProjectStorage.getExportedPdf(id);
      if (!expBytes) return formatResponse(false, null, "Exported PDF asset not found", 404);
      return new Response(Buffer.from(expBytes) as any, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${encodeURIComponent(project.name)}_edited.pdf"`,
          "Content-Length": String(expBytes.length),
        },
      });
    }

    // Pristine analysis of the original PDF (used to diff edits on the canvas).
    let baselineDocument = await pdfProjectStorage.getBaselineDocument(id);
    if (!baselineDocument) {
      try {
        const origBytes = await pdfProjectStorage.getOriginalPdf(id);
        if (origBytes) {
          const { analyzePDF } = await import("@/lib/pdf-editor/engine/analyzer");
          baselineDocument = await analyzePDF(origBytes);
          await pdfProjectStorage.saveBaselineDocument(id, baselineDocument);
        }
      } catch (e) {
        console.warn("PDF baseline generation failed:", e);
      }
    }

    return formatResponse(true, { ...project, baselineDocument }, "Project retrieved successfully", 200);
  } catch (err: any) {
    return formatResponse(false, null, "PDF project operation failed", 500);
  }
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

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { operations, currentDocument, baseRevision, name } = body;
    if (!Number.isInteger(baseRevision) || baseRevision < 0) {
      return formatResponse(false, null, {
        code: "REVISION_REQUIRED",
        message: "baseRevision is required for project updates",
        currentRevision: project.revision,
      }, 400);
    }
    if (!Array.isArray(operations) || !currentDocument) {
      return formatResponse(false, null, "currentDocument and operations are required", 400);
    }

    const cleanName = typeof name === "string" ? name.trim().slice(0, 200) : "";

    try {
      const saved = await pdfProjectStorage.updateProject(id, baseRevision, {
        currentDocument,
        operations,
        updatedAt: new Date().toISOString(),
        ...(cleanName ? { name: cleanName } : {}),
      });
      // The client already holds the document; return only lightweight metadata.
      return formatResponse(
        true,
        { id: saved.id, name: saved.name, revision: saved.revision, updatedAt: saved.updatedAt },
        "Project saved successfully",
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
  } catch (err: any) {
    return formatResponse(false, null, "PDF project operation failed", 500);
  }
}

export async function DELETE(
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
    if (!ownsPDFProject(project, identity)) return formatResponse(false, null, "Forbidden", 403);

    const deleted = await pdfProjectStorage.deleteProject(id);
    return formatResponse(true, { deleted }, "PDF project deleted successfully", 200);
  } catch (err: any) {
    return formatResponse(false, null, "PDF project operation failed", 500);
  }
}
