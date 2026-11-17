import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getTenantProductDetail, getTenantProductMetadata } from "@/lib/tenant-product-service";
import { extractListingId } from "@/lib/ghuba-slug";
import { findCompanyCached } from "@/lib/company-fetcher";
import MediaEntertainmentView from "./MediaEntertainmentView";
import NewsletterSection from "@/components/site/NewsletterSection/NewsletterSection";

export const revalidate = 60;

interface PageParams {
  slug: string;
  id: string;
}

interface PageProps {
  params: Promise<PageParams> | PageParams;
}

async function resolveMediaEntity(slug: string, rawId: string) {
  const company = await findCompanyCached(slug, "lean");
  if (!company) return null;

  const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawId);
  if (!isObjectId) return null;

  const companyId = company.id;
  const currency = company.currency || "KES";
  const now = new Date();

  // 1. Check Video
  const video = await prisma.video.findFirst({
    where: { id: rawId, companyId, status: "PUBLISHED" },
    include: { mediaAsset: true, album: true },
  });
  if (video) {
    const parentBlog = await prisma.blog.findFirst({
      where: { videoAlbumId: video.albumId, companyId },
      select: { isPremium: true, price: true, currency: true },
    });
    return {
      product: {
        id: video.id,
        contentType: "VIDEO",
        name: video.title || "Untitled Video",
        title: video.title || "Untitled Video",
        description: video.description || "",
        companyId,
        currency: parentBlog?.currency || currency,
        price: parentBlog?.isPremium ? parentBlog.price || 0 : 0,
        isPremium: Boolean(parentBlog?.isPremium && (parentBlog.price || 0) > 0),
        images: video.mediaAsset?.thumbnailUrl ? [video.mediaAsset.thumbnailUrl] : [],
        duration: video.mediaAsset?.duration || null,
        tags: video.tags || [],
      },
      related: [],
    };
  }

  // 2. Check Unified Content
  const content = await prisma.content.findFirst({
    where: {
      id: rawId,
      companyId,
      AND: [
        { OR: [{ published: true }, { status: "Published" }] },
        { OR: [{ publishDate: null }, { publishDate: { lte: now } }] },
      ],
    },
    include: {
      videoAlbum: { include: { videos: { include: { mediaAsset: true }, take: 1 } } },
      photoAlbum: { include: { photos: { include: { mediaAsset: true }, take: 1 } } },
    },
  });
  if (content) {
    const thumb =
      content.thumbnailUrl ||
      content.videoAlbum?.videos?.[0]?.mediaAsset?.thumbnailUrl ||
      content.photoAlbum?.photos?.[0]?.mediaAsset?.url ||
      "";
    return {
      product: {
        id: content.id,
        contentType: "CONTENT",
        name: content.title,
        title: content.title,
        description: content.description || content.excerpt || "",
        companyId,
        currency,
        price: 0,
        isPremium: false,
        images: thumb ? [thumb] : [],
        duration: content.duration || null,
        tags: content.tags || [],
      },
      related: [],
    };
  }

  // 3. Check Blog / Article
  const blog = await prisma.blog.findFirst({
    where: {
      id: rawId,
      companyId,
      status: "PUBLISHED",
      OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
    },
  });
  if (blog) {
    return {
      product: {
        id: blog.id,
        contentType: "BLOG",
        name: blog.title,
        title: blog.title,
        description: blog.excerpt || "",
        companyId,
        currency: blog.currency || currency,
        price: blog.isPremium ? blog.price || 0 : 0,
        isPremium: Boolean(blog.isPremium && (blog.price || 0) > 0),
        images: blog.coverImage ? [blog.coverImage] : [],
        tags: blog.tags || [],
      },
      related: [],
    };
  }

  // 4. Check Podcast
  const podcast = await prisma.podcast.findFirst({
    where: { id: rawId, companyId, status: "PUBLISHED" },
  });
  if (podcast) {
    return {
      product: {
        id: podcast.id,
        contentType: "PODCAST",
        name: podcast.title,
        title: podcast.title,
        description: podcast.description || "",
        companyId,
        currency: podcast.currency || currency,
        price: podcast.isPremium ? podcast.price || 0 : 0,
        isPremium: Boolean(podcast.isPremium && (podcast.price || 0) > 0),
        images: podcast.coverImage ? [podcast.coverImage] : [],
        duration: podcast.duration || null,
        tags: podcast.tags || [],
      },
      related: [],
    };
  }

  // 5. Fallback to marketplaceListings
  return getTenantProductDetail(slug, rawId);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolved = (params as any) instanceof Promise ? await params : (params as PageParams);
  const realId = extractListingId(resolved.id);
  const mediaData = await resolveMediaEntity(resolved.slug, realId);
  if (mediaData?.product) {
    return {
      title: mediaData.product.name || mediaData.product.title || "Media Detail",
      description: mediaData.product.description || undefined,
    };
  }
  return getTenantProductMetadata(resolved.slug, realId);
}

export default async function MediaDetailPage({ params }: PageProps) {
  const resolved = (params as any) instanceof Promise ? await params : (params as PageParams);
  const { slug, id } = resolved;
  if (!slug || !id) notFound();

  const realId = extractListingId(id);
  const data = await resolveMediaEntity(slug, realId);
  if (!data) notFound();

  return (
    <div>
      <MediaEntertainmentView media={data.product} related={data.related || []} />
      <NewsletterSection />
    </div>
  );
}
