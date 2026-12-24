import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, removeFiles, videoAlbumInput, videoAlbumView } from "@/lib/media/adminService";

const companyRecords = { id: "videoAlbum" };
const include = { videos: { include: { mediaAsset: true }, orderBy: { createdAt: "asc" as const } } };
const find = (context: any) =>
  isValidObjectId(context.params?.id)
    ? prisma.videoAlbum.findFirst({ where: { id: context.params.id, companyId: context.companyId }, include })
    : null;

// GET /api/admin/videos-albums/[id]
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const album = await find(context);
  if (!album) return formatResponse(false, null, "Video album not found", 404);
  return formatResponse(true, videoAlbumView(album), "Video album fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords });

// PUT /api/admin/videos-albums/[id]
export const PUT = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, videoAlbumInput.partial());
  if (!parsed.success) return parsed.response;
  const { title, description, tags } = parsed.data;
  const album = await find(context);
  if (!album) return formatResponse(false, null, "Video album not found", 404);
  const updated = await prisma.videoAlbum.update({
    where: { id: album.id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(tags ? { tags } : {}),
    },
    include,
  });
  await clearMediaCaches(context.companyId);
  return formatResponse(true, videoAlbumView(updated), "Video album updated successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords });

// DELETE /api/admin/videos-albums/[id] - The album and its videos
export const DELETE = withApiHandler(async (_request: Request, context: any) => {
  const album = await find(context);
  if (!album) return formatResponse(false, null, "Video album not found", 404);
  await removeFiles("video", album.videos);
  await prisma.videoAlbum.delete({ where: { id: album.id } });
  await clearMediaCaches(context.companyId);
  return formatResponse(true, null, "Video album deleted successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords });
