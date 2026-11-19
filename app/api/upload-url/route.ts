/**
 * app/api/upload-url/route.ts
 *
 * @deprecated This endpoint is redundant and superseded by the Unified Media Management System:
 * - Server: /api/media/upload-session (app/api/media/upload-session/route.ts & lib/media/centralMediaService.ts)
 * - Client: lib/media/unifiedUploadEngine.ts & lib/media/uploadClient.ts
 *
 * All requests to /api/upload-url are transparently routed through centralMediaService.createUploadSession
 * to guarantee identical tenant isolation, security sanitization, and Edge Cache Invalidation policies.
 */

import { NextResponse, NextRequest } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import {
  createUploadSession,
  sanitizeMediaFilename,
  MEDIA_RULES,
  MediaCategory,
} from "@/lib/media/centralMediaService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
// Re-export for backward compatibility with existing tests and scripts
export const sanitizeFilename = sanitizeMediaFilename;
export { MEDIA_RULES };

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  console.warn(
    "[DEPRECATION_WARNING] Request to legacy /api/upload-url forwarded to centralMediaService.createUploadSession."
  );

  let body: any = {};
  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    body = parsed_body.data as any;
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const {
    filename,
    type = "image",
    contentType = "image/jpeg",
    fileSize,
    companyId: explicitCompanyId,
    metadata = {},
  } = body;

  if (!filename) {
    return NextResponse.json({ success: false, error: "Missing filename" }, { status: 400 });
  }

  const category: MediaCategory = type.startsWith("video")
    ? "video"
    : type === "book"
    ? "book"
    : type === "document"
    ? "document"
    : "image";

  const rule = MEDIA_RULES[category];
  if (!rule) {
    return NextResponse.json({ success: false, error: `Unsupported media type: ${type}` }, { status: 400 });
  }

  if (category === "document" && (!fileSize || !Number.isFinite(fileSize) || fileSize <= 0)) {
    return NextResponse.json({ success: false, error: "File size is required for document uploads" }, { status: 400 });
  }

  if (fileSize && fileSize > rule.maxSizeBytes) {
    return NextResponse.json(
      {
        success: false,
        error: `File size exceeds limit of ${Math.round(rule.maxSizeBytes / (1024 * 1024))}MB for ${category}`,
        maxSizeBytes: rule.maxSizeBytes,
      },
      { status: 413 }
    );
  }

  const auth = await verifyAuth(req);
  let companyScope = "public";
  let userId: string | null = null;

  if (auth.success && auth.user) {
    userId = auth.user.id || null;
    companyScope = (auth.user.companyId || explicitCompanyId || auth.user.id || "seller").toString();
  } else if (category === "document") {
    return NextResponse.json({ success: false, error: "Please sign in to upload verification documents" }, { status: 401 });
  } else if (explicitCompanyId) {
    companyScope = explicitCompanyId.replace(/[^a-zA-Z0-9_-]/g, "");
  }

  try {
    const session = await createUploadSession({
      userId,
      companyId: companyScope,
      filename,
      category,
      contentType,
      fileSize: fileSize ? Number(fileSize) : undefined,
      metadata: {
        ...metadata,
        sourceGateway: "/api/upload-url (forwarded)",
      },
    });

    return NextResponse.json({
      success: true,
      mediaId: session.mediaId,
      uploadUrl: session.uploadUrl,
      publicUrl: session.publicUrl,
      cdnUrl: session.cdnUrl,
      key: session.storageKey,
      storageKey: session.storageKey,
      contentType: session.contentType,
      maxSizeBytes: session.maxSizeBytes,
      expiresInSeconds: session.expiresInSeconds,
    });
  } catch (err: any) {
    console.error("[LEGACY_UPLOAD_URL_FORWARD_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to initialize upload session" },
      { status: 400 }
    );
  }
}

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  console.warn(
    "[DEPRECATION_WARNING] GET request to legacy /api/upload-url forwarded to centralMediaService.createUploadSession."
  );

  try {
    const { searchParams } = new URL(req.url);
    const filename = searchParams.get("filename") || "";
    const type = searchParams.get("type") || "image";
    const contentType = searchParams.get("contentType") || "image/jpeg";
    const fileSizeStr = searchParams.get("fileSize");
    const explicitCompanyId = searchParams.get("companyId") || undefined;
    const fileSize = fileSizeStr ? parseInt(fileSizeStr, 10) : undefined;

    if (!filename) {
      return NextResponse.json({ success: false, error: "Missing filename parameter" }, { status: 400 });
    }

    const category: MediaCategory = type.startsWith("video")
      ? "video"
      : type === "book"
      ? "book"
      : type === "document"
      ? "document"
      : "image";

    const rule = MEDIA_RULES[category];
    if (!rule) {
      return NextResponse.json({ success: false, error: `Unsupported media type: ${type}` }, { status: 400 });
    }

    if (category === "document" && (!fileSize || !Number.isFinite(fileSize) || fileSize <= 0)) {
      return NextResponse.json({ success: false, error: "File size is required for document uploads" }, { status: 400 });
    }

    if (fileSize && fileSize > rule.maxSizeBytes) {
      return NextResponse.json(
        {
          success: false,
          error: `File size exceeds limit of ${Math.round(rule.maxSizeBytes / (1024 * 1024))}MB for ${category}`,
          maxSizeBytes: rule.maxSizeBytes,
        },
        { status: 413 }
      );
    }

    const auth = await verifyAuth(req);
    let companyScope = "public";
    let userId: string | null = null;

    if (auth.success && auth.user) {
      userId = auth.user.id || null;
      companyScope = (auth.user.companyId || explicitCompanyId || auth.user.id || "seller").toString();
    } else if (category === "document") {
      return NextResponse.json({ success: false, error: "Please sign in to upload verification documents" }, { status: 401 });
    } else if (explicitCompanyId) {
      companyScope = explicitCompanyId.replace(/[^a-zA-Z0-9_-]/g, "");
    }

    const session = await createUploadSession({
      userId,
      companyId: companyScope,
      filename,
      category,
      contentType,
      fileSize: fileSize ? Number(fileSize) : undefined,
      metadata: {
        sourceGateway: "/api/upload-url (GET forwarded)",
      },
    });

    return NextResponse.json({
      success: true,
      mediaId: session.mediaId,
      uploadUrl: session.uploadUrl,
      publicUrl: session.publicUrl,
      cdnUrl: session.cdnUrl,
      key: session.storageKey,
      storageKey: session.storageKey,
      contentType: session.contentType,
      maxSizeBytes: session.maxSizeBytes,
      expiresInSeconds: session.expiresInSeconds,
    });
  } catch (err: any) {
    console.error("[LEGACY_UPLOAD_URL_GET_FORWARD_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to initialize upload session" },
      { status: 400 }
    );
  }
}
