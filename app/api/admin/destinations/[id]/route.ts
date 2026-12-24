import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { clearTravelCaches } from "@/lib/travel/packages";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/destinations/[id]
async function getDestination(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  if (!companyId) return formatResponse(false, null, "Company context is required", 400);
  if (!id) return formatResponse(false, null, "Destination ID is required", 400);

    const cacheKey = buildTenantCacheKey(companyId, "destinations", { id });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch { }

    const destination = await prisma.destination.findFirst({
      where: { id, companyId },
      include: { location: true },
    });

    if(!destination) {
      return formatResponse(false, null, "Destination not found", 404);
    }

  try {
    await cacheSet(cacheKey, { data: destination }, 60);
  } catch { }

  return formatResponse(true, { data: destination }, null, 200);
}

  // PATCH /api/admin/destinations/[id]
  async function updateDestination(req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    if (!companyId) return formatResponse(false, null, "Company context is required", 400);
    if (!id) return formatResponse(false, null, "Destination ID is required", 400);

    const existing = await prisma.destination.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Destination not found or unauthorized", 404);
    }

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

    const updatedDestination = await prisma.destination.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(country !== undefined && { country }),
        ...(continent !== undefined && { continent }),
        ...(description !== undefined && { description }),
        ...(longDescription !== undefined && { longDescription }),
        ...(bannerImage !== undefined && { bannerImage }),
        ...(Array.isArray(images) && { images }),
        ...(Array.isArray(activities) && { activities }),
        ...(bestTimeToVisit !== undefined && { bestTimeToVisit }),
        ...(averageRating !== undefined && {
          averageRating: averageRating === null ? null : Number(averageRating),
        }),
        ...(published !== undefined && { published: Boolean(published) }),
        ...(locationId && { location: { connect: { id: locationId } } }),
      },
      include: { location: true },
    });

    try {
      await cacheDel(`tenant:${companyId}:destinations:*`);
      await clearTravelCaches(companyId);
    } catch { }

    return formatResponse(true, { data: updatedDestination }, null, 200);
  }

    // DELETE /api/admin/destinations/[id]
    async function deleteDestination(_req: Request, context: HandlerContext) {
      const companyId = context.companyId;
      const id = context.params?.id;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
      if (!companyId) return formatResponse(false, null, "Company context is required", 400);
      if (!id) return formatResponse(false, null, "Destination ID is required", 400);

      const existing = await prisma.destination.findFirst({
        where: { id, companyId },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Destination not found or unauthorized", 404);
      }

      await prisma.destination.delete({
        where: { id },
      });

      try {
        await cacheDel(`tenant:${companyId}:destinations:*`);
        await clearTravelCaches(companyId);
      } catch { }

      return formatResponse(true, { message: "Destination deleted successfully" }, null, 200);
    }

    export const GET = withApiHandler(getDestination, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "destination", locationId: "location" },
    });

    export const PATCH = withApiHandler(updateDestination, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { id: "destination", locationId: "location" },
    });

    export const DELETE = withApiHandler(deleteDestination, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { id: "destination", locationId: "location" },
    });
