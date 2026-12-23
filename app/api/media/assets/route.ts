/**
 * app/api/media/assets/route.ts
 *
 * Store Media Library API.
 * Provides tenant-isolated listing, filtering, search, and reference-aware deletion
 * for the Central Media Manager and storefront media consumers.
 */

import { NextResponse, NextRequest } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import { getStoreMediaLibrary, deleteMediaAsset } from "@/lib/media/centralMediaService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
import { isUnset } from "@/lib/isUnset";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";
export async function GET(req: NextRequest) {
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

    const { searchParams } = new URL(req.url);

    const explicitCompanyId = searchParams.get("companyId");
    const type = (searchParams.get("type") || undefined) as any;
    const search = searchParams.get("search") || undefined;
    const status = searchParams.get("status") || "READY";
    const cursor = searchParams.get("cursor") || undefined;
    const limit = clampLimit(searchParams.get("limit"), 30, 100);

    const authRes = await resolveStaffCompany(auth.user as any, explicitCompanyId);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 }
      );
    }
    const companyId = authRes.companyId;

    const result = await getStoreMediaLibrary({
      companyId,
      type,
      search,
      status,
      cursor,
      limit,
    });

    return NextResponse.json({
      ...result,
      success: true,
    });
  } catch (err: any) {
    console.error("[MEDIA_ASSETS_GET_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve store media" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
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

    const { searchParams } = new URL(req.url);
    const mediaId = searchParams.get("id");
    const explicitCompanyId = searchParams.get("companyId");
    const force = searchParams.get("force") === "true";

    if (!mediaId) {
      return NextResponse.json(
        { success: false, error: "Missing required query parameter 'id'" },
        { status: 400 }
      );
    }

    const authRes = await resolveStaffCompany(auth.user as any, explicitCompanyId, ["cms.publish", "marketing.manage", "products.edit", "products.publish", "services.manage", "property.manage", "school.manage", "restaurant.manage", "settings.company", "settings.store"]);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 }
      );
    }
    const companyId = authRes.companyId;

    const result = await deleteMediaAsset(mediaId, companyId, { force });

    return NextResponse.json({
      ...result,
      success: true,
    });
  } catch (err: any) {
    console.error("[MEDIA_ASSETS_DELETE_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to delete media asset" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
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

    const body = await req.json().catch(() => ({}));
    const { id, companyId: explicitCompanyId, approvalStatus, status } = body || {};
    if (!id) {
      return NextResponse.json({ success: false, error: "Asset id is required" }, { status: 400 });
    }

    const authRes = await resolveStaffCompany(auth.user as any, explicitCompanyId, ["cms.publish", "marketing.manage", "products.edit", "products.publish", "services.manage", "property.manage", "school.manage", "restaurant.manage", "settings.company", "settings.store"]);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 }
      );
    }
    const companyId = authRes.companyId;
    const prisma = (await import("@/server/db/prismadb")).default;

    const existing = await prisma.mediaAsset.findFirst({
      where: { id, companyId, AND: isUnset("deletedAt") },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Asset not found" }, { status: 404 });
    }

    const data: Record<string, any> = {};
    if (approvalStatus === "APPROVED" || approvalStatus === "REJECTED" || approvalStatus === "PENDING") {
      data.approvalStatus = approvalStatus;
    }
    if (status === "READY" || status === "ARCHIVED") {
      data.status = status;
      if (status === "READY") data.processingError = null;
    }

    const updated = await prisma.mediaAsset.update({
      where: { id: existing.id },
      data,
    });

    return NextResponse.json({ success: true, asset: updated });
  } catch (err: any) {
    console.error("[MEDIA_ASSETS_PATCH_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to update media asset" },
      { status: 500 }
    );
  }
}
