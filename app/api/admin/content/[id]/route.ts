import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { clearMediaCaches, contentUpdate } from "@/lib/media/adminService";

export const GET = withApiHandler(async (_req, context: any) => {
  const resolvedParams = await (context.params instanceof Promise ? context.params : Promise.resolve(context.params));
  const id = resolvedParams?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  if (!id) return formatResponse(false, null, "Content ID is required", 400);

  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Company ID is required", 400);

  const content = await prisma.content.findFirst({
    where: { id, companyId },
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
  });

  if (!content) {
    return formatResponse(false, null, "Content not found", 404);
  }

  const formatted = {
    id: content.id,
    title: content.title,
    description: content.description,
    excerpt: content.excerpt,
    type: content.type,
    contentType: content.contentType,
    status: content.status,
    publishDate: content.publishDate,
    published: content.published,
    contentUrl: content.contentUrl,
    thumbnailUrl: content.thumbnailUrl,
    category: content.category,
    duration: content.duration,
    tags: content.tags,
    isPremium: Boolean(content.isPremium),
    price: content.price || 0,
    photoAlbumId: content.photoAlbumId,
    videoAlbumId: content.videoAlbumId,
    companyId: content.companyId,
    photoAlbum: content.photoAlbum
      ? {
          id: content.photoAlbum.id,
          title: content.photoAlbum.title,
          photos: content.photoAlbum.photos.map((p) => ({
            id: p.id,
            imageUrl: p.mediaAsset?.url || "",
            title: p.title,
          })),
        }
      : null,
    videoAlbum: content.videoAlbum
      ? {
          id: content.videoAlbum.id,
          title: content.videoAlbum.title,
          videos: content.videoAlbum.videos.map((v) => ({
            id: v.id,
            title: v.title,
            url: v.mediaAsset?.url || "",
            thumbnailUrl: v.mediaAsset?.thumbnailUrl || "",
          })),
        }
      : null,
    author: content.author,
    createdAt: content.createdAt,
    updatedAt: content.updatedAt,
  };

  return formatResponse(true, formatted, "Content fetched successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { id: "content", photoAlbumId: "photoAlbum", videoAlbumId: "videoAlbum" } });

const companyRecords = { id: "content", photoAlbumId: "photoAlbum", videoAlbumId: "videoAlbum" };
const find = (context: any) =>
  isValidObjectId(context.params?.id)
    ? prisma.content.findFirst({ where: { id: context.params.id, companyId: context.companyId } })
    : null;

export const PUT = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, contentUpdate);
  if (!parsed.success) return parsed.response;
  const { status: sentStatus, published, publishDate, ...rest } = parsed.data;
  const existing = await find(context);
  if (!existing) return formatResponse(false, null, "Content not found", 404);

  const status = sentStatus || (published === undefined ? undefined : published ? "Published" : "Draft");
  const date = publishDate === undefined ? existing.publishDate : publishDate || null;
  if (status === "Scheduled" && !date) return formatResponse(false, null, "Choose when it should be published.", 400);
  if (rest.isPremium && !(rest.price ?? existing.price)) return formatResponse(false, null, "Enter a price above 0, or make it free.", 400);

  const { tags, contentUrl, thumbnailUrl, photoAlbumId, videoAlbumId, ...plain } = rest;
  const updated = await prisma.content.update({
    where: { id: existing.id },
    data: {
      ...plain,
      ...(tags ? { tags } : {}),
      ...(contentUrl !== undefined ? { contentUrl: contentUrl || null } : {}),
      ...(thumbnailUrl !== undefined ? { thumbnailUrl: thumbnailUrl || null } : {}),
      ...(photoAlbumId !== undefined ? { photoAlbumId: photoAlbumId || null } : {}),
      ...(videoAlbumId !== undefined ? { videoAlbumId: videoAlbumId || null } : {}),
      ...(publishDate !== undefined ? { publishDate: date } : {}),
      // Kept in step, so taking an item down always takes it off the website.
      ...(status ? { status, published: status === "Published" } : {}),
    },
  });
  await clearMediaCaches(context.companyId);
  return formatResponse(true, updated, "Content updated successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords });

export const DELETE = withApiHandler(async (_request: Request, context: any) => {
  const existing = await find(context);
  if (!existing) return formatResponse(false, null, "Content not found", 404);
  await prisma.content.delete({ where: { id: existing.id } });
  await clearMediaCaches(context.companyId);
  return formatResponse(true, null, "Content deleted successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords });
