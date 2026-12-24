/**
 * lib/media/catalogue.ts
 *
 * The one place that decides what a visitor may see of a media business, and what it costs.
 * The website, the public API, access checks, playback and checkout all read through it, so an item
 * cannot be free in one and paid in another, or listed after it was taken down.
 */
import prisma from "@/server/db/prismadb";
import { Prisma } from "@prisma/client";
import { LIVE_STATUSES, publicBlogWhere } from "@/lib/blog/contentService";
import { isUnset } from "@/lib/isUnset";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { evaluateMediaRights } from "./rights";

export type MediaKind = "VIDEO" | "PHOTO_ALBUM" | "CONTENT" | "BLOG" | "PODCAST";

export interface MediaCard {
  id: string;
  contentType: MediaKind;
  title: string;
  description: string;
  thumbnailUrl: string;
  /** Seconds. */
  duration: number | null;
  category: string;
  isFeatured: boolean;
  isPremium: boolean;
  price: number;
  currency: string;
  views: number | null;
  publishedAt: Date;
  /** Path inside the store's website, without the /site/[slug] prefix. */
  path: string;
}

/** Names used by older clients and links. */
const KIND_ALIASES: Record<string, MediaKind> = {
  VIDEO: "VIDEO",
  PHOTO_ALBUM: "PHOTO_ALBUM",
  GALLERY: "PHOTO_ALBUM",
  CONTENT: "CONTENT",
  BLOG: "BLOG",
  ARTICLE: "BLOG",
  PODCAST: "PODCAST",
};
export const toMediaKind = (value: unknown): MediaKind | null =>
  KIND_ALIASES[String(value || "").toUpperCase()] || null;

export function mediaPath(kind: MediaKind, id: string, slug?: string | null) {
  if (kind === "BLOG") return `/blog/listings/${slug || id}`;
  if (kind === "PODCAST") return `/blog/podcasts/${id}`;
  return `/media/products/${id}`;
}

/** The opening seconds of a paid episode, cut on the server. */
export const podcastPreviewUrl = (id: string) => `/api/content/stream?contentType=PODCAST&contentId=${id}&preview=1`;

// ---------------------------------------------------------------- what is public

export const publicVideoWhere = (companyId: string): Prisma.VideoWhereInput => ({ companyId, status: "PUBLISHED" });

/**
 * A scheduled item opens by itself when its time comes. Items saved before `status` existed only carry
 * `published`; the API keeps the two in step, so a draft made today never matches.
 */
export const publicContentWhere = (companyId: string, now = new Date()): Prisma.ContentWhereInput => ({
  companyId,
  OR: [
    {
      AND: [
        { OR: [{ status: "Published" }, { status: "Draft", published: true }] },
        { OR: [...isUnset("publishDate").OR, { publishDate: { lte: now } }] },
      ],
    },
    { status: "Scheduled", publishDate: { lte: now } },
  ],
});

export const publicPodcastWhere = (companyId: string, now = new Date()): Prisma.PodcastWhereInput => ({
  companyId,
  releaseDate: { lte: now },
});

export function isContentLive(item: { status: string; published: boolean; publishDate: Date | null }, now = new Date()) {
  if (item.status === "Published" || (item.status === "Draft" && item.published)) return !item.publishDate || item.publishDate <= now;
  return item.status === "Scheduled" && Boolean(item.publishDate && item.publishDate <= now);
}

// ---------------------------------------------------------------- what it costs

export interface Terms {
  isPremium: boolean;
  price: number;
  currency: string;
}
type Priced = { id?: string; isPremium?: boolean | null; price?: number | null; currency?: string | null } | null | undefined;

/** The first paid source wins: the item itself, then the album or article it is sold through. */
function termsOf(currency: string, ...sources: Priced[]): Terms {
  const paid = sources.find((s) => s?.isPremium && (s.price || 0) > 0);
  return paid
    ? { isPremium: true, price: paid.price || 0, currency: paid.currency || currency }
    : { isPremium: false, price: 0, currency };
}

