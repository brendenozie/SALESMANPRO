import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, photoAlbumUpdate, photoAlbumView, removeFiles } from "@/lib/media/adminService";

const companyRecords = { id: "photoAlbum" };
const include = { photos: { include: { mediaAsset: true }, orderBy: { createdAt: "asc" as const } } };
const find = (context: any) =>
  isValidObjectId(context.params?.id)
    ? prisma.photoAlbum.findFirst({ where: { id: context.params.id, companyId: context.companyId }, include })
    : null;

// GET /api/admin/photos-albums/[id]
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const album = await find(context);
  if (!album) return formatResponse(false, null, "Photo album not found", 404);
  return formatResponse(true, photoAlbumView(album), null, 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords });

// PUT /api/admin/photos-albums/[id]
export const PUT = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, photoAlbumUpdate);
  if (!parsed.success) return parsed.response;
  const { title, description, tags, isPremium, price } = parsed.data;
  const album = await find(context);
  if (!album) return formatResponse(false, null, "Photo album not found", 404);
  if (isPremium && !(price ?? album.price)) return formatResponse(false, null, "Enter a price above 0, or make it free.", 400);
  const updated = await prisma.photoAlbum.update({
    where: { id: album.id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(tags ? { tags } : {}),
      ...(isPremium !== undefined ? { isPremium } : {}),
      ...(price !== undefined ? { price } : {}),
    },
    include,
  });
  await clearMediaCaches(context.companyId);
  return formatResponse(true, photoAlbumView(updated), "Photo album updated successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords });

// DELETE /api/admin/photos-albums/[id] - The album and its photos
export const DELETE = withApiHandler(async (_request: Request, context: any) => {
  const album = await find(context);
  if (!album) return formatResponse(false, null, "Photo album not found", 404);
  await removeFiles("photo", album.photos);
  await prisma.photoAlbum.delete({ where: { id: album.id } });
  await clearMediaCaches(context.companyId);
  return formatResponse(true, null, "Photo album deleted successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords });
