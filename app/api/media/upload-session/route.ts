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
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = requestPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsed_body.data as any;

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
      { success: false, error: "Failed to initialize upload session" },
      { status: 400 }
    );
  }
}
