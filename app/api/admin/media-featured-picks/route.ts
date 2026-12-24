import { z } from "zod";
import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches } from "@/lib/media/adminService";
import { isContentLive, posterOf } from "@/lib/media/catalogue";
import { invalidateBlogCaches, LIVE_STATUSES } from "@/lib/blog/contentService";

const TYPES = ["Article", "Video", "Gallery", "Podcast", "Content"] as const;
const pickSchema = z.object({ id: z.string().max(64), type: z.enum(TYPES), isFeatured: z.boolean() });

// GET - Everything that can be featured. `isLive` says whether visitors can see it yet.
export const GET = withApiHandler(async (_request: Request, context: any) => {
  const companyId = context.companyId;
  const cacheKey = buildTenantCacheKey(companyId, "featured-picks", {});
  const cached = await cacheGet(cacheKey).catch(() => null);
  if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);

  const list = { where: { companyId }, take: 200, orderBy: { createdAt: "desc" as const } };
  const image = { select: { url: true, thumbnailUrl: true } };
  const [blogs, videos, albums, podcasts, contents] = await Promise.all([
    prisma.blog.findMany({ ...list, where: { companyId, isDeleted: false }, select: { id: true, title: true, isFeature: true, coverImage: true, status: true, createdAt: true, updatedAt: true } }),
    prisma.video.findMany({ ...list, include: { mediaAsset: image } }),
    prisma.photoAlbum.findMany({ ...list, include: { photos: { take: 1, include: { mediaAsset: image } } } }),
    prisma.podcast.findMany({ ...list, select: { id: true, title: true, isFeatured: true, coverImageUrl: true, releaseDate: true, createdAt: true, updatedAt: true } }),
    prisma.content.findMany({ ...list, select: { id: true, title: true, tags: true, status: true, published: true, publishDate: true, thumbnailUrl: true, createdAt: true, updatedAt: true } }),
  ]);
  const now = new Date();
  const items = [
    ...blogs.map((b) => ({ id: b.id, title: b.title, type: "Article", imageUrl: b.coverImage || "", isFeatured: b.isFeature, status: b.status as string, isLive: LIVE_STATUSES.includes(b.status), createdAt: b.createdAt, updatedAt: b.updatedAt })),
    ...videos.map((v) => ({ id: v.id, title: v.title || "Untitled video", type: "Video", imageUrl: posterOf(v.mediaAsset?.thumbnailUrl), isFeatured: v.tags.includes("featured"), status: v.status as string, isLive: v.status === "PUBLISHED", createdAt: v.createdAt, updatedAt: v.updatedAt })),
    ...albums.map((a) => ({ id: a.id, title: a.title, type: "Gallery", imageUrl: a.photos[0]?.mediaAsset?.url || "", isFeatured: a.tags.includes("featured"), status: "PUBLISHED", isLive: a.photos.length > 0, createdAt: a.createdAt, updatedAt: a.updatedAt })),
    ...podcasts.map((p) => ({ id: p.id, title: p.title, type: "Podcast", imageUrl: p.coverImageUrl || "", isFeatured: p.isFeatured, status: p.releaseDate <= now ? "PUBLISHED" : "SCHEDULED", isLive: p.releaseDate <= now, createdAt: p.createdAt, updatedAt: p.updatedAt })),
    ...contents.map((c) => ({ id: c.id, title: c.title, type: "Content", imageUrl: posterOf(c.thumbnailUrl), isFeatured: c.tags.includes("featured"), status: c.status as string, isLive: isContentLive(c, now), createdAt: c.createdAt, updatedAt: c.updatedAt })),
  ].map((item) => ({ ...item, companyId }));

  await cacheSet(cacheKey, items, 30).catch(() => undefined);
  return formatResponse(true, items, "Featured picks fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"] });

const withFeatured = (tags: string[], on: boolean) => [...tags.filter((t) => t !== "featured"), ...(on ? ["featured"] : [])];

export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, pickSchema);
  if (!parsed.success) return parsed.response;
  const { id, type, isFeatured } = parsed.data;
  const companyId = context.companyId;
  const where = { id, companyId };
  const tagged = { where, select: { tags: true } };

  if (type === "Article") {
    await prisma.blog.update({ where, data: { isFeature: isFeatured } });
    await invalidateBlogCaches(companyId);
  } else if (type === "Podcast") {
    await prisma.podcast.update({ where, data: { isFeatured } });
  } else {
    const current =
      type === "Video" ? await prisma.video.findFirst(tagged) : type === "Gallery" ? await prisma.photoAlbum.findFirst(tagged) : await prisma.content.findFirst(tagged);
    if (!current) return formatResponse(false, null, "Item not found for this store", 404);
    const data = { tags: withFeatured(current.tags, isFeatured) };
    if (type === "Video") await prisma.video.update({ where, data });
    else if (type === "Gallery") await prisma.photoAlbum.update({ where, data });
    else await prisma.content.update({ where, data });
  }
  await clearMediaCaches(companyId);
  return formatResponse(true, { id, isFeatured }, "Featured status updated successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });
