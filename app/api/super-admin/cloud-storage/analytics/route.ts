/**
 * app/api/super-admin/cloud-storage/analytics/route.ts
 *
 * Real AWS S3 Storage Analytics, Duplicate Detection, Orphan Diagnostics,
 * Cost Estimation, and Retention Policy Management API.
 * Strictly restricted to SUPER_ADMIN and GHUBA_ADMIN.
 */

import { NextResponse } from "next/server";
import { requireCloudStorageAdmin, CloudStorageAuthError } from "@/lib/auth/cloudStorageAuth";
import {
  getCloudStorageAnalyticsAndHealth,
  getOrCreateStoragePolicy,
  recordCloudAssetAudit,
} from "@/lib/media/cloudAssetManagerService";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

      export const GET = withApiHandler(
        async (req) => {
          try {
            await requireCloudStorageAdmin(req as any);
            const analytics = await getCloudStorageAnalyticsAndHealth();
            return NextResponse.json({
              success: true,
              data: analytics,
            });
          } catch (err: any) {
            if (err instanceof CloudStorageAuthError) {
    const authErrorMsg = err.message || "Unauthorized";
    return NextResponse.json(
      { success: false, error: authErrorMsg, code: err.code },
                { status: err.statusCode }
              );
            }
            console.error("[CLOUD_STORAGE_ANALYTICS_GET_ERROR]", err);
            return NextResponse.json(
        { success: false, error: "Failed to compute storage analytics" },
              { status: 500 }
            );
          }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN"] }
);

      export const PATCH = withApiHandler(
        async (req) => {
          try {
            const admin = await requireCloudStorageAdmin(req as any);
            const raw_body = await req.json().catch(() => ({}));
            const parsed_body = requestPayloadSchema.safeParse(raw_body);
            if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
            const body = parsed_body.data as any;

            const existing = await getOrCreateStoragePolicy();

            const updated = await prisma.cloudStoragePolicy.upsert({
              where: { key: "GLOBAL_STORAGE_POLICY" },
              update: {
                recycleBinRetentionDays:
                  body.recycleBinRetentionDays !== undefined
                    ? Math.max(1, Math.min(365, Number(body.recycleBinRetentionDays)))
                    : existing.recycleBinRetentionDays,
                blockActiveReferenceDelete:
                  body.blockActiveReferenceDelete !== undefined
                    ? Boolean(body.blockActiveReferenceDelete)
                    : existing.blockActiveReferenceDelete,
                requireReasonForDelete:
                  body.requireReasonForDelete !== undefined
                    ? Boolean(body.requireReasonForDelete)
                    : existing.requireReasonForDelete,
                requireReasonForReplace:
                  body.requireReasonForReplace !== undefined
                    ? Boolean(body.requireReasonForReplace)
                    : existing.requireReasonForReplace,
                presignedUrlExpirySeconds:
                  body.presignedUrlExpirySeconds !== undefined
                    ? Math.max(60, Math.min(86400, Number(body.presignedUrlExpirySeconds)))
                    : existing.presignedUrlExpirySeconds,
                maxUploadSizeMb:
                  body.maxUploadSizeMb !== undefined
                    ? Math.max(5, Math.min(500, Number(body.maxUploadSizeMb)))
                    : existing.maxUploadSizeMb,
                enableAutoQuarantineCopy:
                  body.enableAutoQuarantineCopy !== undefined
                    ? Boolean(body.enableAutoQuarantineCopy)
                    : existing.enableAutoQuarantineCopy,
                estimatedCostPerGbMonthUsd:
                  body.estimatedCostPerGbMonthUsd !== undefined
                    ? Math.max(0.001, Number(body.estimatedCostPerGbMonthUsd))
                    : existing.estimatedCostPerGbMonthUsd,
                updatedBy: /^[0-9a-fA-F]{24}$/.test(admin.id) ? admin.id : null,
                updatedByEmail: admin.email,
              },
              create: {
                key: "GLOBAL_STORAGE_POLICY",
                recycleBinRetentionDays: Number(body.recycleBinRetentionDays || 30),
                blockActiveReferenceDelete: body.blockActiveReferenceDelete !== false,
                requireReasonForDelete: body.requireReasonForDelete !== false,
                requireReasonForReplace: body.requireReasonForReplace !== false,
                presignedUrlExpirySeconds: Number(body.presignedUrlExpirySeconds || 300),
                maxUploadSizeMb: Number(body.maxUploadSizeMb || 100),
                enableAutoQuarantineCopy: body.enableAutoQuarantineCopy !== false,
                estimatedCostPerGbMonthUsd: Number(body.estimatedCostPerGbMonthUsd || 0.023),
                updatedBy: /^[0-9a-fA-F]{24}$/.test(admin.id) ? admin.id : null,
                updatedByEmail: admin.email,
              },
            });

            await recordCloudAssetAudit({
              admin,
              action: "POLICY_UPDATE",
              previousMetadata: existing,
              newMetadata: updated,
              reason: body.reason || "Updated Cloud Storage & Retention Policy",
            });

            return NextResponse.json({
              success: true,
              message: "Storage retention and security policies updated.",
              data: updated,
            });
          } catch (err: any) {
            if (err instanceof CloudStorageAuthError) {
    const authErrorMsg = err.message || "Unauthorized";
    return NextResponse.json(
      { success: false, error: authErrorMsg, code: err.code },
                { status: err.statusCode }
              );
            }
            return NextResponse.json(
              { success: false, error: "Failed to update storage policy" },
              { status: 400 }
            );
          }
},
    { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN"] }
);

