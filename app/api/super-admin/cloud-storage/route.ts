/**
 * app/api/super-admin/cloud-storage/route.ts
 *
 * Main Centralized AWS S3 Cloud Asset Manager API Gateway.
 * Strictly restricted to SUPER_ADMIN and GHUBA_ADMIN.
 *
 * GET:
 *  - mode="registry" (default): Paginated, filtered, sorted asset registry query
 *  - mode="s3-browse": Live S3 bucket & prefix browser (`ListObjectsV2Command` with Delimiter="/")
 *  - mode="inspect": Deep metadata + live S3 HeadObject + real-time cross-module DB reference inspection for a single asset
 *  - mode="buckets": Returns all configured S3 buckets and tenant list for filter dropdowns
 *
 * POST:
 *  - action="sync": Runs bidirectional S3 <-> Database synchronization & historical asset indexer
 *  - action="upload-session": Creates an admin direct-to-S3 presigned upload session for any bucket/prefix/tenant
 */

import { NextResponse } from "next/server";
import { requireCloudStorageAdmin, CloudStorageAuthError } from "@/lib/auth/cloudStorageAuth";
import {
  queryCloudAssetRegistry,
  browseS3PrefixLive,
  getConfiguredS3Buckets,
  resolveBucketClient,
  synchronizeAndIndexCloudAssets,
  recordCloudAssetAudit,
} from "@/lib/media/cloudAssetManagerService";
import { inspectLiveAssetReferences } from "@/lib/media/cloudAssetReferenceEngine";
import { createUploadSession, MediaCategory } from "@/lib/media/centralMediaService";
import { HeadObjectCommand } from "@aws-sdk/client-s3";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { clampLimit } from "@/lib/api/pagination";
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
  console.error("[CLOUD_STORAGE_API_ERROR]", err);
  return NextResponse.json(
    { success: false, error: "Internal Cloud Storage Manager Error" },
    { status: 500 }
  );
}

    export const GET = withApiHandler(
      async (req) => {
        try {
          const admin = await requireCloudStorageAdmin(req as any);
          const { searchParams } = new URL(req.url);
          const mode = searchParams.get("mode") || "registry";

          if (mode === "buckets") {
            const buckets = getConfiguredS3Buckets().map((b) => ({
              id: b.id,
              name: b.name,
              label: b.label,
              region: b.region,
              purpose: b.purpose,
              cdnDomain: b.cdnDomain,
            }));

            const tenants = await prisma.company
              .findMany({
                where: { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] } as any,
                select: { id: true, name: true, slug: true, storeOrigin: true },
                orderBy: { name: "asc" },
                take: 300,
              })
              .catch(() => []);

            return NextResponse.json({
              success: true,
              admin: {
                id: admin.id,
                email: admin.email,
                name: admin.name,
                role: admin.effectiveRole,
              },
              data: {
                buckets,
                tenants,
              },
            });
          }

          if (mode === "s3-browse") {
            const bucketName = searchParams.get("bucket") || undefined;
            const prefix = searchParams.get("prefix") || "";
            const continuationToken = searchParams.get("continuationToken") || undefined;
            const maxKeys = searchParams.get("maxKeys")
              ? parseInt(searchParams.get("maxKeys")!, 10)
              : 60;

            const browseData = await browseS3PrefixLive({
              bucketName,
              prefix,
              continuationToken,
              maxKeys,
            });

            return NextResponse.json({
              success: true,
              data: browseData,
            });
          }

          if (mode === "inspect") {
            const id = searchParams.get("id");
            const storageKeyParam = searchParams.get("storageKey");
            const bucketParam = searchParams.get("bucket");

            let asset: any = null;
            if (id && /^[0-9a-fA-F]{24}$/.test(id)) {
              asset = await prisma.mediaAsset.findUnique({
                where: { id },
                include: {
                  company: { select: { id: true, name: true, slug: true, storeOrigin: true, logoUrl: true } },
                  owner: { select: { id: true, name: true, email: true, role: true } },
                  versions: { orderBy: { version: "desc" } },
                  jobs: { orderBy: { createdAt: "desc" }, take: 5 },
                },
              });
            } else if (storageKeyParam) {
              asset = await prisma.mediaAsset.findFirst({
                where: { storageKey: storageKeyParam },
                include: {
                  company: { select: { id: true, name: true, slug: true, storeOrigin: true, logoUrl: true } },
                  owner: { select: { id: true, name: true, email: true, role: true } },
                  versions: { orderBy: { version: "desc" } },
                  jobs: { orderBy: { createdAt: "desc" }, take: 5 },
                },
              });
            }

            const targetKey = asset?.storageKey || storageKeyParam;
            if (!targetKey) {
              return NextResponse.json(
                { success: false, error: "Asset ID or storageKey required for inspection." },
                { status: 400 }
              );
            }

            const bucketCfg = resolveBucketClient(asset?.storageBucket || bucketParam);

            // Perform live S3 HeadObject verification
            let s3Head: any = null;
            try {
              const hRes = await bucketCfg.s3.send(
                new HeadObjectCommand({
                  Bucket: bucketCfg.name,
                  Key: targetKey,
                })
              );
              s3Head = {
                existsInS3: true,
                contentLength: hRes.ContentLength,
                contentType: hRes.ContentType,
                eTag: hRes.ETag ? hRes.ETag.replace(/"/g, "") : null,
                lastModified: hRes.LastModified ? hRes.LastModified.toISOString() : null,
                cacheControl: hRes.CacheControl || null,
                versionId: hRes.VersionId || null,
                serverSideEncryption: hRes.ServerSideEncryption || null,
                storageClass: hRes.StorageClass || "STANDARD",
                metadata: hRes.Metadata || {},
              };
            } catch (err: any) {
              s3Head = {
                existsInS3: false,
                error: err.name === "NotFound" ? "Object not found in S3 bucket" : err.message,
              };
            }

            // Perform live cross-module database reference inspection
            const liveReferences = await inspectLiveAssetReferences({
              storageKey: targetKey,
              url: asset?.url || `https://${bucketCfg.cdnDomain}/${targetKey}`,
              variants: asset?.variants,
              mediaAssetId: asset?.id,
            });

            const auditHistory = await prisma.cloudAssetAuditLog
              .findMany({
                where: {
                  OR: [
                    ...(asset?.id ? [{ mediaAssetId: asset.id }] : []),
                    { storageKey: targetKey },
                  ],
                },
                orderBy: { createdAt: "desc" },
                take: 20,
              })
              .catch(() => []);

            return NextResponse.json({
              success: true,
              data: {
                asset,
                storageKey: targetKey,
                bucket: bucketCfg.name,
                cdnUrl: asset?.url || `https://${bucketCfg.cdnDomain}/${targetKey}`,
                s3LiveMetadata: s3Head,
                references: liveReferences,
                referenceCount: liveReferences.length,
                canSafelyDelete: liveReferences.length === 0,
                auditHistory,
              },
            });
          }

          // Default: mode === "registry"
          const result = await queryCloudAssetRegistry({
            bucket: searchParams.get("bucket") || undefined,
            prefix: searchParams.get("prefix") || undefined,
            search: searchParams.get("search") || undefined,
            type: searchParams.get("type") || undefined,
            category: searchParams.get("category") || undefined,
            applicationModule: searchParams.get("module") || undefined,
            status: searchParams.get("status") || undefined,
            companyId: searchParams.get("companyId") || undefined,
            tenantOrigin: searchParams.get("tenantOrigin") || undefined,
            ownerId: searchParams.get("ownerId") || undefined,
            visibility: searchParams.get("visibility") || undefined,
            onlyOrphans: searchParams.get("onlyOrphans") === "true",
            onlyDuplicates: searchParams.get("onlyDuplicates") === "true",
            recycleBin: searchParams.get("recycleBin") === "true",
            minSizeBytes: searchParams.get("minSize") ? Number(searchParams.get("minSize")) : undefined,
            maxSizeBytes: searchParams.get("maxSize") ? Number(searchParams.get("maxSize")) : undefined,
            dateFrom: searchParams.get("dateFrom") || undefined,
            dateTo: searchParams.get("dateTo") || undefined,
            sortBy: (searchParams.get("sortBy") as any) || "createdAt",
            sortOrder: (searchParams.get("sortOrder") as any) || "desc",
            page: searchParams.get("page") ? parseInt(searchParams.get("page")!, 10) : 1,
            limit: clampLimit(searchParams.get("limit"), 24, 100),
          });

          return NextResponse.json({
            success: true,
            adminRole: admin.effectiveRole,
            data: result,
          });
        } catch (err: any) {
          return handleError(err);
        }
},
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN"] }
);

      export const POST = withApiHandler(
        async (req, context: any) => {
          const companyId = context.companyId || context.user?.companyId;
          try {
            const admin = await requireCloudStorageAdmin(req as any);
            const raw_body = await req.json().catch(() => ({}));
            const parsed_body = requestPayloadSchema.safeParse(raw_body);
            if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
            const body = parsed_body.data as any;
            const { action } = body;

            if (action === "sync") {
              const syncResult = await synchronizeAndIndexCloudAssets({
                admin,
                bucketName: body.bucket,
                prefix: body.prefix,
                maxS3Objects: body.maxS3Objects ? Number(body.maxS3Objects) : 500,
              });

              return NextResponse.json({
                success: true,
                message: `Synchronized ${syncResult.s3ScannedCount} S3 objects and linked ${syncResult.referencesLinked} application references.`,
                data: syncResult,
              });
            }

            if (action === "upload-session") {
              const {
                filename,
                contentType = "image/jpeg",
                fileSize,
                category = "image",
                companyId = "platform",
                applicationModule = "GENERAL_MEDIA",
              } = body;

              if (!filename) {
                return NextResponse.json(
                  { success: false, error: "Filename is required to initialize upload session." },
                  { status: 400 }
                );
              }

              const validCat: MediaCategory =
                category === "video"
                  ? "video"
                  : category === "book"
                    ? "book"
                    : category === "document"
                      ? "document"
                      : "image";

              const session = await createUploadSession({
                userId: admin.id,
                companyId,
                filename,
                category: validCat,
                contentType,
                fileSize: fileSize ? Number(fileSize) : undefined,
                metadata: {
                  uploadedVia: "CLOUD_ASSET_MANAGER_CONSOLE",
                  adminActorEmail: admin.email,
                  adminRole: admin.effectiveRole,
                  applicationModule,
                },
              });

              await recordCloudAssetAudit({
                admin,
                action: "UPLOAD",
                mediaAssetId: session.mediaId,
                storageKey: session.storageKey,
                companyId: companyId !== "platform" ? companyId : null,
                newMetadata: {
                  filename,
                  contentType,
                  fileSize,
                  applicationModule,
                },
              });

              return NextResponse.json({
                success: true,
                data: session,
              });
            }

            return NextResponse.json(
              { success: false, error: `Unsupported POST action: '${action}'` },
              { status: 400 }
            );
          } catch (err: any) {
            return handleError(err);
          }
},
    { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN"] }
);

