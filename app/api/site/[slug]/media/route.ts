import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveMediaProfile } from "@/lib/media/mediaProfile";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const { searchParams } = new URL(req.url);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "12", 10) || 12));
    const typeFilter = (searchParams.get("type") || "ALL").toUpperCase();
    const search = (searchParams.get("search") || "").trim();

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: {
        OR: [
          { slug },
          ...(isObjectId ? [{ id: slug }] : []),
        ],
      },
      select: { id: true, slug: true, name: true, currency: true, themeSettings: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });
    }

    const now = new Date();
    const companyId = company.id;

    const [videos, blogs, contents, photoAlbums, podcasts] = await Promise.all([
      typeFilter === "ALL" || typeFilter === "VIDEO"
        ? prisma.video.findMany({
            where: {
              companyId,
              status: "PUBLISHED",
              ...(search
                ? {
                    OR: [
                      { title: { contains: search, mode: "insensitive" } },
                      { description: { contains: search, mode: "insensitive" } },
                    ],
                  }
                : {}),
            },
            include: { mediaAsset: { select: { thumbnailUrl: true, duration: true } } },
            orderBy: { createdAt: "desc" },
            take: limit,
          })
        : Promise.resolve([]),
      typeFilter === "ALL" || typeFilter === "ARTICLE" || typeFilter === "BLOG"
        ? prisma.blog.findMany({
            where: {
              companyId,
              status: "PUBLISHED",
              OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
              ...(search
                ? {
                    AND: [
                      {
                        OR: [
                          { title: { contains: search, mode: "insensitive" } },
                          { excerpt: { contains: search, mode: "insensitive" } },
                        ],
                      },
                    ],
                  }
                : {}),
            },
            select: {
              id: true,
              title: true,
              excerpt: true,
              coverImage: true,
              isFeature: true,
              isPremium: true,
              price: true,
              currency: true,
              categories: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
            take: limit,
          })
        : Promise.resolve([]),
      typeFilter === "ALL" || typeFilter === "CONTENT"
        ? prisma.content.findMany({
            where: {
              companyId,
              AND: [
                { OR: [{ published: true }, { status: "Published" }] },
                { OR: [{ publishDate: null }, { publishDate: { lte: now } }] },
              ],
              ...(search
                ? {
                    OR: [
                      { title: { contains: search, mode: "insensitive" } },
                      { description: { contains: search, mode: "insensitive" } },
                    ],
                  }
                : {}),
            },
            orderBy: { createdAt: "desc" },
            take: limit,
          })
        : Promise.resolve([]),
      typeFilter === "ALL" || typeFilter === "GALLERY" || typeFilter === "PHOTO_ALBUM"
        ? prisma.photoAlbum.findMany({
            where: {
              companyId,
              ...(search ? { title: { contains: search, mode: "insensitive" } } : {}),
            },
            include: {
              photos: {
                take: 1,
                include: { mediaAsset: { select: { url: true, thumbnailUrl: true } } },
              },
            },
            orderBy: { createdAt: "desc" },
            take: limit,
          })
        : Promise.resolve([]),
      typeFilter === "ALL" || typeFilter === "PODCAST"
        ? prisma.podcast.findMany({
            where: {
              companyId,
              status: "PUBLISHED",
              ...(search ? { title: { contains: search, mode: "insensitive" } } : {}),
            },
            select: {
              id: true,
              title: true,
              description: true,
              coverImage: true,
              duration: true,
              isPremium: true,
              price: true,
              currency: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
            take: limit,
          })
        : Promise.resolve([]),
    ]);

    const items = [
      ...videos.map((v) => ({
        id: v.id,
        contentType: "VIDEO",
        title: v.title || "Untitled Video",
        description: v.description || "",
        thumbnailUrl: v.mediaAsset?.thumbnailUrl || "",
        duration: v.mediaAsset?.duration || null,
        isFeatured: v.tags?.includes("featured") || false,
        isPremium: false,
        price: 0,
        currency: company.currency || "KES",
        createdAt: v.createdAt,
      })),
      ...blogs.map((b) => ({
        id: b.id,
        contentType: "BLOG",
        title: b.title,
        description: b.excerpt || "",
        thumbnailUrl: b.coverImage || "",
        duration: null,
        isFeatured: Boolean(b.isFeature),
        isPremium: Boolean(b.isPremium),
        price: b.price || 0,
        currency: b.currency || company.currency || "KES",
        createdAt: b.createdAt,
      })),
      ...contents.map((c) => ({
        id: c.id,
        contentType: "CONTENT",
        title: c.title,
        description: c.description || c.excerpt || "",
        thumbnailUrl: c.thumbnailUrl || "",
        duration: c.duration || null,
        isFeatured: false,
        isPremium: false,
        price: 0,
        currency: company.currency || "KES",
        createdAt: c.createdAt,
      })),
      ...photoAlbums.map((a) => ({
        id: a.id,
        contentType: "PHOTO_ALBUM",
        title: a.title,
        description: a.description || "",
        thumbnailUrl: a.photos?.[0]?.mediaAsset?.thumbnailUrl || a.photos?.[0]?.mediaAsset?.url || "",
        duration: null,
        isFeatured: false,
        isPremium: false,
        price: 0,
        currency: company.currency || "KES",
        createdAt: a.createdAt,
      })),
      ...podcasts.map((p) => ({
        id: p.id,
        contentType: "PODCAST",
        title: p.title,
        description: p.description || "",
        thumbnailUrl: p.coverImage || "",
        duration: p.duration || null,
        isFeatured: false,
        isPremium: Boolean(p.isPremium),
        price: p.price || 0,
        currency: p.currency || company.currency || "KES",
        createdAt: p.createdAt,
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({
      success: true,
      data: items,
      mediaProfile: resolveMediaProfile(company.themeSettings),
    });
  } catch (error: any) {
    console.error("[PUBLIC_MEDIA_API_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load media catalog" },
      { status: 500 }
    );
  }
}
