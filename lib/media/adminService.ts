/**
 * lib/media/adminService.ts
 *
 * What the media admin routes share: checking input, creating videos and photos from uploaded files,
 * and refreshing every list and page that shows them.
 */
import { ContentStatus, ContentType, VideoStatus } from "@prisma/client";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { dispatchVideoTranscode } from "./transcoding/dispatcher";
import { posterOf } from "./catalogue";

// ---------------------------------------------------------------- input

const text = (max: number) => z.string().trim().max(max);
/** An uploaded file's address. A `blob:` address only exists in the browser that made it. */
export const fileUrl = text(2000).refine((v) => /^https?:\/\//i.test(v) || v.startsWith("/"), "Use a file that has finished uploading, or a web address.");
const optionalUrl = z.union([z.literal(""), fileUrl]).nullish();
const tags = z.array(text(60)).max(40).nullish();
const seconds = z.coerce.number().min(0).max(1_000_000).nullish();
/** Older screens sent READY, which never was a video status. A finished upload is a draft until someone publishes it. */
const videoStatus = z.preprocess((v) => (v === "READY" || v === "" ? "DRAFT" : v), z.nativeEnum(VideoStatus).nullish()) as unknown as z.ZodType<VideoStatus | null | undefined>;
export const paidFields = {
  isPremium: z.boolean().optional(),
  price: z.coerce.number().min(0).max(10_000_000).optional(),
};
const pricedProperly = (v: { isPremium?: boolean; price?: number }) => !v.isPremium || (v.price ?? 0) > 0;
const PRICE_MESSAGE = { message: "Enter a price above 0, or make it free.", path: ["price"] };

export const videoInput = z.object({
  title: text(200).min(1, "Enter a title."),
  url: fileUrl,
  thumbnailUrl: optionalUrl,
  description: text(5000).nullish(),
  duration: seconds,
  tags,
  status: videoStatus,
  albumId: text(64).nullish(),
  ...paidFields,
});
export const videoCreate = videoInput.refine(pricedProperly, PRICE_MESSAGE);
export const videoUpdate = videoInput.partial().refine((v) => v.isPremium !== true || v.price === undefined || v.price > 0, PRICE_MESSAGE);

export const videoAlbumInput = z.object({
  title: text(200).min(1, "Enter a title."),
  description: text(5000).nullish(),
  tags,
  videoDetails: z.array(videoInput.partial({ title: true })).max(50).nullish(),
});
export const photoAlbumInput = z
  .object({
    title: text(200).min(1, "Enter a title."),
    description: text(5000).nullish(),
    tags,
    photoUrls: z.array(fileUrl).max(200).nullish(),
    ...paidFields,
  });
export const photoAlbumCreate = photoAlbumInput.refine(pricedProperly, PRICE_MESSAGE);
export const photoAlbumUpdate = photoAlbumInput.partial().refine((v) => v.isPremium !== true || v.price === undefined || v.price > 0, PRICE_MESSAGE);

const contentFields = z.object({
  title: text(200).min(1, "Enter a title."),
  description: text(20_000).nullish(),
  excerpt: text(1000).nullish(),
  type: text(40).nullish(),
  contentType: z.nativeEnum(ContentType).optional(),
  status: z.nativeEnum(ContentStatus).optional(),
  publishDate: z.union([z.literal(""), z.coerce.date()]).nullish(),
  photoAlbumId: text(64).nullish(),
  videoAlbumId: text(64).nullish(),
  category: text(100).nullish(),
  duration: seconds,
  tags,
  contentUrl: optionalUrl,
  thumbnailUrl: optionalUrl,
  published: z.boolean().optional(),
  ...paidFields,
});
const datedWhenScheduled = (v: { status?: ContentStatus; publishDate?: unknown }) => v.status !== "Scheduled" || Boolean(v.publishDate);
const DATE_MESSAGE = { message: "Choose when it should be published.", path: ["publishDate"] };
export const contentCreate = contentFields.refine(pricedProperly, PRICE_MESSAGE).refine(datedWhenScheduled, DATE_MESSAGE);
export const contentUpdate = contentFields
  .partial()
  .refine((v) => v.isPremium !== true || v.price === undefined || v.price > 0, PRICE_MESSAGE)
  .refine((v) => v.status !== "Scheduled" || v.publishDate !== "", DATE_MESSAGE);

// ---------------------------------------------------------------- files

/**
 * The library record of an uploaded file. The upload already made one; a second would show the file
 * twice in the media library. A record already used by another video or photo is left alone.
 */
async function assetFor(input: {
  companyId: string;
  userId?: string | null;
  type: "VIDEO" | "IMAGE";
  url: string;
  thumbnailUrl?: string | null;
  duration?: number | null;
  name?: string | null;
}) {
  const details = {
    ...(input.thumbnailUrl ? { thumbnailUrl: input.thumbnailUrl } : {}),
    ...(input.duration ? { duration: input.duration } : {}),
  };
  const uploaded = await prisma.mediaAsset.findFirst({
    where: { companyId: input.companyId, url: input.url, type: input.type, video: { is: null }, photo: { is: null } },
    select: { id: true },
  });
  if (uploaded) {
    return prisma.mediaAsset.update({ where: { id: uploaded.id }, data: { ...details, status: "READY", approvalStatus: "APPROVED" } });
  }
  return prisma.mediaAsset.create({
    data: {
      type: input.type,
      source: "UPLOAD",
      status: "READY",
      url: input.url,
      originalName: input.name || undefined,
      companyId: input.companyId,
      ownerId: input.userId || null,
      approvalStatus: "APPROVED",
      ...details,
    },
  });
}

/** Better quality on slow connections. The upload plays as it is until this finishes, and if it fails. */
export function prepareStreams(mediaAssetId: string, companyId: string, sourceUrl: string) {
  if (!/\.(mp4|webm|mov|m4v)(\?|$)/i.test(sourceUrl)) return;
  dispatchVideoTranscode({ mediaAssetId, companyId, sourceUrl }).catch((e: any) =>
    console.warn("[VIDEO TRANSCODE DISPATCH WARNING]", e?.message),
  );
}

type VideoFields = Partial<z.infer<typeof videoInput>>;

export async function createVideo(companyId: string, userId: string | undefined, albumId: string, v: VideoFields & { url: string }, fallbackTitle = "Untitled video") {
  const asset = await assetFor({
    companyId,
    userId,
    type: "VIDEO",
    url: v.url,
    thumbnailUrl: posterOf(v.thumbnailUrl),
    duration: v.duration,
    name: v.title,
  });
  const video = await prisma.video.create({
    data: {
      title: v.title || fallbackTitle,
      description: v.description || null,
      mediaAssetId: asset.id,
      albumId,
      tags: v.tags || [],
      status: v.status || "DRAFT",
      isPremium: Boolean(v.isPremium),
      price: v.isPremium ? v.price || 0 : 0,
      companyId,
      userId: userId || null,
    },
    include: { mediaAsset: true },
  });
  prepareStreams(asset.id, companyId, v.url);
  return video;
}

export async function createPhoto(companyId: string, userId: string | undefined, album: { id: string; title: string; tags?: string[] }, url: string, title?: string | null) {
  const asset = await assetFor({ companyId, userId, type: "IMAGE", url, name: title || album.title });
  return prisma.photo.create({
    data: { mediaAssetId: asset.id, albumId: album.id, tags: album.tags || [], companyId, userId: userId || null, title: title || album.title },
    include: { mediaAsset: true },
  });
}

/** One shape for a video everywhere in the admin. */
export const videoView = (v: any) => ({
  id: v.id,
  title: v.title,
  description: v.description || "",
  url: v.mediaAsset?.url || "",
  thumbnailUrl: posterOf(v.mediaAsset?.thumbnailUrl),
  duration: v.mediaAsset?.duration ? String(v.mediaAsset.duration) : "0",
  status: v.status,
  processing: v.mediaAsset?.status || null,
  views: v.views || 0,
  tags: v.tags || [],
  isPremium: Boolean(v.isPremium),
  price: v.price || 0,
  albumId: v.albumId,
  companyId: v.companyId,
  createdAt: v.createdAt,
});

export const videoAlbumView = (a: any) => ({
  id: a.id,
  title: a.title,
  description: a.description || "",
  tags: a.tags || [],
  companyId: a.companyId,
  userId: a.userId,
  createdAt: a.createdAt,
  updatedAt: a.updatedAt,
  videos: (a.videos || []).map(videoView),
});

export const photoAlbumView = (a: any) => ({
  id: a.id,
  title: a.title,
  description: a.description || "",
  tags: a.tags || [],
  isPremium: Boolean(a.isPremium),
  price: a.price || 0,
  companyId: a.companyId,
  userId: a.userId,
  createdAt: a.createdAt,
  updatedAt: a.updatedAt,
  photos: (a.photos || []).map((p: any) => ({
    id: p.id,
    imageUrl: p.mediaAsset?.url || "",
    title: p.title || a.title,
    altText: p.altText || "",
  })),
});

/**
 * Deletes videos or photos with their files' library records. Single writes, so the desktop app hears
 * of each one (see DATABASE_ARCHITECTURE, offline sync).
 */
export async function removeFiles(kind: "video" | "photo", rows: Array<{ id: string; mediaAssetId: string }>) {
  for (const row of rows) {
    await prisma.$transaction([
      kind === "video" ? prisma.video.delete({ where: { id: row.id } }) : prisma.photo.delete({ where: { id: row.id } }),
      prisma.mediaAsset.delete({ where: { id: row.mediaAssetId } }),
    ]);
  }
}

// ---------------------------------------------------------------- after a change

const LISTS = ["videos", "videos-albums", "photos", "photos-albums", "content", "podcasts", "featured-picks", "media", "media-analytics", "sponsors"];

/** Call after any change to media, so the admin lists and the website show it at once. */
export async function clearMediaCaches(companyId: string) {
  try {
    await Promise.all(LISTS.map((list) => cacheDel(`tenant:${companyId}:${list}:*`)));
    await cacheDel(`public:podcast-episode:${companyId}:*`);
    await cacheDel(`public:podcasts:all:${companyId}:*`);
    revalidateTag(`media-${companyId}`);
  } catch {
    // No cache, or outside a Next.js request: the short cache times still apply.
  }
}
