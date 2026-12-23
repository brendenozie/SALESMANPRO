import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";
import { getMediaS3Client } from "@/lib/media-optimizer";

const SIGNED_URL_TTL_SECONDS = 120;

interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
  user?: any;
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
}

async function downloadDocument(request: Request, context: RouteContext) {
  const params = await Promise.resolve(context.params);
  const id = params?.id;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid document ID", 400);
  }

  const document = await prisma.document.findUnique({
    where: { id },
    include: {
      mediaAsset: {
        select: {
          id: true,
          url: true,
          mimeType: true,
          storageBucket: true,
          storageKey: true,
          visibility: true,
        },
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

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") === "download" ? "download" : "view";
  const format = searchParams.get("format");

  const safeName = sanitizeFilename(document.name || "document");
  const disposition = mode === "download" ? `attachment; filename="${safeName}"` : `inline; filename="${safeName}"`;

  let signedUrl = document.mediaAsset?.url || "";
  const storageKey = document.mediaAsset?.storageKey;
  const bucket =
    document.mediaAsset?.storageBucket ||
    process.env.AWS_S3_BUCKET ||
    process.env.AWS_BUCKET_NAME;

  if (storageKey && bucket) {
    const s3 = getMediaS3Client();
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      ResponseContentDisposition: disposition,
      ...(document.mediaAsset?.mimeType && { ResponseContentType: document.mediaAsset.mimeType }),
    });
    signedUrl = await getSignedUrl(s3, command, { expiresIn: SIGNED_URL_TTL_SECONDS });
  } else if (!signedUrl || !/^https?:\/\//i.test(signedUrl)) {
    return formatResponse(false, null, "Document file URL is unavailable", 404);
  }

  try {
    await prisma.auditLog.create({
      data: {
        action: mode === "download" ? "DOCUMENT_DOWNLOADED" : "DOCUMENT_VIEWED",
        userId: context.user?.id,
        details: JSON.stringify({
          companyId: document.companyId,
          documentId: document.id,
          documentName: document.name,
          signed: Boolean(storageKey && bucket),
        }),
      },
    });
  } catch (e) {}

  if (format === "json") {
    return NextResponse.json(
      {
        success: true,
        data: {
          url: signedUrl,
          expiresInSeconds: SIGNED_URL_TTL_SECONDS,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.redirect(signedUrl, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
}

export const GET = withApiHandler(downloadDocument, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { id: "document", documentId: "document" },
});
