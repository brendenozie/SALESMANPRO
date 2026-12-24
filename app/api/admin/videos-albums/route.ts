import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, createVideo, videoAlbumInput, videoAlbumView } from "@/lib/media/adminService";

// GET /api/admin/videos-albums
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const companyId = context.companyId;
  const cacheKey = buildTenantCacheKey(companyId, "videos-albums", {});
  const cached = await cacheGet(cacheKey).catch(() => null);
  if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);

  const albums = await prisma.videoAlbum.findMany({
    where: { companyId },
    include: { videos: { include: { mediaAsset: true }, orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const formatted = albums.map(videoAlbumView);
  await cacheSet(cacheKey, formatted, 60).catch(() => undefined);
  return formatResponse(true, formatted, "Video albums fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"] });

// POST /api/admin/videos-albums - An album, with any videos uploaded for it
export const POST = withApiHandler(async (request: Request, context: any) => {
  // Everything is checked first, so a bad video never leaves an empty album behind.
  const parsed = await parseJsonBody(request, videoAlbumInput);
  if (!parsed.success) return parsed.response;
  const { title, description, tags, videoDetails } = parsed.data;
  const companyId = context.companyId;

  const album = await prisma.videoAlbum.create({
    data: { title, description: description || null, tags: tags || [], companyId, userId: context.user?.id || null },
  });
  const videos = [];
  for (const detail of videoDetails || []) {
    videos.push(await createVideo(companyId, context.user?.id, album.id, { ...detail, tags: detail.tags || tags || [] }, title));
  }
  await clearMediaCaches(companyId);
  return formatResponse(true, videoAlbumView({ ...album, videos }), "Video album created successfully", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });
