/**
 * app/api/admin/media/route.ts
 *
 * Tenant-scoped Admin Media Library endpoint for listing and soft-deleting MediaAsset records.
 */

import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getStoreMediaLibrary, deleteMediaAsset } from "@/lib/media/centralMediaService";

export const dynamic = "force-dynamic";

    export const GET = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const { searchParams } = new URL(req.url);

            const type = (searchParams.get("type") || undefined) as any;
            const search = searchParams.get("search") || undefined;
            const status = searchParams.get("status") || "READY";
            const cursor = searchParams.get("cursor") || undefined;
            const parsedLimit = searchParams.get("limit") ? parseInt(searchParams.get("limit")!, 10) : 30;
            const limit = Math.min(Math.max(1, Number.isFinite(parsedLimit) ? parsedLimit : 30), 100);

            const result = await getStoreMediaLibrary({
              companyId,
              type,
              search,
              status,
              cursor,
              limit,
            });

            return NextResponse.json({ ...result, success: true });
          } catch (err: any) {
            console.error("[ADMIN_MEDIA_GET_ERROR]", err);
            return NextResponse.json(
        { success: false, error: "Failed to retrieve media assets" },
              { status: 500 }
            );
          }
        },
        { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { mediaId: "mediaAsset" } }
);

    export const DELETE = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const { searchParams } = new URL(req.url);
          const mediaId = searchParams.get("id");
          const force = searchParams.get("force") === "true";

          if (!mediaId || !isValidObjectId(mediaId)) {
            return NextResponse.json(
              { success: false, error: "Valid query parameter 'id' is required" },
              { status: 400 }
            );
          }

          const result = await deleteMediaAsset(mediaId, companyId, { force });
          return NextResponse.json({ ...result, success: true });
        } catch (err: any) {
          console.error("[ADMIN_MEDIA_DELETE_ERROR]", err);
          return NextResponse.json(
            { success: false, error: "Failed to delete media asset" },
            { status: 400 }
          );
        }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish"], companyRecords: { mediaId: "mediaAsset" } }
);
