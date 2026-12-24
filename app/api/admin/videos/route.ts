import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, createVideo, videoCreate, videoView } from "@/lib/media/adminService";

// GET /api/admin/videos - The store's videos, newest first
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const companyId = context.companyId;
  const cacheKey = buildTenantCacheKey(companyId, "videos", {});
  const cached = await cacheGet(cacheKey).catch(() => null);
  if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);

  const videos = await prisma.video.findMany({
    where: { companyId },
    take: 200,
    include: { mediaAsset: true, album: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
  });
  const formatted = videos.map((v) => ({ ...videoView(v), albumTitle: v.album?.title }));
  await cacheSet(cacheKey, formatted, 60).catch(() => undefined);
  return formatResponse(true, formatted, "Videos fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"] });

// POST /api/admin/videos - Add an uploaded video, to an album or to the store's first one
export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, videoCreate);
  if (!parsed.success) return parsed.response;
  const { albumId, ...video } = parsed.data;
  const companyId = context.companyId;

  const album = albumId
    ? { id: albumId }
    : (await prisma.videoAlbum.findFirst({ where: { companyId }, orderBy: { createdAt: "asc" }, select: { id: true } })) ||
      (await prisma.videoAlbum.create({ data: { title: "Videos", companyId, userId: context.user?.id || null, tags: [] } }));

  const created = await createVideo(companyId, context.user?.id, album.id, video);
  await clearMediaCaches(companyId);
  return formatResponse(true, videoView(created), "Video created successfully", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { albumId: "videoAlbum" } });
