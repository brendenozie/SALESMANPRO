/**
 * app/api/pdf/projects/[id]/versions/route.ts
 *
 * Manages PDF Project Version History:
 *   - GET: Lists all saved version snapshots + original baseline (v0).
 *   - POST (action: "snapshot"): Creates a named point-in-time version snapshot.
 *   - POST (action: "restore"): Restores a previous version snapshot or original v0 without losing history.
 *   - POST (action: "copy"): Clones the project as a brand-new independent PDF copy ("Save as New PDF").
 */

import { NextRequest, NextResponse } from "next/server";
import { getPDFSessionIdentity, ownsPDFProject } from "@/lib/pdf-editor/storage/access";
import { pdfProjectStorage } from "@/lib/pdf-editor/storage/project-storage";
import { exportPDF } from "@/lib/pdf-editor/engine/exporter";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function GET(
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

    const downloadVersionId = req.nextUrl.searchParams.get("versionId");
    if (downloadVersionId && req.nextUrl.searchParams.get("download") === "true") {
      const pdfBytes = await pdfProjectStorage.getVersionPdf(id, downloadVersionId);
      if (!pdfBytes) {
        return NextResponse.json({ error: "Version PDF binary not available" }, { status: 404 });
      }
      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${project.name.replace(/[^a-zA-Z0-9_-]/g, "_")}_${downloadVersionId}.pdf"`,
        },
      });
    }

    const originalVersion = {
      versionId: "original",
      versionNumber: 0,
      label: "Original Unmodified PDF (Baseline v0)",
      mode: "initial",
      createdAt: project.createdAt,
      createdBy: project.userId,
      createdByName: "System Baseline",
      operationCount: 0,
      revision: 0,
      sha256: project.originalPdfSha256,
      pinned: true,
      storageTier: "local",
    };

    return NextResponse.json({
      projectId: project.id,
      currentRevision: project.revision,
      versions: [originalVersion, ...(project.versions || [])],
    });
  } catch (err: any) {
    console.error("[GET /api/pdf/projects/[id]/versions] Error:", err);
    return NextResponse.json({ error: "Failed to load version history" }, { status: 500 });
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
    const identity = await getPDFSessionIdentity();
    if (!identity) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { id } = await params;
    const project = await pdfProjectStorage.getProject(id);
    if (!project || !ownsPDFProject(identity, project)) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const action = body.action || "snapshot";

    if (action === "snapshot") {
      const origBytes = await pdfProjectStorage.getOriginalPdf(id);
      let pdfBytes: Uint8Array | undefined;
      if (origBytes) {
        try {
          pdfBytes = await exportPDF(origBytes, project.currentDocument);
        } catch {}
      }
      const snapshot = await pdfProjectStorage.createVersionSnapshot(id, {
        label: body.label || `Manual Save (Rev ${project.revision})`,
        mode: body.mode || "direct",
        createdBy: identity.userId,
        createdByName: body.authorName || "Authorized Editor",
        pdfBytes,
        pinned: Boolean(body.pinned),
      });

      const updated = await pdfProjectStorage.getProject(id);
      return NextResponse.json({
        success: true,
        snapshot,
        versions: updated?.versions || [],
      });
    }

    if (action === "pin") {
      const versionId = body.versionId;
      if (!versionId) {
        return NextResponse.json({ error: "versionId is required" }, { status: 400 });
      }
      const snapshot = await pdfProjectStorage.setVersionPinned(
        id,
        String(versionId),
        Boolean(body.pinned)
      );
      const updated = await pdfProjectStorage.getProject(id);
      return NextResponse.json({
        success: true,
        snapshot,
        versions: updated?.versions || [],
      });
    }

    if (action === "prune" || action === "maintenance") {
      const result = await pdfProjectStorage.pruneProjectVersionBinaries(id);
      const updated = await pdfProjectStorage.getProject(id);
      return NextResponse.json({
        success: true,
        ...result,
        versions: updated?.versions || [],
      });
    }

    if (action === "restore") {
      const versionId = body.versionId;
      if (!versionId) {
        return NextResponse.json({ error: "versionId is required" }, { status: 400 });
      }
      const restored = await pdfProjectStorage.restoreVersionSnapshot(
        id,
        String(versionId),
        body.authorName || "Authorized Editor"
      );

      // If restoring a non-original version, also re-export exported.pdf so downloads reflect the restored state
      if (versionId !== "original" && versionId !== "v0") {
        const origBytes = await pdfProjectStorage.getOriginalPdf(id);
        if (origBytes) {
          try {
            const exportedBytes = await exportPDF(origBytes, restored.currentDocument);
            await pdfProjectStorage.commitExport(id, restored.revision, exportedBytes, {
              currentDocument: restored.currentDocument,
              operations: restored.operations,
              updatedAt: new Date().toISOString(),
            });
          } catch {}
        }
      }

      const finalProject = (await pdfProjectStorage.getProject(id)) || restored;
      return NextResponse.json({
        success: true,
        projectId: finalProject.id,
        revision: finalProject.revision,
        document: finalProject.currentDocument,
        operations: finalProject.operations,
        versions: finalProject.versions || [],
      });
    }

    if (action === "copy") {
      const copied = await pdfProjectStorage.cloneProjectAsCopy(
        id,
        body.newName ? String(body.newName) : undefined,
        identity.userId
      );
      return NextResponse.json({
        success: true,
        newProjectId: copied.id,
        name: copied.name,
        revision: copied.revision,
      });
    }

    return NextResponse.json({ error: `Unsupported version action: ${action}` }, { status: 400 });
  } catch (err: any) {
    console.error("[POST /api/pdf/projects/[id]/versions] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Version operation failed" },
      { status: 400 }
    );
  }
}

