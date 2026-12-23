import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/podcasts/route.ts

import prisma from "@/server/db/prismadb";
import { v4 as uuidv4 } from "uuid";

import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/podcasts
const getPodcasts = async (request: Request, context: { companyId?: string }) => {
  const searchParams = new URL(request.url).searchParams;
  const companyId = context.companyId;

  const whereClause: { companyId?: string } = {};
  if (companyId) {
    whereClause.companyId = companyId;
  }

  const cacheKey = buildTenantCacheKey(companyId, "podcasts", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const podcasts = await prisma.podcast.findMany({
    where: whereClause,
    take: 200,
    include: {
      productCategory: {
        include: {
          StoreCategory: true,
        },
      },
      tags: true,
    },
  });

  try {
    if (podcasts) {
      await cacheSet(cacheKey, podcasts, 60);
    }
  } catch (e) { }

  return formatResponse(true, podcasts, null, 200);
};

// POST /api/admin/podcasts
const createPodcast = async (request: Request, context: any) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId;
  const {
    title,
    description,
    audioUrl,
    duration,
    episodeNumber,
    releaseDate,
    categories,
    tags,
    coverImageUrl,
    isFeatured,
    creatorId,
    creatorType,
    isPremium,
    price,
    currency,
    previewDuration,
    media,
  } = body;

  if (
    !companyId ||
    !title ||
    !description ||
    !audioUrl ||
    !duration ||
    !episodeNumber ||
    !releaseDate ||
    !creatorId ||
    !creatorType
  ) {
    return formatResponse(
      false,
      null,
      "Missing required fields",
      400
    );
  }

  const parsedDuration = parseInt(duration, 10);
  const parsedEpisodeNumber = parseInt(episodeNumber, 10);

  if (
    isNaN(parsedDuration) ||
    parsedDuration <= 0 ||
    isNaN(parsedEpisodeNumber) ||
    parsedEpisodeNumber <= 0
  ) {
    return formatResponse(
      false,
      null,
      "Duration and episodeNumber must be positive integers",
      400
    );
  }

  const newPodcast = await prisma.podcast.create({
    data: {
      creatorId,
      creatorType,
      podcastId: `pod-${Date.now()}-${uuidv4().substring(0, 8)}`,
      title,
      description,
      audioUrl,
      duration: parsedDuration,
      episodeNumber: parsedEpisodeNumber,
      releaseDate: new Date(releaseDate),
      coverImageUrl: coverImageUrl || "",
      isFeatured: isFeatured || false,
      isPremium: isPremium !== undefined ? !!isPremium : false,
      price: price !== undefined ? parseFloat(price) : 0,
      currency: currency || "KES",
      previewDuration: previewDuration ? parseInt(previewDuration, 10) : undefined,
      media: media || undefined,
      company: {
        connect: { id: companyId },
      },
      productCategory: categories?.[0]
        ? {
          connect: { id: categories[0] },
        }
        : undefined,
      tags: {
        connect: tags ? tags.map((id: string) => ({ id })) : [],
      },
    },
    include: {
      productCategory: true,
      tags: true,
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:podcasts:*`);
    await cacheDel(`admin:podcasts:*`);
  } catch (e) { }
  return formatResponse(true, newPodcast, null, 201);
};

// Wrap handlers withApiHandler for consistent error handling
export const GET = withApiHandler(getPodcasts, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish"], companyRecords: { categories: "productCategory", podcastId: "podcast" } });
export const POST = withApiHandler(createPodcast, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"], companyRecords: { categories: "productCategory", podcastId: "podcast" } });
