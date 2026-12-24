import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { cacheGet, cacheSet } from "@/lib/cache";
import { extractListingId } from "@/lib/ghuba-slug";
import { findCompanyCached } from "@/lib/company-fetcher";
import { SEOService } from "@/lib/seo/seo-service";
import { podcastPreviewUrl } from "@/lib/media/catalogue";
import PodcastEpisodeClient from "./PodcastEpisodeClient";

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

/** Null until the release date. The date is checked on every visit, because the record is cached. */
async function getEpisodeRecord(companyId: string, id: string) {
  const episode = (await loadEpisode(companyId, id)) as any;
  return episode && new Date(episode.releaseDate) <= new Date() ? episode : null;
}

async function loadEpisode(companyId: string, id: string) {
  const cacheKey = `public:podcast-episode:${companyId}:${id}`;

  // 1. Check transient cache ring
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return cached;
  } catch { }

  // 2. Fetch from core store strictly scoped to companyId
  const realId = extractListingId(id);
  const orConditions: any[] = [
    { podcastId: id },
    { podcastId: realId },
  ];
  if (OBJECT_ID_RE.test(realId)) {
    orConditions.push({ id: realId });
  }

  const episode = await prisma.podcast.findFirst({
    where: {
      companyId,
      OR: orConditions,
    },
  });

  if (!episode) return null;

  // 3. Populate dynamic cache layer
  try {
    await cacheSet(cacheKey, episode, 300);
  } catch { }

  return episode;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) return { title: "Podcast Episode" };

  const episode = (await getEpisodeRecord(company.id, id)) as any;
  if (!episode) return { title: "Podcast Episode" };

  let requestHost: string | undefined;
  try {
    const h = await headers();
    requestHost = h.get("x-requested-host") || h.get("host") || undefined;
  } catch { }

  const seoRes = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "ARTICLE",
    currentPath: `/blog/podcasts/${episode.podcastId || episode.id}`,
    requestHost,
    tenant: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      domain: company.domain,
      logoUrl: company.logoUrl || company.logo,
    },
    entity: {
      name: episode.title,
      description: episode.description || undefined,
      image: episode.coverImageUrl || undefined,
      publishedAt: episode.releaseDate
        ? new Date(episode.releaseDate).toISOString()
        : new Date(episode.createdAt).toISOString(),
      updatedAt: episode.updatedAt ? new Date(episode.updatedAt).toISOString() : undefined,
    },
  });

  return seoRes.metadata;
}

export default async function PodcastEpisodePage({ params }: PageProps) {
  const { slug, id } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) {
    notFound();
  }

  const episode = (await getEpisodeRecord(company.id, id)) as any;
  if (!episode) {
    notFound();
  }

  // Parse Date time stamps prior to passing context across server-client boundaries
  const serializedEpisode = {
    id: episode.id,
    title: episode.title,
    slug: episode.podcastId || episode.id,
    description: episode.description ?? null,
    // A paid recording never reaches the page. The player asks for it once access is confirmed.
    audioUrl: episode.isPremium && episode.price > 0 ? podcastPreviewUrl(episode.id) : episode.audioUrl,
    coverImage: episode.coverImageUrl ?? null,
    coverImageUrl: episode.coverImageUrl ?? null,
    duration: episode.duration ?? null,
    publishedAt: episode.releaseDate ? new Date(episode.releaseDate).toISOString() : null,
    createdAt: new Date(episode.createdAt).toISOString(),
    episodeNumber: episode.episodeNumber ?? null,
    seasonNumber: null,
    companyId: episode.companyId,
    isPremium: Boolean(episode.isPremium),
    price: episode.price ?? 0,
    currency: episode.currency ?? "KES",
    previewDuration: episode.previewDuration ?? 30,
  };

  return <PodcastEpisodeClient episode={serializedEpisode} />;
}