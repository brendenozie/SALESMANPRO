import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, prepareStreams, removeFiles, videoUpdate, videoView } from "@/lib/media/adminService";

const companyRecords = { id: "video", albumId: "videoAlbum" };
const find = (context: any) =>
  isValidObjectId(context.params?.id)
    ? prisma.video.findFirst({ where: { id: context.params.id, companyId: context.companyId }, include: { mediaAsset: true } })
    : null;

// GET /api/admin/videos/:id
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const video = await find(context);
  if (!video) return formatResponse(false, null, "Video not found", 404);
  return formatResponse(true, videoView(video), "Video fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords });

// PUT /api/admin/videos/:id - Edit, publish, price or replace the file
export const PUT = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, videoUpdate);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;
  const existing = await find(context);
  if (!existing) return formatResponse(false, null, "Video not found", 404);
  if (body.isPremium && !(body.price ?? existing.price)) {
    return formatResponse(false, null, "Enter a price above 0, or make it free.", 400);
  }

  const replaced = Boolean(body.url && body.url !== existing.mediaAsset.url);
  if (replaced || body.thumbnailUrl !== undefined || body.duration) {
    await prisma.mediaAsset.update({
      where: { id: existing.mediaAssetId },
      data: {
        ...(replaced ? { url: body.url, status: "READY" } : {}),
        ...(body.thumbnailUrl !== undefined ? { thumbnailUrl: body.thumbnailUrl || null } : {}),
        ...(body.duration ? { duration: body.duration } : {}),
      },
    });
  }
  const updated = await prisma.video.update({
    where: { id: existing.id },
    data: {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.tags ? { tags: body.tags } : {}),
      ...(body.status ? { status: body.status } : {}),
      ...(body.albumId ? { albumId: body.albumId } : {}),
      ...(body.isPremium !== undefined ? { isPremium: body.isPremium } : {}),
      ...(body.price !== undefined ? { price: body.price } : {}),
    },
    include: { mediaAsset: true },
  });
  if (replaced) prepareStreams(existing.mediaAssetId, context.companyId, body.url!);
  await clearMediaCaches(context.companyId);
  return formatResponse(true, videoView(updated), "Video updated successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords });

// DELETE /api/admin/videos/:id
export const DELETE = withApiHandler(async (_request: Request, context: any) => {
  const existing = await find(context);
  if (!existing) return formatResponse(false, null, "Video not found", 404);
  await removeFiles("video", [existing]);
  await clearMediaCaches(context.companyId);
  return formatResponse(true, null, "Video deleted successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords });
