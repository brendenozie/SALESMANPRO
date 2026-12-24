import React from "react";
import type { Metadata } from "next";
import PodcastsClient from "./PodcastsClient";
import prisma from "@/server/db/prismadb";
import { cacheGet, cacheSet } from "@/lib/cache";
import { headers } from "next/headers";
import { findCompanyCached } from "@/lib/company-fetcher";
import { notFound } from "next/navigation";
import { SEOService } from "@/lib/seo/seo-service";
import { podcastPreviewUrl, publicPodcastWhere } from "@/lib/media/catalogue";

export type PodcastEpisode = {
  id: string;
  title: string;
  description: string | null;
  audioUrl: string;
  coverImage: string | null;
  duration: string | null; // e.g., "45:20"
  publishedAt: Date | string | null;
  createdAt: Date | string;
  episodeNumber: number | null;
  seasonNumber: number | null;
};

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

async function getPodcastEpisodes(page: number, limit: number, companyId: string) {
  const cacheKey = `public:podcasts:all:${companyId}:p-${page}`;
  
  
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return cached;
  } catch (e) {}

  const offset = (page - 1) * limit;

  const where = publicPodcastWhere(companyId);
  const [results, totalItems] = await Promise.all([
    prisma.podcast.findMany({
      where,
      orderBy: { releaseDate: "desc" },
      skip: offset,
      take: limit,
    }),
    prisma.podcast.count({ where })
  ]);

  const totalPages = Math.ceil(totalItems / limit);
  const payload = { results, totalItems, totalPages };

  try {
    await cacheSet(cacheKey, payload, 120); // 2 minute transient buffer
  } catch (e) {}

  return payload;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) return { title: "Podcasts" };

  let requestHost: string | undefined;
  try {
    const h = await headers();
    requestHost = h.get("x-requested-host") || h.get("host") || undefined;
  } catch {}

  const seoRes = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "BLOG",
    currentPath: "/blog/podcasts",
    requestHost,
    tenant: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      domain: company.domain,
      logoUrl: company.logoUrl || company.logo,
    },
    entity: {
      name: `${company.name} Podcasts`,
      description: `Listen to podcast episodes and audio stories from ${company.name}.`,
    },
  });

  return seoRes.metadata;
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default async function PodcastsPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const resolvedParams = await searchParams;

  const baseCompany = await findCompanyCached(slug, "lean");
  if (!baseCompany) notFound();

  const rawPage = typeof resolvedParams.page === "string" ? parseInt(resolvedParams.page, 10) : 1;
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = 12;

  const { results, totalItems, totalPages } = (await getPodcastEpisodes(page, limit, baseCompany.id)) as any;

  // Parse server datetime stamps cleanly prior to component hydrate boundaries
  const serializedEpisodes = (results as any[]).map((ep) => ({
    id: ep.id,
    title: ep.title,
    description: ep.description ?? null,
    // A paid recording never reaches the page: visitors get its opening seconds.
    audioUrl: ep.isPremium && ep.price > 0 ? podcastPreviewUrl(ep.id) : ep.audioUrl,
    coverImage: ep.coverImageUrl ?? null,
    duration: typeof ep.duration === "number" ? formatDuration(ep.duration) : ep.duration ?? null,
    publishedAt: ep.releaseDate ? new Date(ep.releaseDate).toISOString() : null,
    createdAt: new Date(ep.createdAt).toISOString(),
    episodeNumber: ep.episodeNumber ?? null,
    seasonNumber: null,
  }));

  return (
    <PodcastsClient
      episodes={serializedEpisodes}
      totalItems={totalItems}
      totalPages={totalPages}
      currentPage={page}
    />
  );
}