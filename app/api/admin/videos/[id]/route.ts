import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { VideoStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/videos/:id
async function handleGET(request: Request, context: any) {
  try {
    const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
    const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    if (!id) return formatResponse(false, null, "Video ID is required", 400);

    const cacheKey = buildTenantCacheKey(id, "videos", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const companyId = context.companyId;
    const video = await prisma.video.findFirst({
      where: { id, companyId },
      include: { mediaAsset: true },
    });

    if (!video) {
      return formatResponse(false, null, "Video not found", 404);
    }

    const formatted = {
      id: video.id,
      title: video.title,
      description: video.description,
      url: video.mediaAsset?.url || "",
      thumbnailUrl: video.mediaAsset?.thumbnailUrl || "",
      duration: video.mediaAsset?.duration ? String(video.mediaAsset.duration) : "0",
      tags: video.tags,
      status: video.status,
      views: video.views,
      albumId: video.albumId,
      companyId: video.companyId,
    };

    try {
      await cacheSet(cacheKey, formatted, 60);
    } catch (e) {}

    return formatResponse(true, formatted, "Video fetched successfully", 200);
  } catch (error: any) {
    console.error("Error fetching video:", error);
    return formatResponse(false, null, "Failed to fetch video", 500);
  }
}

// PUT /api/admin/videos/:id
async function handlePUT(request: Request, context: any) {
  try {
    const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
    const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    if (!id) return formatResponse(false, null, "Video ID is required", 400);

    const companyId = context.companyId;
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { title, url, thumbnailUrl, description, duration, tags, status } = body;

    const existing = await prisma.video.findFirst({
      where: { id, companyId },
      include: { mediaAsset: true },
    });

    if (!existing) {
      return formatResponse(false, null, "Video not found", 404);
    }

    if ((url || thumbnailUrl || duration) && existing.mediaAssetId) {
      await prisma.mediaAsset.update({
        where: { id: existing.mediaAssetId },
        data: {
          ...(url ? { url } : {}),
          ...(thumbnailUrl ? { thumbnailUrl } : {}),
          ...(duration ? { duration: parseFloat(duration) } : {}),
          updatedAt: new Date(),
        },
      });
    }

    const updatedVideo = await prisma.video.update({
      where: { id },
      data: {
        title,
        description,
        tags: tags || existing.tags,
        ...(status ? { status: status as VideoStatus } : {}),
        updatedAt: new Date(),
      },
      include: { mediaAsset: true },
    });

    const formatted = {
      id: updatedVideo.id,
      title: updatedVideo.title,
      description: updatedVideo.description,
      url: updatedVideo.mediaAsset?.url || url || "",
      thumbnailUrl: updatedVideo.mediaAsset?.thumbnailUrl || thumbnailUrl || "",
      duration: updatedVideo.mediaAsset?.duration ? String(updatedVideo.mediaAsset.duration) : "0",
      status: updatedVideo.status,
      tags: updatedVideo.tags,
    };

    try {
      if (companyId || existing.companyId) {
        await cacheDel(`tenant:${companyId || existing.companyId}:videos:*`);
      }
      await cacheDel(`admin:videos:*`);
    } catch (e) {}

    return formatResponse(true, formatted, "Video updated successfully", 200);
  } catch (error: any) {
    console.error("Error updating video:", error);
    return formatResponse(false, null, "Failed to update video", 500);
  }
}

// DELETE /api/admin/videos/:id
async function handleDELETE(request: Request, context: any) {
  try {
    const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
    const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    if (!id) return formatResponse(false, null, "Video ID is required", 400);

    const companyId = context.companyId;
    const existing = await prisma.video.findFirst({
      where: { id, companyId },
      select: { id: true, mediaAssetId: true, companyId: true },
    });

    if (!existing) {
      return formatResponse(false, null, "Video not found", 404);
    }

    await prisma.$transaction([
      prisma.video.delete({ where: { id } }),
      ...(existing.mediaAssetId
        ? [prisma.mediaAsset.delete({ where: { id: existing.mediaAssetId } })]
        : []),
    ]);

    try {
      if (existing.companyId) {
        await cacheDel(`tenant:${existing.companyId}:videos:*`);
      }
      await cacheDel(`admin:videos:*`);
    } catch (e) {}

    return formatResponse(true, null, "Video deleted successfully", 200);
  } catch (error: any) {
    console.error(`Error deleting video:`, error);
    if ((error as any).code === "P2025") {
      return formatResponse(false, null, "Video not found", 404);
    }
    return formatResponse(false, null, "Failed to delete video", 500);
  }
}

export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { id: "video", albumId: "videoAlbum", mediaAssetId: "mediaAsset" } });
export const PUT = withApiHandler(handlePUT, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { id: "video", albumId: "videoAlbum", mediaAssetId: "mediaAsset" } });
export const DELETE = withApiHandler(handleDELETE, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { id: "video", albumId: "videoAlbum", mediaAssetId: "mediaAsset" } });
