import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/photos-albums or /api/admin/photo-albums
const getHandler = async (_request: Request, context: any) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const cacheKey = buildTenantCacheKey(companyId, "photos-albums", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const photoAlbums = await prisma.photoAlbum.findMany({
    where: { companyId },
    include: {
      photos: {
        include: {
          mediaAsset: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const formattedAlbums = photoAlbums.map((album) => ({
    id: album.id,
    title: album.title,
    description: album.description || "",
    tags: album.tags || [],
    companyId: album.companyId,
    userId: album.userId,
    createdAt: album.createdAt,
    updatedAt: album.updatedAt,
    photos: (album.photos || []).map((p) => ({
      id: p.id,
      imageUrl: p.mediaAsset?.url || "",
      title: p.title || album.title,
      altText: p.altText || "",
    })),
  }));

  try {
    if (formattedAlbums) {
      await cacheSet(cacheKey, formattedAlbums, 60);
    }
  } catch (e) { }

  return formatResponse(true, formattedAlbums, "Photo albums fetched successfully", 200);
};

// POST /api/admin/photos-albums
const postHandler = async (request: Request, context: any) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { title, description, tags, photoUrls, userId } = body;
  const companyId = context.companyId;

  if (!title || !Array.isArray(photoUrls) || photoUrls.length === 0) {
    return formatResponse(false, null, "Title and at least one image URL are required", 400);
  }

  // 1. Create PhotoAlbum first
  const newAlbum = await prisma.photoAlbum.create({
    data: {
      title,
      description: description || null,
      tags: tags || [],
      companyId: companyId || null,
      userId: userId || null,
    },
  });

    // 2. Create MediaAssets & Photos concurrently
    const validUrls = photoUrls.filter(Boolean);
    const createdPhotos = await Promise.all(
      validUrls.map(async (url: string) => {
        const mediaAsset = await prisma.mediaAsset.create({
          data: {
            type: "IMAGE",
            source: "UPLOAD",
            status: "READY",
            url,
            companyId: companyId || null,
            ownerId: userId || null,
            approvalStatus: "APPROVED",
          },
        });

        const photo = await prisma.photo.create({
          data: {
            mediaAssetId: mediaAsset.id,
            albumId: newAlbum.id,
            tags: tags || [],
            companyId: companyId || null,
            userId: userId || null,
            title,
          },
          include: {
            mediaAsset: true,
          },
        });

      return {
      id: photo.id,
      imageUrl: photo.mediaAsset?.url || url,
      title: photo.title || title,
    };
  })
  );

const result = {
  id: newAlbum.id,
  title: newAlbum.title,
  description: newAlbum.description || "",
  tags: newAlbum.tags,
  companyId: newAlbum.companyId,
  photos: createdPhotos,
};

try {
  if (companyId) {
    await cacheDel(`tenant:${companyId}:photos-albums:*`);
  }
  await cacheDel(`admin:photos-albums:*`);
} catch (e) { }

return formatResponse(true, result, "Photo album created successfully", 201);
};

export const GET = withApiHandler(getHandler, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { mediaAssetId: "mediaAsset", albumId: "photoAlbum" } });
export const POST = withApiHandler(postHandler, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { mediaAssetId: "mediaAsset", albumId: "photoAlbum" } });
