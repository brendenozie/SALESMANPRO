import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/photos/:id
export const GET = withApiHandler(async (request: Request, context: any) => {
  const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
  const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) return formatResponse(false, null, "Photo ID is required", 400);

  const cacheKey = buildTenantCacheKey(id, "photos", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const companyId = context.companyId;
  const photo = await prisma.photo.findFirst({
    where: { id, companyId },
    include: { mediaAsset: true },
  });

  if (!photo) {
    return formatResponse(false, null, "Photo not found", 404);
  }

  const formatted = {
    id: photo.id,
    title: photo.title,
    description: photo.description,
    imageUrl: photo.mediaAsset?.url || "",
    tags: photo.tags,
    albumId: photo.albumId,
    companyId: photo.companyId,
  };

  try {
    await cacheSet(cacheKey, formatted, 60);
  } catch (e) {}

  return formatResponse(true, formatted, null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { id: "photo", albumId: "photoAlbum", mediaAssetId: "mediaAsset" } });

// PUT /api/admin/photos/:id
export const PUT = withApiHandler(async (request: Request, context: any) => {
  const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
  const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) return formatResponse(false, null, "Photo ID is required", 400);

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { title, description, imageUrl, tags } = body;

  try {
    const companyId = context.companyId;
    const existing = await prisma.photo.findFirst({
      where: { id, companyId },
      include: { mediaAsset: true },
    });

    if (!existing) {
      return formatResponse(false, null, "Photo not found", 404);
    }

    if (imageUrl && existing.mediaAssetId) {
      await prisma.mediaAsset.update({
        where: { id: existing.mediaAssetId },
        data: { url: imageUrl, updatedAt: new Date() },
      });
    }

    const updatedPhoto = await prisma.photo.update({
      where: { id },
      data: {
        title,
        description,
        tags: tags || existing.tags,
        updatedAt: new Date(),
      },
      include: { mediaAsset: true },
    });

    const formatted = {
      id: updatedPhoto.id,
      title: updatedPhoto.title,
      description: updatedPhoto.description,
      imageUrl: updatedPhoto.mediaAsset?.url || imageUrl || "",
      tags: updatedPhoto.tags,
      albumId: updatedPhoto.albumId,
    };

    try {
      await cacheDel(`tenant:${id}:photos:*`);
      await cacheDel(`admin:photos:*`);
    } catch (e) {}

    return formatResponse(true, formatted, null, 200);
  } catch (err: any) {
    if (err.code === "P2025") {
      return formatResponse(false, null, "Photo not found", 404);
    }
    console.error("[PUT /api/admin/photos/[id]] Error:", err);
    return formatResponse(false, null, "Failed to update photo", 500);
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { id: "photo", albumId: "photoAlbum", mediaAssetId: "mediaAsset" } });

// DELETE /api/admin/photos/:id
export const DELETE = withApiHandler(async (request: Request, context: any) => {
  const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
  const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) return formatResponse(false, null, "Photo ID is required", 400);

  try {
    const companyId = context.companyId;
    const existing = await prisma.photo.findFirst({
      where: { id, companyId },
      select: { id: true, mediaAssetId: true },
    });

    if (!existing) {
      return formatResponse(false, null, "Photo not found", 404);
    }

    await prisma.$transaction([
      prisma.photo.delete({ where: { id } }),
      ...(existing.mediaAssetId
        ? [prisma.mediaAsset.delete({ where: { id: existing.mediaAssetId } })]
        : []),
    ]);

    try {
      await cacheDel(`tenant:${id}:photos:*`);
      await cacheDel(`admin:photos:*`);
    } catch (e) {}

    return formatResponse(true, null, "Photo deleted successfully", 200);
  } catch (err: any) {
    if (err.code === "P2025") {
      return formatResponse(false, null, "Photo not found", 404);
    }
    console.error("[DELETE /api/admin/photos/[id]] Error:", err);
    return formatResponse(false, null, "Failed to delete photo", 500);
  }
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { id: "photo", albumId: "photoAlbum", mediaAssetId: "mediaAsset" } });
