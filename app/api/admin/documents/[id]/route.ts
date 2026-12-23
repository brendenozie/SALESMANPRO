import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
  user?: any;
}

async function getDocument(_request: Request, context: RouteContext) {
  const params = await Promise.resolve(context.params);
  const id = params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid document ID", 400);
  }

  const document = await prisma.document.findUnique({
    where: { id },
    include: {
      mediaAsset: {
        select: { id: true, url: true, mimeType: true, size: true, visibility: true },
      },
      uploader: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  if (!document) {
    return formatResponse(false, null, "Document not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, document.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  return formatResponse(
    true,
    {
      data: {
        ...document,
        fileUrl: `/api/admin/documents/${document.id}/download?mode=view`,
        viewUrl: `/api/admin/documents/${document.id}/download?mode=view`,
        downloadUrl: `/api/admin/documents/${document.id}/download?mode=download`,
        mimeType: document.mediaAsset?.mimeType || "application/octet-stream",
        fileSize: document.mediaAsset?.size || 0,
      },
    },
    null,
    200
  );
}

async function updateDocument(request: Request, context: RouteContext) {
  const params = await Promise.resolve(context.params);
  const id = params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid document ID", 400);
  }

  const existing = await prisma.document.findUnique({
    where: { id },
    select: { id: true, companyId: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Document not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, existing.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const updatedDocument = await prisma.document.update({
    where: { id },
    data: {
      ...(body.name && { name: String(body.name).trim() }),
    },
    include: {
      mediaAsset: {
        select: { id: true, url: true, mimeType: true, size: true, visibility: true },
      },
    },
  });

  try {
    await cacheDel(`tenant:${existing.companyId}:documents:*`);
    await cacheDel(`admin:documents:*`);
  } catch (e) { }

  return formatResponse(true, { data: updatedDocument }, null, 200);
}

async function deleteDocument(_request: Request, context: RouteContext) {
  const params = await Promise.resolve(context.params);
  const id = params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid document ID", 400);
  }

  const existing = await prisma.document.findUnique({
    where: { id },
    select: { id: true, companyId: true, name: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Document not found", 404);
  }

  const tenantScope = await resolveAuthorizedCompany(context.user, existing.companyId);
  if (!tenantScope.authorized) {
    return formatResponse(
      false,
      null,
      tenantScope.error || "Forbidden: Tenant isolation check failed",
      tenantScope.status || 403
    );
  }

  await prisma.document.delete({ where: { id } });

  try {
    if (context.user?.id) {
      await prisma.auditLog.create({
        data: {
          action: "DOCUMENT_DELETED",
          userId: context.user.id,
          details: JSON.stringify({
            companyId: existing.companyId,
            documentId: existing.id,
            name: existing.name,
          }),
        },
      });
    }
  } catch (e) { }

  try {
    await cacheDel(`tenant:${existing.companyId}:documents:*`);
    await cacheDel(`admin:documents:*`);
  } catch (e) { }

  return formatResponse(true, null, "Document deleted successfully", 200);
}

export const GET = withApiHandler(getDocument, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { id: "document", documentId: "document" },
});
export const PUT = withApiHandler(updateDocument, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { id: "document", documentId: "document" },
});
export const DELETE = withApiHandler(deleteDocument, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.transactions"], companyRecords: { id: "document", documentId: "document" },
});
