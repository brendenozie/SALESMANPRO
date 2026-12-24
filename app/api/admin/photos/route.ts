import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, createPhoto, fileUrl } from "@/lib/media/adminService";

const photoInput = z.object({ imageUrl: fileUrl, albumId: z.string().max(64), title: z.string().trim().max(200).nullish() });

// GET /api/admin/photos - The store's photos, newest first
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const photos = await prisma.photo.findMany({
    where: { companyId: context.companyId },
    include: { mediaAsset: { select: { url: true, thumbnailUrl: true } } },
    take: 200,
    orderBy: { createdAt: "desc" },
  });
  return formatResponse(true, photos.map((p) => ({ ...p, imageUrl: p.mediaAsset?.url || "" })), null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"] });

// POST /api/admin/photos - Add an uploaded photo to an album
export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, photoInput);
  if (!parsed.success) return parsed.response;
  const { imageUrl, albumId, title } = parsed.data;
  const album = await prisma.photoAlbum.findFirst({ where: { id: albumId, companyId: context.companyId } });
  if (!album) return formatResponse(false, null, "Album not found", 404);
  const photo = await createPhoto(context.companyId, context.user?.id, album, imageUrl, title);
  await clearMediaCaches(context.companyId);
  return formatResponse(true, { id: photo.id, albumId, title: photo.title, imageUrl: photo.mediaAsset.url }, null, 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { albumId: "photoAlbum" } });
