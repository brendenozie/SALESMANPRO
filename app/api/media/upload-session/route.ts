/**
 * app/api/media/upload-session/route.ts
 *
 * Centralized direct-to-storage upload authorization gateway.
 * Verifies tenant authorization, enforces MIME whitelist and size limits,
 * registers a PENDING MediaAsset, and issues a short-lived signed S3 PUT URL.
 */

import { NextResponse, NextRequest } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { createUploadSession, MediaCategory } from "@/lib/media/centralMediaService";

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));

    const {
      filename,
      type = "image",
      contentType = "image/jpeg",
      fileSize,
      companyId: explicitCompanyId,
      metadata = {},
    } = body;

    if (!filename) {
      return NextResponse.json(
        { success: false, error: "Missing required parameter 'filename'" },
        { status: 400 }
      );
    }

    // Tenant resolution & authorization guard
    const authRes = await resolveAuthorizedCompany(auth.user as any, explicitCompanyId);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 }
      );
    }
    const companyId = authRes.companyId;
    const userId = auth.user.id || null;

    const category: MediaCategory = type.startsWith("video")
      ? "video"
      : type === "book"
      ? "book"
      : type === "document"
      ? "document"
      : "image";

    const session = await createUploadSession({
      userId,
      companyId,
      filename,
      category,
      contentType,
      fileSize: fileSize ? Number(fileSize) : undefined,
      metadata,
    });

    return NextResponse.json({
      success: true,
      ...session,
    });
  } catch (err: any) {
    console.error("[MEDIA_UPLOAD_SESSION_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to initialize upload session" },
      { status: 400 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const filename = searchParams.get("filename") || "";
    const type = searchParams.get("type") || "image";
    const contentType = searchParams.get("contentType") || "image/jpeg";
    const fileSizeStr = searchParams.get("fileSize");
    const explicitCompanyId = searchParams.get("companyId") || undefined;
    const fileSize = fileSizeStr ? parseInt(fileSizeStr, 10) : undefined;

    if (!filename) {
      return NextResponse.json(
        { success: false, error: "Missing required parameter 'filename'" },
        { status: 400 }
      );
    }

    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    const authRes = await resolveAuthorizedCompany(auth.user as any, explicitCompanyId);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 }
      );
    }
    const companyId = authRes.companyId;
    const userId = auth.user.id || null;

    const category: MediaCategory = type.startsWith("video")
      ? "video"
      : type === "book"
      ? "book"
      : type === "document"
      ? "document"
      : "image";

    const session = await createUploadSession({
      userId,
      companyId,
      filename,
      category,
      contentType,
      fileSize,
      metadata: { sourceGateway: "/api/media/upload-session (GET)" },
    });

    return NextResponse.json({
      success: true,
      ...session,
    });
  } catch (err: any) {
    console.error("[MEDIA_UPLOAD_SESSION_GET_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to initialize upload session" },
      { status: 400 }
    );
  }
}
