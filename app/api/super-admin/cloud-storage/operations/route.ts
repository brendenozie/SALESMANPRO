/**
 * app/api/super-admin/cloud-storage/operations/route.ts
 *
 * File Management & Destructive Operations Gateway for the AWS S3 Cloud Asset Manager.
 * Strictly restricted to SUPER_ADMIN and GHUBA_ADMIN with rate limiting & audit logging.
 *
 * Supported Actions:
 *  - DOWNLOAD_LINK / PREVIEW_LINK / SHARE_LINK: Generates short-lived presigned S3 URL
 *  - BATCH_DOWNLOAD_LINKS: Generates presigned download URLs for multiple selected assets
 *  - RENAME / MOVE / COPY: Executes real S3 CopyObject + DB reference migration + source cleanup
 *  - REPLACE: Multipart form or base64 upload replacing an asset while preserving all application references & saving rollback version
 *  - SOFT_DELETE / QUARANTINE: Checks all DB references, moves S3 object to `_quarantine/`, sets retention window
 *  - PERMANENT_DELETE: Double-checks references, removes S3 objects & variants permanently, records audit trail
 *  - RESTORE: Restores quarantined Recycle Bin assets back to active S3 keys and READY state
 *  - CDN_INVALIDATE: Purges Redis & CDN edge caches for specified keys
 *  - TOGGLE_VISIBILITY: Switches asset visibility between PUBLIC and PRIVATE
 */

import { NextResponse } from "next/server";
import { requireCloudStorageAdmin, CloudStorageAuthError } from "@/lib/auth/cloudStorageAuth";
import {
  generateAssetAccessLink,
  renameOrMoveCloudAsset,
  replaceCloudAsset,
  deleteCloudAssetsSafe,
  restoreQuarantinedCloudAssets,
  invalidateAssetCaches,
  recordCloudAssetAudit,
} from "@/lib/media/cloudAssetManagerService";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