/** Paid articles that carry an album. Their price covers the album's videos and photos. */
async function paidArticlesFor(companyId: string, videoAlbumIds: string[], photoAlbumIds: string[]) {
  const video = new Map<string, Priced>();
  const photo = new Map<string, Priced>();
  if (videoAlbumIds.length + photoAlbumIds.length === 0) return { video, photo };
  const rows = await prisma.blog.findMany({
    where: {
      companyId,
      isPremium: true,
      isDeleted: false,
      price: { gt: 0 },
      OR: [{ videoAlbumId: { in: videoAlbumIds } }, { photoAlbumId: { in: photoAlbumIds } }],
    },
    select: { id: true, videoAlbumId: true, photoAlbumId: true, isPremium: true, price: true, currency: true },
    orderBy: { createdAt: "asc" },
    take: 500,
  });
  for (const row of rows) {
    if (row.videoAlbumId && !video.has(row.videoAlbumId)) video.set(row.videoAlbumId, row);
    if (row.photoAlbumId && !photo.has(row.photoAlbumId)) photo.set(row.photoAlbumId, row);
  }
  return { video, photo };
}

// ---------------------------------------------------------------- lists

/** Case-insensitive filters reach MongoDB as a pattern, so "(" would fail and ".*" would match everything. */
const literal = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Older uploads saved the video file as its own poster, which no browser can show as a picture. */
export const posterOf = (url?: string | null) =>
  url && !/\.(mp4|m4v|mov|webm|m3u8|mp3|m4a|wav)(\?|$)/i.test(url) ? url : "";

export interface CatalogueFilters {
  type?: MediaKind | "ALL";
  search?: string;
  category?: string;
  featured?: boolean;
  /** Newest items read from each kind. */
  limit?: number;
}

