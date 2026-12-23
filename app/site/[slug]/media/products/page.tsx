import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { publicBlogWhere } from "@/lib/blog/contentService";
import Link from "next/link";
import NewsletterSection from "@/components/site/NewsletterSection/NewsletterSection";
import { findCompanyCached } from "@/lib/company-fetcher";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    page?: string;
    search?: string;
    type?: string;
  }>;
}

export const revalidate = 60;

interface MediaCatalogCard {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  contentType: "VIDEO" | "ARTICLE" | "GALLERY" | "PODCAST" | "CONTENT" | "PRODUCT";
  price: number;
  currency: string;
  isPremium: boolean;
  createdAt: Date;
}

export default async function MediaCatalogPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { page, search, type } = await searchParams;

  const pageSize = 12;
  const pageNum = Math.max(1, parseInt(page || "1", 10) || 1);
  const typeFilter = (type || "ALL").toUpperCase();
  const searchTerm = (search || "").trim();

  const baseCompany = await findCompanyCached(slug, "lean");
  if (!baseCompany) notFound();

  const companyId = baseCompany.id;
  const currency = baseCompany.currency || "KES";
  const now = new Date();

  const [videos, blogs, photoAlbums, podcasts, contents, listings] = await Promise.all([
    typeFilter === "ALL" || typeFilter === "VIDEO"
      ? prisma.video.findMany({
        where: {
          companyId,
          status: "PUBLISHED",
          ...(searchTerm
            ? {
              OR: [
                { title: { contains: searchTerm, mode: "insensitive" } },
                { description: { contains: searchTerm, mode: "insensitive" } },
              ],
            }
            : {}),
        },
        include: { mediaAsset: { select: { thumbnailUrl: true } } },
        orderBy: { createdAt: "desc" },
        take: 30,
      })
      : Promise.resolve([]),
    typeFilter === "ALL" || typeFilter === "ARTICLE" || typeFilter === "BLOG"
      ? prisma.blog.findMany({
        where: {
          ...publicBlogWhere(companyId),
          ...(searchTerm
            ? {
              AND: [
                {
                  OR: [
                    { title: { contains: searchTerm, mode: "insensitive" } },
                    { excerpt: { contains: searchTerm, mode: "insensitive" } },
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
          isPremium: true,
          price: true,
          currency: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      })
      : Promise.resolve([]),
    typeFilter === "ALL" || typeFilter === "GALLERY"
      ? prisma.photoAlbum.findMany({
        where: {
          companyId,
          ...(searchTerm ? { title: { contains: searchTerm, mode: "insensitive" } } : {}),
        },
        include: {
          photos: {
            take: 1,
            include: { mediaAsset: { select: { url: true, thumbnailUrl: true } } },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      })
      : Promise.resolve([]),
    typeFilter === "ALL" || typeFilter === "PODCAST"
      ? prisma.podcast.findMany({
        where: {
          companyId,
          ...(searchTerm ? { title: { contains: searchTerm, mode: "insensitive" } } : {}),
        },
        select: {
          id: true,
          title: true,
          description: true,
          coverImageUrl: true,
          isPremium: true,
          price: true,
          currency: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      })
      : Promise.resolve([]),
    typeFilter === "ALL" || typeFilter === "CONTENT"
      ? prisma.content.findMany({
        where: {
          companyId,
          AND: [
            { OR: [{ published: true }, { status: "Published" }] },
            { OR: [{ publishDate: { isSet: false } }, { publishDate: null }, { publishDate: { lte: now } }] },
          ],
          ...(searchTerm ? { title: { contains: searchTerm, mode: "insensitive" } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      })
      : Promise.resolve([]),
    typeFilter === "ALL"
      ? prisma.marketplaceListings.findMany({
        where: {
          companyId,
          ...(searchTerm ? { name: { contains: searchTerm, mode: "insensitive" } } : {}),
        },
        select: {
          id: true,
          name: true,
          description: true,
          finalPrice: true,
          sellingPrice: true,
          images: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      })
      : Promise.resolve([]),
  ]);

  const allItems: MediaCatalogCard[] = [
    ...videos.map((v) => ({
      id: v.id,
      title: v.title || "Untitled Video",
      description: v.description || "",
      imageUrl: v.mediaAsset?.thumbnailUrl || "/images/default-video.jpg",
      contentType: "VIDEO" as const,
      price: 0,
      currency,
      isPremium: false,
      createdAt: v.createdAt,
    })),
    ...blogs.map((b) => ({
      id: b.id,
      title: b.title,
      description: b.excerpt || "",
      imageUrl: b.coverImage || "/images/default-media.jpg",
      contentType: "ARTICLE" as const,
      price: b.price || 0,
      currency: b.currency || currency,
      isPremium: Boolean(b.isPremium && (b.price || 0) > 0),
      createdAt: b.createdAt || new Date(0),
    })),
    ...photoAlbums.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description || "",
      imageUrl: a.photos?.[0]?.mediaAsset?.thumbnailUrl || a.photos?.[0]?.mediaAsset?.url || "/images/default-media.jpg",
      contentType: "GALLERY" as const,
      price: 0,
      currency,
      isPremium: false,
      createdAt: a.createdAt,
    })),
    ...podcasts.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description || "",
      imageUrl: p.coverImageUrl || "/images/default-media.jpg",
      contentType: "PODCAST" as const,
      price: p.price || 0,
      currency: p.currency || currency,
      isPremium: Boolean(p.isPremium && (p.price || 0) > 0),
      createdAt: p.createdAt,
    })),
    ...contents.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description || c.excerpt || "",
      imageUrl: c.thumbnailUrl || "/images/default-media.jpg",
      contentType: "CONTENT" as const,
      price: 0,
      currency,
      isPremium: false,
      createdAt: c.createdAt,
    })),
    ...listings.map((l: any) => {
      const firstImg = Array.isArray(l.images) && l.images.length > 0 ? (typeof l.images[0] === "string" ? l.images[0] : l.images[0]?.url) : "";
      const p = l.finalPrice ?? l.sellingPrice ?? 0;
      return {
        id: l.id,
        title: l.name,
        description: l.description || "",
        imageUrl: firstImg || "/images/default-media.jpg",
        contentType: "PRODUCT" as const,
        price: p,
        currency,
        isPremium: p > 0,
        createdAt: l.createdAt,
      };
    }),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const totalCount = allItems.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const pagedItems = allItems.slice((pageNum - 1) * pageSize, pageNum * pageSize);

  const tabs = [
    { key: "ALL", label: "All Media" },
    { key: "VIDEO", label: "Videos" },
    { key: "ARTICLE", label: "Articles" },
    { key: "GALLERY", label: "Galleries" },
    { key: "PODCAST", label: "Podcasts" },
  ];

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100 pt-28 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-violet-400 mb-2">
              {baseCompany.name}
            </p>
            <h1 className="text-3xl md:text-4xl font-black text-white">
              Media &amp; Entertainment Catalog
            </h1>
          </div>

          <form method="get" className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="type" value={typeFilter} />
            <input
              name="search"
              defaultValue={searchTerm}
              placeholder="Search videos, articles, galleries..."
              className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 w-64"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold transition"
            >
              Search
            </button>
          </form>
        </div>

        {/* Type filter tabs */}
        <div className="flex flex-wrap gap-2 mb-8">
          {tabs.map((tab) => {
            const active = typeFilter === tab.key;
            return (
              <Link
                key={tab.key}
                href={`/site/${slug}/media/products?type=${tab.key}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ""}`}
                className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition ${active
                  ? "bg-violet-600 text-white"
                  : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                  }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        {pagedItems.length === 0 ? (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/50 p-14 text-center">
            <p className="text-lg font-bold text-white mb-2">No media items found</p>
            <p className="text-sm text-slate-400">
              Try clearing your search or switching to another media category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {pagedItems.map((item) => (
              <Link
                key={`${item.contentType}-${item.id}`}
                href={`/site/${slug}/media/products/${item.id}`}
                className="group rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 hover:border-violet-500/60 transition flex flex-col"
              >
                <div className="relative aspect-video bg-slate-950 overflow-hidden">
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/75 text-[10px] font-bold uppercase tracking-wider text-white">
                    {item.contentType}
                  </span>
                  <span
                    className={`absolute top-3 right-3 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${item.isPremium ? "bg-amber-500 text-black" : "bg-emerald-500/90 text-black"
                      }`}
                  >
                    {item.isPremium ? `${item.currency} ${item.price.toLocaleString()}` : "Free"}
                  </span>
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <h3 className="font-bold text-white group-hover:text-violet-300 transition line-clamp-2 mb-1">
                    {item.title}
                  </h3>
                  {item.description && (
                    <p className="text-xs text-slate-400 line-clamp-2 mt-auto">
                      {item.description}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-3 mt-10">
            <Link
              href={`/site/${slug}/media/products?page=${Math.max(1, pageNum - 1)}&type=${typeFilter}`}
              className={`px-4 py-2 rounded-xl border border-slate-800 text-sm ${pageNum <= 1 ? "opacity-40 pointer-events-none" : "hover:bg-slate-800"
                }`}
            >
              Previous
            </Link>
            <span className="text-xs text-slate-400">
              Page {pageNum} of {totalPages}
            </span>
            <Link
              href={`/site/${slug}/media/products?page=${Math.min(totalPages, pageNum + 1)}&type=${typeFilter}`}
              className={`px-4 py-2 rounded-xl border border-slate-800 text-sm ${pageNum >= totalPages ? "opacity-40 pointer-events-none" : "hover:bg-slate-800"
                }`}
            >
              Next
            </Link>
          </div>
        )}
      </div>
      <NewsletterSection />
    </div>
  );
}
