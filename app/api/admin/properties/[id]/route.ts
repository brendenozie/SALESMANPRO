import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  export const GET = withApiHandler(
    async (_req: Request, context: HandlerContext) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
      }

      const id = context.params?.id;
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid property ID", 400);
      }

      const cacheKey = buildTenantCacheKey(companyId, "properties", { id });
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

            const property = await prisma.property.findFirst({
              where: { id, agent: { companyId } },
              include: {
                category: true,
                location: true,
                agent: { select: { id: true, name: true, email: true } },
              },
    });

  if (!property) {
    return formatResponse(false, null, "Property not found", 404);
  }

      try {
        await cacheSet(cacheKey, property, 60);
  } catch (e) { }

return formatResponse(true, property, "Property fetched successfully");
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);

  export const PUT = withApiHandler(
    async (request: Request, context: HandlerContext) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
      }

      const id = context.params?.id;
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid property ID", 400);
      }

      const existing = await prisma.property.findFirst({
        where: { id, agent: { companyId } },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Property not found", 404);
      }

          const parsed_body = await parseJsonBody(request, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const {
            title,
            description,
            price,
            currency,
            type,
            status,
            categoryId,
            locationId,
            agentId,
            bedrooms,
            bathrooms,
            areaSqFt,
            plotSizeAcres,
            yearBuilt,
            address,
            photos,
            features,
    } = body;

  const updatedProperty = await prisma.property.update({
    where: { id },
    data: {
      title,
      description,
      price,
      currency,
      type,
      status,
      categoryId,
      locationId,
      agentId,
      bedrooms,
      bathrooms,
      areaSqFt,
      plotSizeAcres,
      yearBuilt,
      address,
      photos,
      features,
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:properties:*`);
  } catch (e) { }

  return formatResponse(true, updatedProperty, "Property updated successfully");
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);

  export const DELETE = withApiHandler(
    async (_req: Request, context: HandlerContext) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
      }

      const id = context.params?.id;
      if (!isValidObjectId(id)) {
        return formatResponse(false, null, "Invalid property ID", 400);
      }

      const existing = await prisma.property.findFirst({
        where: { id, agent: { companyId } },
        select: { id: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Property not found", 404);
      }

      await prisma.property.delete({ where: { id } });

      try {
        await cacheDel(`tenant:${companyId}:properties:*`);
      } catch (e) { }

      return formatResponse(true, null, "Property deleted successfully");
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
