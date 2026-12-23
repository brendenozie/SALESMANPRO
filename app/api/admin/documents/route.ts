import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
function mapDocumentResponse(doc: any) {
  const viewUrl = `/api/admin/documents/${doc.id}/download?mode=view`;
  const downloadUrl = `/api/admin/documents/${doc.id}/download?mode=download`;
  return {
    id: doc.id,
    name: doc.name,
    mediaAssetId: doc.mediaAssetId,
    fileUrl: viewUrl,
    viewUrl,
    downloadUrl,
    mimeType: doc.mediaAsset?.mimeType || "application/octet-stream",
    fileSize: doc.mediaAsset?.size || 0,
    visibility: doc.mediaAsset?.visibility || "PRIVATE",
    uploaderId: doc.uploaderId,
    uploader: doc.uploader || null,
    companyId: doc.companyId,
    company: doc.company || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function getDocuments(request: Request) {
  const auth = await authorizeFinanceTenant(request);
  if (!auth.authorized) return auth.response;
  const companyId = auth.companyId;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));
  const skip = (page - 1) * limit;

  const cacheKey = buildTenantCacheKey(companyId, "documents", {
    search: search || "all",
    page: String(page),
    limit: String(limit),
  });
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const where: any = {
    companyId,
    ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
  };

  const [documents, total] = await Promise.all([
    prisma.document.findMany({
      where,
      skip,
      take: limit,
      include: {
        mediaAsset: {
          select: { id: true, url: true, mimeType: true, size: true, visibility: true },
        },
        uploader: {
          select: { id: true, name: true, email: true },
        },
        company: {
          select: { name: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.document.count({ where }),
  ]);

  const mapped = documents.map(mapDocumentResponse);
  const payload = {
    data: mapped,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch (e) {}

  return formatResponse(true, payload, null, 200);
}

async function createDocument(request: Request, context: any) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const auth = await authorizeFinanceTenant(request, body?.companyId || null);
  if (!auth.authorized) return auth.response;
  const companyId = context.companyId || auth.companyId;

  const { name, fileUrl, mimeType, fileSize, mediaAssetId } = body;

  if (!name || (!mediaAssetId && !fileUrl)) {
    return formatResponse(false, null, "Document name and fileUrl or mediaAssetId are required", 400);
  }

  let resolvedAssetId = mediaAssetId;

  if (!resolvedAssetId) {
    const isImage = typeof mimeType === "string" && mimeType.startsWith("image/");
    const asset = await prisma.mediaAsset.create({
      data: {
        ownerId: auth.userId,
        companyId,
        type: isImage ? "IMAGE" : "DOCUMENT",
        source: "UPLOAD",
        status: "READY",
        originalName: String(name).trim(),
        mimeType: mimeType || "application/octet-stream",
        size: typeof fileSize === "number" ? fileSize : Number(fileSize) || 0,
        url: String(fileUrl),
        visibility: "PRIVATE",
        applicationModule: "finance-legal",
      },
      select: { id: true },
    });
    resolvedAssetId = asset.id;
  }

  const newDocument = await prisma.document.create({
    data: {
      name: String(name).trim(),
      mediaAssetId: resolvedAssetId,
      uploaderId: auth.userId,
      companyId,
    },
    include: {
      mediaAsset: {
        select: { id: true, url: true, mimeType: true, size: true, visibility: true },
      },
      uploader: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  try {
    await prisma.auditLog.create({
      data: {
        action: "DOCUMENT_UPLOADED",
        userId: auth.userId,
        details: JSON.stringify({
          companyId,
          documentId: newDocument.id,
          name: newDocument.name,
        }),
      },
    });
  } catch (e) {}

  try {
    await cacheDel(`tenant:${companyId}:documents:*`);
    await cacheDel(`admin:documents:*`);
  } catch (e) {}

  return formatResponse(true, { data: mapDocumentResponse(newDocument) }, null, 201);
}

export const GET = withApiHandler(getDocuments, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { mediaAssetId: "mediaAsset", documentId: "document" },
});
export const POST = withApiHandler(createDocument, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { mediaAssetId: "mediaAsset", documentId: "document" },
});
