/**
 * app/api/admin/media/route.ts
 *
 * Tenant-scoped Admin Media Library endpoint for listing and soft-deleting MediaAsset records.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { getStoreMediaLibrary, deleteMediaAsset } from "@/lib/media/centralMediaService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!user) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const explicitCompanyId = searchParams.get("companyId") || undefined;
    const authRes = await resolveAuthorizedCompany(user, explicitCompanyId);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 }
      );
    }

    const type = (searchParams.get("type") || undefined) as any;
    const search = searchParams.get("search") || undefined;
    const status = searchParams.get("status") || "READY";
    const cursor = searchParams.get("cursor") || undefined;
    const limit = searchParams.get("limit") ? parseInt(searchParams.get("limit")!, 10) : 30;

    const result = await getStoreMediaLibrary({
      companyId: authRes.companyId,
      type,
      search,
      status,
      cursor,
      limit,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[ADMIN_MEDIA_GET_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to retrieve media assets" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!user) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const mediaId = searchParams.get("id");
    const explicitCompanyId = searchParams.get("companyId") || undefined;
    const force = searchParams.get("force") === "true";

    if (!mediaId) {
      return NextResponse.json(
        { success: false, error: "Missing required query parameter 'id'" },
        { status: 400 }
      );
    }

    const authRes = await resolveAuthorizedCompany(user, explicitCompanyId);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 }
      );
    }

    const result = await deleteMediaAsset(mediaId, authRes.companyId, { force });
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[ADMIN_MEDIA_DELETE_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete media asset" },
      { status: 400 }
    );
  }
}
