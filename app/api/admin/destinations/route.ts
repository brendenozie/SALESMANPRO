import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { clearTravelCaches } from "@/lib/travel/packages";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/destinations
async function getDestinations(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Company context is required", 400);

    const cacheKey = buildTenantCacheKey(companyId, "destinations", {});
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch { }

  const destinations = await prisma.destination.findMany({
    take: 200,
    where: { companyId },
    include: {
      location: true,
    },
    orderBy: { createdAt: "desc" },
  });

  try {
  await cacheSet(cacheKey, { data: destinations }, 60);
} catch { }

return formatResponse(true, { data: destinations }, null, 200);
}

  // POST /api/admin/destinations
  async function createDestination(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Company context is required", 400);

    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      name,
      country,
      continent,
      description,
      longDescription,
      bannerImage,
      images,
      activities,
      bestTimeToVisit,
      averageRating,
      published,
      locationId,
    } = body;

      if (!name || !country || !continent || !description) {
        return formatResponse(false, null, "Name, country, continent and description are required", 400);
      }

      const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `dest-${Date.now()}`;
      const existing = await prisma.destination.findFirst({
        where: { companyId, slug: baseSlug },
        select: { id: true },
      });
      const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

      // Every destination has a place record. Without one chosen, make its own, which is not one of the store's branches.
      const placeId = locationId || (await prisma.location.create({ data: { name, slug: `${baseSlug}-${Date.now().toString(36)}`, country, companyId }, select: { id: true } })).id;
      const newDestination = await prisma.destination.create({
        data: {
          name,
          slug,
          country,
          continent,
          description,
          longDescription: longDescription || null,
          bannerImage: bannerImage || "",
          images: Array.isArray(images) ? images : [],
          activities: Array.isArray(activities) ? activities : [],
          bestTimeToVisit: bestTimeToVisit || null,
          averageRating: averageRating !== undefined && averageRating !== null ? Number(averageRating) : null,
          published: Boolean(published),
          company: { connect: { id: companyId } },
          location: { connect: { id: placeId } },
        },
        include: { location: true },
      });

      try {
        await cacheDel(`tenant:${companyId}:destinations:*`);
        await clearTravelCaches(companyId);
      } catch { }

      return formatResponse(true, { data: newDestination }, null, 201);
    }

    export const GET = withApiHandler(getDestinations, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { locationId: "location" },
    });

    export const POST = withApiHandler(createDestination, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { locationId: "location" },
    });
