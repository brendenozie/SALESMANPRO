import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/locations/route.ts
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/locations
// Fetches all locations
const getLocations = async (req: Request) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  
    const cacheKey = buildTenantCacheKey('unscoped', "properties-locations", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  const locations = await prisma.location.findMany({
    take: 200,
    include: {
      _count: { select: { marketplaceListings: true } },
      parent: { select: { id: true, name: true } },
    },
    orderBy: { name: "asc" },
  });

  try {
    if (locations) {
      await cacheSet(cacheKey, locations, 60);
    }
  } catch (e) {}

  const formattedLocations = locations.map((loc) => ({
    ...loc,
    propertyCount: loc._count.marketplaceListings,
    _count: undefined,
  }));

  try {
    if (formattedLocations) {
      await cacheSet(cacheKey, formattedLocations, 60);
    }  } catch (e) {}

  return formatResponse(true, formattedLocations, "Locations fetched successfully", 200);
};

// POST /api/locations
// Creates a new location
const createLocation = async (req: Request, context: { companyId?: string | null }) => {
  const auth = await verifyAuth(req);
  if (!auth.success) return formatResponse(false, null, auth.error, 401);

  const parsedBody = await parseJsonBody(req, portalPayloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const { name, description, latitude, longitude, parentLocationId } = parsedBody.data as any;

  if (!name) {
    return formatResponse(false, null, "Location name is required", 400);
  }

  // generate a slug from the name to satisfy the required 'slug' field in the Prisma schema
  const slug = String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const newLocation = await prisma.location.create({
    data: {
      name,
      slug,
      description,
      latitude,
      longitude,
      parentId: parentLocationId,
    },
  });

  // slug || adminSlug || 
    try {
      const scopeKey = context?.companyId || slug;
      await cacheDel(`tenant:${scopeKey}:properties-locations:*`);
      await cacheDel(`admin:properties-locations:*`);
    } catch (e) {}
    return formatResponse(true, newLocation, "Location created successfully", 201);
};

export const GET = withApiHandler(getLocations);
export const POST = withApiHandler(createLocation);
