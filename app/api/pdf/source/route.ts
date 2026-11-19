/**
 * app/api/pdf/source/route.ts
 *
 * Bridges individual SalesmanPro features (School Report Cards, Fee Invoices,
 * Fee Receipts, Certificates, Broadsheets, Timetables, Commercial Invoices,
 * Quotations, Purchase Orders, POS Receipts, Delivery/Credit/Debit Notes, Statements)
 * with the shared PDF Editor.
 */

import { NextRequest, NextResponse } from "next/server";
import { DocumentType } from "@/lib/documents/types";
import { getPDFSessionIdentity, ownsPDFProject } from "@/lib/pdf-editor/storage/access";
import { pdfProjectStorage } from "@/lib/pdf-editor/storage/project-storage";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import {
  DOCUMENT_INTEGRATION_REGISTRY,
  getFeatureIntegration,
  openOrCreateSourcePDFProject,
  updateSourceFieldsAndRegenerate,
} from "@/lib/pdf-editor/source-registry";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const requestedCompanyId =
      req.headers.get("x-company-id") ||
      req.nextUrl.searchParams.get("companyId") ||
      null;
    const identity = await getPDFSessionIdentity(requestedCompanyId);
    if (!identity) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const documentType = searchParams.get("documentType");
    const sourceId = searchParams.get("sourceId");

    if (!documentType) {
      return NextResponse.json({
        integrations: Object.values(DOCUMENT_INTEGRATION_REGISTRY),
      });
    }

    const normType = documentType.toUpperCase().replace(/-/g, "_") as DocumentType;
    const integration = getFeatureIntegration(normType);

    let linkedProject = null;
    if (sourceId) {
      const found = await pdfProjectStorage.findProjectBySource(
        identity.companyId,
        normType,
        sourceId
      );
      if (found && ownsPDFProject(identity, found)) {
        linkedProject = {
          id: found.id,
          name: found.name,
          revision: found.revision,
          hasExported: Boolean(found.exportedPdfKey),
          updatedAt: found.updatedAt,
          versions: found.versions || [],
          sourceFeature: found.sourceFeature,
        };
      }
    }

    return NextResponse.json({
      integration,
      linkedProject,
    });
  } catch (err: any) {
    console.error("[GET /api/pdf/source] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to query source integration" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const requestedCompanyId =
      req.headers.get("x-company-id") ||
      req.nextUrl.searchParams.get("companyId") ||
      (typeof body.companyId === "string" && body.companyId.trim() ? body.companyId.trim() : null);
    const identity = await getPDFSessionIdentity(requestedCompanyId);
    if (!identity) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const action = body.action || "open";

    if (action === "regenerate") {
      const { projectId, templateId } = body;
      const editableFields = body.editableFields ?? body.updatedFields;
      if (!projectId) {
        return NextResponse.json({ error: "projectId is required for regeneration" }, { status: 400 });
      }
      const existing = await pdfProjectStorage.getProject(projectId);
      if (!existing || !ownsPDFProject(identity, existing)) {
        return NextResponse.json({ error: "Project not found" }, { status: 404 });
      }

      const updated = await updateSourceFieldsAndRegenerate(
        projectId,
        { editableFields, templateId },
        {
          userId: identity.userId,
          companyId: identity.companyId,
        }
      );

      return NextResponse.json({
        success: true,
        projectId: updated.id,
        revision: updated.revision,
        document: updated.currentDocument,
        operations: updated.operations,
        versions: updated.versions || [],
        sourceFeature: updated.sourceFeature,
      });
    }

    // Default action === "open": open or create linked PDF project for source feature document
    const { documentType, sourceId, templateId, forceRegenerate } = body;
    if (!documentType || !sourceId) {
      return NextResponse.json(
        { error: "documentType and sourceId are required" },
        { status: 400 }
      );
    }

    const normType = String(documentType).toUpperCase().replace(/-/g, "_") as DocumentType;
    const project = await openOrCreateSourcePDFProject({
      companyId: identity.companyId,
      userId: identity.userId,
      documentType: normType,
      sourceId: String(sourceId),
      templateId: templateId ? String(templateId) : undefined,
      forceRegenerate: Boolean(forceRegenerate),
    });

    return NextResponse.json({
      success: true,
      projectId: project.id,
      name: project.name,
      revision: project.revision,
      document: project.currentDocument,
      operations: project.operations,
      versions: project.versions || [],
      sourceFeature: project.sourceFeature,
    });
  } catch (err: any) {
    console.error("[POST /api/pdf/source] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to process source PDF operation" },
      { status: 400 }
    );
  }
}

