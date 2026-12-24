import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { evaluateMediaRights, MediaRightsMetadata } from "@/lib/media/rights";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isUnset } from "@/lib/isUnset";
import { clearMediaCaches } from "@/lib/media/adminService";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const assets = await prisma.mediaAsset.findMany({
    where: { companyId, AND: isUnset("deletedAt") },
    select: {
      id: true,
      originalName: true,
      type: true,
      approvalStatus: true,
      metadata: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const now = new Date();
  const formatted = assets.map((asset) => {
    const evalResult = evaluateMediaRights(asset.metadata, now);
    return {
      id: asset.id,
      name: asset.originalName || "Untitled Asset",
      type: asset.type,
      approvalStatus: asset.approvalStatus,
      rightsStatus: evalResult.status,
      allowed: evalResult.allowed,
      reason: evalResult.reason,
      rights: evalResult.rights,
      createdAt: asset.createdAt,
    };
  });

  return formatResponse(true, formatted, "Media rights fetched", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { mediaAssetId: "mediaAsset" } });

export const PUT = withApiHandler(async (request: Request, context: any) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { mediaAssetId, rights } = body as {
    mediaAssetId?: string;
    rights?: MediaRightsMetadata;
  };

  if (!mediaAssetId || !rights) {
    return formatResponse(false, null, "mediaAssetId and rights are required", 400);
  }

  const asset = await prisma.mediaAsset.findFirst({
    where: { id: mediaAssetId, companyId },
    select: { id: true, metadata: true, approvalStatus: true },
  });

  if (!asset) {
    return formatResponse(false, null, "Media asset not found for this store", 404);
  }

  const existingMetadata =
    asset.metadata && typeof asset.metadata === "object"
      ? (asset.metadata as Record<string, any>)
      : {};

  const nextRights: MediaRightsMetadata = {
    rightsHolder: rights.rightsHolder?.trim() || undefined,
    licenseType: rights.licenseType || "OWNED",
    territory: rights.territory?.trim() || "WORLDWIDE",
    startsAt: rights.startsAt || undefined,
    expiresAt: rights.expiresAt || undefined,
    takedownStatus: rights.takedownStatus || "NONE",
    takedownReason: rights.takedownReason?.trim() || undefined,
    updatedAt: new Date().toISOString(),
    updatedBy: context.user?.id || undefined,
  };

  const updated = await prisma.mediaAsset.update({
    where: { id: asset.id },
    data: {
      metadata: {
        ...existingMetadata,
        rights: { ...nextRights },
      },
      ...(nextRights.takedownStatus === "TAKEDOWN_ACTIVE"
        ? { approvalStatus: "REJECTED" }
        : {}),
      updatedAt: new Date(),
    },
    select: { id: true, metadata: true, approvalStatus: true },
  });
  await clearMediaCaches(companyId);

  return formatResponse(
    true,
    {
      id: updated.id,
      approvalStatus: updated.approvalStatus,
      evaluation: evaluateMediaRights(updated.metadata),
    },
    "Media rights updated",
    200
  );
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { mediaAssetId: "mediaAsset" } });