/** Everything a visitor may see, newest first. */
export async function listPublicMedia(
  company: { id: string; currency?: string | null },
  { type = "ALL", search = "", category = "", featured = false, limit = 12 }: CatalogueFilters = {},
): Promise<MediaCard[]> {
  const now = new Date();
  const currency = company.currency || "KES";
  const companyId = company.id;
  const wants = (kind: MediaKind) => type === "ALL" || type === kind;
  const has = (text: string) => ({ contains: literal(text.slice(0, 100)), mode: "insensitive" as const });
  const find = (...fields: string[]) => (search ? [{ OR: fields.map((f) => ({ [f]: has(search) })) }] : []);
  const same = { equals: category, mode: "insensitive" as const };
  const none = Promise.resolve([] as any[]);

  const [videos, blogs, contents, albums, podcasts] = await Promise.all([
    wants("VIDEO")
      ? prisma.video.findMany({
          where: {
            ...publicVideoWhere(companyId),
            AND: [
              ...find("title", "description"),
              ...(category ? [{ tags: { hasSome: [category, category.toLowerCase()] } }] : []),
              ...(featured ? [{ tags: { has: "featured" } }] : []),
            ] as any,
          },
          include: { mediaAsset: { select: { thumbnailUrl: true, duration: true, metadata: true } } },
          orderBy: { createdAt: "desc" },
          take: limit,
        })
      : none,
    wants("BLOG")
      ? prisma.blog.findMany({
          where: {
            ...publicBlogWhere(companyId),
            AND: [
              ...find("title", "excerpt"),
              ...(category ? [{ OR: [{ category: same }, { categories: { hasSome: [category, category.toLowerCase()] } }] }] : []),
              ...(featured ? [{ isFeature: true }] : []),
            ] as any,
          },
          select: {
            id: true, slug: true, title: true, excerpt: true, coverImage: true, isFeature: true, isPremium: true,
            price: true, currency: true, category: true, categories: true, publishedAt: true, createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: limit,
        })
      : none,
    wants("CONTENT")
      ? prisma.content.findMany({
          where: {
            ...publicContentWhere(companyId, now),
            AND: [
              ...find("title", "description"),
              ...(category ? [{ OR: [{ category: same }, { tags: { hasSome: [category, category.toLowerCase()] } }] }] : []),
              ...(featured ? [{ tags: { has: "featured" } }] : []),
            ] as any,
          },
          include: {
            videoAlbum: { select: { videos: { where: { status: "PUBLISHED" }, take: 1, select: { mediaAsset: { select: { thumbnailUrl: true } } } } } },
            photoAlbum: { select: { isPremium: true, price: true, photos: { take: 1, select: { mediaAsset: { select: { url: true, thumbnailUrl: true } } } } } },
          },
          orderBy: { createdAt: "desc" },
          take: limit,
        })
      : none,
    wants("PHOTO_ALBUM")
      ? prisma.photoAlbum.findMany({
          where: {
            companyId,
            AND: [
              ...find("title", "description"),
              ...(category ? [{ tags: { hasSome: [category, category.toLowerCase()] } }] : []),
              ...(featured ? [{ tags: { has: "featured" } }] : []),
            ] as any,
          },
          include: { photos: { take: 1, include: { mediaAsset: { select: { url: true, thumbnailUrl: true } } } } },
          orderBy: { createdAt: "desc" },
          take: limit,
        })
      : none,
    wants("PODCAST")
      ? prisma.podcast.findMany({
          where: {
            ...publicPodcastWhere(companyId, now),
            AND: [
              ...find("title", "description"),
              ...(category ? [{ productCategory: { is: { name: same } } }] : []),
              ...(featured ? [{ isFeatured: true }] : []),
            ] as any,
          },
          include: { productCategory: { select: { name: true } } },
          orderBy: { releaseDate: "desc" },
          take: limit,
        })
      : none,
  ]);

  const paid = await paidArticlesFor(
    companyId,
    [...videos.map((v) => v.albumId), ...contents.map((c) => c.videoAlbumId)].filter(Boolean),
    [...albums.map((a) => a.id), ...contents.map((c) => c.photoAlbumId)].filter(Boolean),
  );

  const cards: MediaCard[] = [
    ...videos
      .filter((v) => evaluateMediaRights(v.mediaAsset?.metadata, now).allowed)
      .map((v) => ({
        id: v.id,
        contentType: "VIDEO" as const,
        title: v.title || "Untitled video",
        description: v.description || "",
        thumbnailUrl: posterOf(v.mediaAsset?.thumbnailUrl),
        duration: v.mediaAsset?.duration || null,
        category: (v.tags || []).find((t: string) => t !== "featured" && t !== "default") || "Video",
        isFeatured: Boolean(v.tags?.includes("featured")),
        ...termsOf(currency, v, paid.video.get(v.albumId)),
        views: v.views || 0,
        publishedAt: v.createdAt,
        path: mediaPath("VIDEO", v.id),
      })),
    ...blogs.map((b) => ({
      id: b.id,
      contentType: "BLOG" as const,
      title: b.title,
      description: b.excerpt || "",
      thumbnailUrl: b.coverImage || "",
      duration: null,
      category: b.category || b.categories?.[0] || "Article",
      isFeatured: Boolean(b.isFeature),
      ...termsOf(currency, b),
      views: null,
      publishedAt: b.publishedAt || b.createdAt || now,
      path: mediaPath("BLOG", b.id, b.slug),
    })),
    ...contents.map((c) => ({
      id: c.id,
      contentType: "CONTENT" as const,
      title: c.title,
      description: c.description || c.excerpt || "",
      thumbnailUrl:
        posterOf(c.thumbnailUrl) ||
        posterOf(c.videoAlbum?.videos?.[0]?.mediaAsset?.thumbnailUrl) ||
        c.photoAlbum?.photos?.[0]?.mediaAsset?.thumbnailUrl ||
        c.photoAlbum?.photos?.[0]?.mediaAsset?.url ||
        "",
      duration: c.duration || null,
      category: c.category || (c.videoAlbumId ? "Video" : c.photoAlbumId ? "Gallery" : "Feature"),
      isFeatured: Boolean(c.tags?.includes("featured")),
      ...termsOf(currency, c, c.photoAlbum, paid.video.get(c.videoAlbumId), paid.photo.get(c.photoAlbumId)),
      views: null,
      publishedAt: c.publishDate || c.createdAt,
      path: mediaPath("CONTENT", c.id),
    })),
    ...albums
      .filter((a) => a.photos?.length > 0)
      .map((a) => ({
        id: a.id,
        contentType: "PHOTO_ALBUM" as const,
        title: a.title,
        description: a.description || "",
        thumbnailUrl: a.photos?.[0]?.mediaAsset?.thumbnailUrl || a.photos?.[0]?.mediaAsset?.url || "",
        duration: null,
        category: "Gallery",
        isFeatured: Boolean(a.tags?.includes("featured")),
        ...termsOf(currency, a, paid.photo.get(a.id)),
        views: null,
        publishedAt: a.createdAt,
        path: mediaPath("PHOTO_ALBUM", a.id),
      })),
    ...podcasts.map((p) => ({
      id: p.id,
      contentType: "PODCAST" as const,
      title: p.title,
      description: p.description || "",
      thumbnailUrl: p.coverImageUrl || "",
      duration: p.duration || null,
      category: p.productCategory?.name || "Podcast",
      isFeatured: Boolean(p.isFeatured),
      ...termsOf(currency, p),
      views: null,
      publishedAt: p.releaseDate,
      path: mediaPath("PODCAST", p.id),
    })),
  ];
  return cards.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}

// ---------------------------------------------------------------- one item

export interface MediaItem extends Terms {
  id: string;
  kind: MediaKind;
  companyId: string;
  title: string;
  description: string;
  image: string;
  duration: number | null;
  tags: string[];
  /** Visitors may open it. Staff may open it either way. */
  isPublic: boolean;
  membersOnly: boolean;
  rightsReason: string | null;
  rightsStatus: string;
  /** Not for the browser: hand it out through playback only, after the access check. */
  mediaUrl: string | null;
  /** Not for the browser until access is checked. */
  photos: Array<{ id: string; url: string; title: string }>;
  photoCount: number;
  videoAlbumId: string | null;
  /** Buying any of these also opens this item: the article or album it is sold through. */
  soldThrough: string[];
}

const idsOf = (...sources: Priced[]) => sources.map((s) => s?.id).filter((x): x is string => Boolean(x));

/** Loads an item by id. With `companyId` it must also belong to that store. */
export async function getMediaItem(kind: MediaKind, id: unknown, companyId?: string): Promise<MediaItem | null> {
  if (!isValidObjectId(id as string)) return null;
  const where = { id: id as string, ...(companyId ? { companyId } : {}) };
  const store = { select: { currency: true } };
  const now = new Date();
  const base = {
    membersOnly: false,
    rightsReason: null as string | null,
    rightsStatus: "ACTIVE",
    mediaUrl: null as string | null,
    photos: [] as MediaItem["photos"],
    photoCount: 0,
    videoAlbumId: null as string | null,
    duration: null as number | null,
    tags: [] as string[],
    soldThrough: [] as string[],
  };
  const toPhotos = (rows: any[] = [], fallback: string) =>
    rows
      .filter((p) => p.mediaAsset?.url)
      .map((p) => ({ id: p.id, url: p.mediaAsset.url as string, title: p.altText || p.title || fallback }));

  if (kind === "VIDEO") {
    const v = await prisma.video.findFirst({ where, include: { mediaAsset: true, company: store } });
    if (!v?.companyId) return null;
    const rights = evaluateMediaRights(v.mediaAsset?.metadata, now);
    const paid = await paidArticlesFor(v.companyId, [v.albumId], []);
    return {
      ...base,
      id: v.id,
      kind,
      companyId: v.companyId,
      title: v.title || "Untitled video",
      description: v.description || "",
      image: posterOf(v.mediaAsset?.thumbnailUrl),
      duration: v.mediaAsset?.duration || null,
      tags: v.tags,
      isPublic: v.status === "PUBLISHED",
      rightsReason: rights.allowed ? null : rights.reason || "This video is not available.",
      rightsStatus: rights.status,
      mediaUrl: v.mediaAsset?.url || null,
      videoAlbumId: v.albumId,
      soldThrough: idsOf(paid.video.get(v.albumId)),
      ...termsOf(v.company?.currency || "KES", v, paid.video.get(v.albumId)),
    };
  }

  if (kind === "PHOTO_ALBUM") {
    const a = await prisma.photoAlbum.findFirst({
      where,
      include: { photos: { include: { mediaAsset: true }, orderBy: { createdAt: "asc" }, take: 300 }, company: store },
    });
    if (!a?.companyId) return null;
    const paid = await paidArticlesFor(a.companyId, [], [a.id]);
    const photos = toPhotos(a.photos, a.title);
    return {
      ...base,
      id: a.id,
      kind,
      companyId: a.companyId,
      title: a.title,
      description: a.description || "",
      image: a.photos[0]?.mediaAsset?.thumbnailUrl || photos[0]?.url || "",
      tags: a.tags,
      isPublic: true,
      photos,
      photoCount: photos.length,
      soldThrough: idsOf(paid.photo.get(a.id)),
      ...termsOf(a.company?.currency || "KES", a, paid.photo.get(a.id)),
    };
  }

  if (kind === "CONTENT") {
    const c = await prisma.content.findFirst({
      where,
      include: {
        company: store,
        videoAlbum: { include: { videos: { where: { status: "PUBLISHED" }, include: { mediaAsset: true }, orderBy: { createdAt: "asc" }, take: 1 } } },
        photoAlbum: { include: { photos: { include: { mediaAsset: true }, orderBy: { createdAt: "asc" }, take: 300 } } },
      },
    });
    if (!c) return null;
    const first = c.videoAlbum?.videos?.[0];
    // An item is only as open as the album it plays from.
    const rights = evaluateMediaRights(c.contentUrl ? null : first?.mediaAsset?.metadata, now);
    const paid = await paidArticlesFor(
      c.companyId,
      c.videoAlbumId ? [c.videoAlbumId] : [],
      c.photoAlbumId ? [c.photoAlbumId] : [],
    );
    const sellers: Priced[] = [
      c.photoAlbum,
      c.contentUrl ? null : first,
      c.videoAlbumId ? paid.video.get(c.videoAlbumId) : null,
      c.photoAlbumId ? paid.photo.get(c.photoAlbumId) : null,
    ];
    const photos = toPhotos(c.photoAlbum?.photos, c.title);
    return {
      ...base,
      id: c.id,
      kind,
      companyId: c.companyId,
      title: c.title,
      description: c.description || c.excerpt || "",
      image:
        posterOf(c.thumbnailUrl) ||
        posterOf(first?.mediaAsset?.thumbnailUrl) ||
        c.photoAlbum?.photos?.[0]?.mediaAsset?.thumbnailUrl ||
        photos[0]?.url ||
        "",
      duration: c.duration || first?.mediaAsset?.duration || null,
      tags: c.tags,
      isPublic: isContentLive(c, now),
      rightsReason: rights.allowed ? null : rights.reason || "This item is not available.",
      rightsStatus: rights.status,
      mediaUrl: c.contentUrl || first?.mediaAsset?.url || null,
      photos,
      photoCount: photos.length,
      videoAlbumId: c.videoAlbumId,
      soldThrough: idsOf(...sellers),
      ...termsOf(c.company?.currency || "KES", c, ...sellers),
    };
  }

  if (kind === "PODCAST") {
    const p = await prisma.podcast.findFirst({ where, include: { company: store } });
    if (!p) return null;
    return {
      ...base,
      id: p.id,
      kind,
      companyId: p.companyId,
      title: p.title,
      description: p.description || "",
      image: p.coverImageUrl || "",
      duration: p.duration || null,
      isPublic: p.releaseDate <= now,
      mediaUrl: p.audioUrl || null,
      ...termsOf(p.company?.currency || "KES", p),
    };
  }

  const b = await prisma.blog.findFirst({
    where,
    select: {
      id: true, companyId: true, title: true, excerpt: true, coverImage: true, tags: true, contentUrl: true, status: true,
      isDeleted: true, visibility: true, expiresAt: true, isPremium: true, price: true, currency: true, company: store,
    },
  });
  if (!b) return null;
  return {
    ...base,
    id: b.id,
    kind: "BLOG",
    companyId: b.companyId,
    title: b.title,
    description: b.excerpt || "",
    image: b.coverImage || "",
    tags: b.tags,
    isPublic:
      LIVE_STATUSES.includes(b.status) &&
      !b.isDeleted &&
      ["PUBLIC", "MEMBERS_ONLY"].includes(b.visibility) &&
      (!b.expiresAt || b.expiresAt > now),
    membersOnly: b.visibility === "MEMBERS_ONLY",
    mediaUrl: b.contentUrl || null,
    ...termsOf(b.company?.currency || "KES", b),
  };
}
