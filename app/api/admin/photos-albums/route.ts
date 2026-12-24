import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, createPhoto, photoAlbumCreate, photoAlbumView } from "@/lib/media/adminService";

// GET /api/admin/photos-albums or /api/admin/photo-albums
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const companyId = context.companyId;
  const cacheKey = buildTenantCacheKey(companyId, "photos-albums", {});
  const cached = await cacheGet(cacheKey).catch(() => null);
  if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);

  const albums = await prisma.photoAlbum.findMany({
    where: { companyId },
    include: { photos: { include: { mediaAsset: true }, orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const formatted = albums.map(photoAlbumView);
  await cacheSet(cacheKey, formatted, 60).catch(() => undefined);
  return formatResponse(true, formatted, "Photo albums fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"] });

// POST /api/admin/photos-albums
export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, photoAlbumCreate);
  if (!parsed.success) return parsed.response;
  const { title, description, tags, photoUrls, isPremium, price } = parsed.data;
  if (!photoUrls?.length) return formatResponse(false, null, "Title and at least one image URL are required", 400);
  const companyId = context.companyId;

  const album = await prisma.photoAlbum.create({
    data: {
      title,
      description: description || null,
      tags: tags || [],
      isPremium: Boolean(isPremium),
      price: isPremium ? price || 0 : 0,
      companyId,
      userId: context.user?.id || null,
    },
  });
  const photos = [];
  for (const url of photoUrls) photos.push(await createPhoto(companyId, context.user?.id, album, url));
  await clearMediaCaches(companyId);
  return formatResponse(true, photoAlbumView({ ...album, photos }), "Photo album created successfully", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });
