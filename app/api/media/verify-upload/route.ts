/**
 * app/api/media/verify-upload/route.ts
 *
 * Direct Object Storage Verification Gateway.
 * Validates uploaded object directly against S3 (HeadObject), ensures tenant boundaries,
 * triggers responsive WebP generation, and transitions MediaAsset to READY status.
 */

import { NextResponse, NextRequest } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { verifyAndProcessUpload } from "@/lib/media/centralMediaService";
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
      mediaId,
      companyId: explicitCompanyId,
      processVariants = true,
    } = body;

    if (!mediaId) {
      return NextResponse.json(
        { success: false, error: "Missing required parameter 'mediaId'" },
        { status: 400 }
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

    const result = await verifyAndProcessUpload({
      mediaId,
      companyId,
      userId,
      processVariants: Boolean(processVariants),
    });

    return NextResponse.json({
      success: true,
      media: result.media,
      variants: result.variants,
    });
  } catch (err: any) {
    console.error("[MEDIA_VERIFY_UPLOAD_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to verify media upload" },
      { status: 400 }
    );
  }
}