function handleError(err: any) {
  if (err instanceof CloudStorageAuthError) {
    const authErrorMsg = err.message || "Unauthorized";
    return NextResponse.json(
      { success: false, error: authErrorMsg, code: err.code },
      { status: err.statusCode }
    );
  }
  console.error("[CLOUD_STORAGE_OPERATIONS_ERROR]", err);
  return NextResponse.json(
    { success: false, error: "Operation failed" },
    { status: 400 }
  );
}

    export const POST = withApiHandler(
      async (req, context: any) => {
        const companyId = context.companyId || context.user?.companyId;
        try {
          const contentType = req.headers.get("content-type") || "";

            // Handle multipart/form-data for REPLACE action
            if (contentType.includes("multipart/form-data")) {
              const admin = await requireCloudStorageAdmin(req as any, { isDestructive: true });
              const formData = await req.formData();
              const file = formData.get("file") as File | null;
              const mediaAssetId = String(formData.get("mediaAssetId") || "");
              const reason = String(formData.get("reason") || "Administrative file replacement");

              if (!file || !mediaAssetId) {
                return NextResponse.json(
                  { success: false, error: "Both 'file' and 'mediaAssetId' are required for asset replacement." },
                  { status: 400 }
                );
              }

              const arrayBuf = await file.arrayBuffer();
              const buffer = Buffer.from(arrayBuf);

              const replaceRes = await replaceCloudAsset({
                admin,
                mediaAssetId,
                fileBuffer: buffer,
                filename: file.name || "replacement.webp",
                mimeType: file.type || "image/webp",
                reason,
              });

              return NextResponse.json({
                success: true,
                message: `Replaced asset and updated ${replaceRes.migratedEntities} database reference(s).`,
                data: replaceRes,
              });
            }

            const raw_body = await req.json().catch(() => ({}));
            const parsed_body = requestPayloadSchema.safeParse(raw_body);
            if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
            const body = parsed_body.data as any;
            const action = String(body.action || "").toUpperCase();

            const isDestructiveAction = [
              "SOFT_DELETE",
              "PERMANENT_DELETE",
              "RENAME",
              "MOVE",
              "REPLACE",
            ].includes(action);

            const admin = await requireCloudStorageAdmin(req as any, { isDestructive: isDestructiveAction });

            switch (action) {
              case "DOWNLOAD_LINK":
              case "PREVIEW_LINK":
              case "SHARE_LINK": {
                const mode =
                  action === "DOWNLOAD_LINK"
                    ? "DOWNLOAD"
                    : action === "SHARE_LINK"
                      ? "SHARE"
                      : "PREVIEW";
                const linkData = await generateAssetAccessLink({
                  admin,
                  mediaAssetId: body.mediaAssetId,
                  storageKey: body.storageKey,
                  bucketName: body.bucket,
                  mode,
                  expiresInSeconds: body.expiresInSeconds ? Number(body.expiresInSeconds) : undefined,
                });
                return NextResponse.json({ success: true, data: linkData });
              }

              case "BATCH_DOWNLOAD_LINKS": {
                const items: { mediaAssetId?: string; storageKey?: string; bucket?: string }[] =
                  body.items || [];
                if (!Array.isArray(items) || items.length === 0) {
                  return NextResponse.json(
                    { success: false, error: "Provide a non-empty 'items' array for batch download." },
                    { status: 400 }
                  );
                }
                const links = [];
                for (const it of items.slice(0, 50)) {
                  try {
                    const l = await generateAssetAccessLink({
                      admin,
                      mediaAssetId: it.mediaAssetId,
                      storageKey: it.storageKey,
                      bucketName: it.bucket,
                      mode: "DOWNLOAD",
                    });
                    links.push(l);
                  } catch {
                    // Skip invalid item
                  }
                }
                return NextResponse.json({ success: true, data: { links } });
              }

              case "RENAME":
              case "MOVE":
              case "COPY": {
                const res = await renameOrMoveCloudAsset({
                  admin,
                  mediaAssetId: body.mediaAssetId,
                  sourceKey: body.sourceKey,
                  bucketName: body.bucket,
                  newFilename: body.newFilename,
                  destinationPrefix: body.destinationPrefix,
                  operation: action as "RENAME" | "MOVE" | "COPY",
                  migrateReferences: body.migrateReferences !== false,
                  reason: body.reason || `Admin ${action.toLowerCase()} operation`,
                });
                return NextResponse.json({
                  success: true,
                  message: `${action} completed on S3 (${res.newKey}). Migrated ${res.migratedReferences} reference(s).`,
                  data: res,
                });
              }

              case "SOFT_DELETE":
              case "PERMANENT_DELETE": {
                const delRes = await deleteCloudAssetsSafe({
                  admin,
                  assetIds: body.assetIds || (body.mediaAssetId ? [body.mediaAssetId] : []),
                  storageKeys: body.storageKeys || (body.storageKey ? [body.storageKey] : []),
                  bucketName: body.bucket,
                  mode: action as "SOFT_DELETE" | "PERMANENT_DELETE",
                  forceOverrideActiveReferences: Boolean(body.forceOverrideActiveReferences),
                  reason: body.reason || "",
                });
                return NextResponse.json({
                  success: delRes.blockedCount === 0 && delRes.failedCount === 0,
                  data: delRes,
                });
              }

              case "RESTORE": {
                const restRes = await restoreQuarantinedCloudAssets({
                  admin,
                  assetIds: body.assetIds || (body.mediaAssetId ? [body.mediaAssetId] : []),
                  reason: body.reason || "Restored from Recycle Bin",
                });
                return NextResponse.json({
                  success: true,
                  message: `Restored ${restRes.restoredCount} asset(s) from quarantine.`,
                  data: restRes,
                });
              }

              case "CDN_INVALIDATE": {
                const invRes = await invalidateAssetCaches({
                  admin,
                  storageKeys: body.storageKeys || [],
                  companyIds: body.companyIds || [],
                  reason: body.reason || "Manual CDN invalidation",
                });
                return NextResponse.json({
                  success: true,
                  message: invRes.strategy,
                  data: invRes,
                });
              }

              case "TOGGLE_VISIBILITY": {
                const { mediaAssetId, visibility } = body;
                if (!mediaAssetId || !["PUBLIC", "PRIVATE"].includes(visibility)) {
                  return NextResponse.json(
                    { success: false, error: "Valid mediaAssetId and visibility (PUBLIC | PRIVATE) required." },
                    { status: 400 }
                  );
                }
                const existing = await prisma.mediaAsset.findUnique({ where: { id: mediaAssetId } });
                if (!existing) {
                  return NextResponse.json({ success: false, error: "Asset not found." }, { status: 404 });
                }
                const updated = await (prisma.mediaAsset as any).update({
                  where: { id: mediaAssetId },
                  data: { visibility },
                });
                await recordCloudAssetAudit({
                  admin,
                  action: visibility === "PRIVATE" ? "REVOKE_LINK" : "GENERATE_LINK",
                  mediaAssetId,
                  storageBucket: existing.storageBucket,
                  storageKey: existing.storageKey,
                  companyId: existing.companyId,
                  previousMetadata: { visibility: existing.visibility },
                  newMetadata: { visibility },
                  reason: body.reason || `Changed access classification to ${visibility}`,
                });
                return NextResponse.json({
                  success: true,
                  message: `Asset visibility updated to ${visibility}.`,
                  data: updated,
                });
              }

              default:
                return NextResponse.json(
                  { success: false, error: `Unknown operation action: '${action}'` },
                  { status: 400 }
                );
            }
          } catch (err: any) {
            return handleError(err);
          }
},
      { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN"] }
    );

