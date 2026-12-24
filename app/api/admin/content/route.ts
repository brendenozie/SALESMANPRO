import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { ContentStatus } from "@prisma/client";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, contentCreate } from "@/lib/media/adminService";

export const GET = withApiHandler(async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);

  const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
  const limit = Math.min(100, parseInt(searchParams.get("limit") || "20"));
  const skip = (page - 1) * limit;
  const type = searchParams.get("type");
  const search = searchParams.get("search");
  const status = searchParams.get("status");

  // Always enforce tenant-scoped companyId resolved by withApiHandler
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Company ID is required", 400);
  }

  const where: any = {
    ...(companyId ? { companyId } : {}),
    ...(type ? { type } : {}),
    ...(status && status in ContentStatus ? { status: status as ContentStatus } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const cacheKey = buildTenantCacheKey(companyId, "content", { limit, page, type, search, status });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const [contentList, totalItems] = await Promise.all([
    prisma.content.findMany({
      where,
      skip,
      take: limit,
      orderBy: status === "Scheduled" ? { publishDate: "asc" } : { createdAt: "desc" },
      include: {
        photoAlbum: {
          include: {
            photos: {
              include: { mediaAsset: true },
            },
          },
        },
        videoAlbum: {
          include: {
            videos: {
              include: { mediaAsset: true },
            },
          },
        },
        author: {
          select: { id: true, name: true, image: true },
        },
      },
    }),
    prisma.content.count({ where }),
  ]);

  const formatted = contentList.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    excerpt: item.excerpt,
    type: item.type,
    contentType: item.contentType,
    status: item.status,
    publishDate: item.publishDate,
    published: item.published,
    contentUrl: item.contentUrl,
    thumbnailUrl:
      item.thumbnailUrl ||
      item.videoAlbum?.videos?.[0]?.mediaAsset?.thumbnailUrl ||
      item.photoAlbum?.photos?.[0]?.mediaAsset?.url ||
      "",
    category: item.category,
    duration: item.duration,
    tags: item.tags,
    isPremium: Boolean(item.isPremium),
    price: item.price || 0,
    companyId: item.companyId,
    photoAlbumId: item.photoAlbumId,
    photoAlbum: item.photoAlbum
      ? {
          id: item.photoAlbum.id,
          title: item.photoAlbum.title,
          photos: item.photoAlbum.photos.map((p) => ({
            id: p.id,
            imageUrl: p.mediaAsset?.url || "",
            title: p.title,
          })),
        }
      : null,
    videoAlbumId: item.videoAlbumId,
    videoAlbum: item.videoAlbum
      ? {
          id: item.videoAlbum.id,
          title: item.videoAlbum.title,
          videos: item.videoAlbum.videos.map((v) => ({
            id: v.id,
            title: v.title,
            url: v.mediaAsset?.url || "",
            thumbnailUrl: v.mediaAsset?.thumbnailUrl || "",
          })),
        }
      : null,
    author: item.author,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  }));

  const payload = {
    items: formatted,
    totalItems,
    totalPages: Math.ceil(totalItems / limit),
    page,
    limit,
  };

  try {
    await cacheSet(cacheKey, payload, 60);
  } catch (e) {}

  return formatResponse(true, payload, "Content fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { photoAlbumId: "photoAlbum", videoAlbumId: "videoAlbum" } });

const TYPE_KIND: Record<string, "VIDEO" | "IMAGE_GALLERY" | "ARTICLE"> = {
  VideoAlbum: "VIDEO",
  Video: "VIDEO",
  PhotoAlbum: "IMAGE_GALLERY",
  Article: "ARTICLE",
};

export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, contentCreate);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;
  const companyId = context.companyId;

  const type = body.type || (body.videoAlbumId ? "VideoAlbum" : body.photoAlbumId ? "PhotoAlbum" : "Article");
  // `status` decides. Older callers send only `published`.
  const status = body.status || (body.published ? "Published" : "Draft");

  const newContent = await prisma.content.create({
    data: {
      title: body.title,
      description: body.description || null,
      excerpt: body.excerpt || null,
      type,
      contentType: body.contentType || TYPE_KIND[type] || "ARTICLE",
      status,
      publishDate: body.publishDate || null,
      published: status === "Published",
      isPremium: Boolean(body.isPremium),
      price: body.isPremium ? body.price || 0 : 0,
      category: body.category || null,
      duration: body.duration || null,
      tags: body.tags || [],
      contentUrl: body.contentUrl || null,
      thumbnailUrl: body.thumbnailUrl || null,
      companyId,
      authorId: context.user?.id || null,
      photoAlbumId: body.photoAlbumId || null,
      videoAlbumId: body.videoAlbumId || null,
    },
    include: {
      photoAlbum: { include: { photos: { take: 1, include: { mediaAsset: { select: { url: true } } } } } },
      videoAlbum: { include: { videos: { take: 1, include: { mediaAsset: { select: { thumbnailUrl: true } } } } } },
    },
  });
  await clearMediaCaches(companyId);
  return formatResponse(true, newContent, "Content created successfully", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { photoAlbumId: "photoAlbum", videoAlbumId: "videoAlbum" } });
