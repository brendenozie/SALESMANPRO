import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
  export const GET = withApiHandler(
    async (request: Request, context: HandlerContext) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
      }

      const { searchParams } = new URL(request.url);
      const categoryId = searchParams.get("categoryId");
      const locationId = searchParams.get("locationId");
      const agentId = searchParams.get("agentId");
      const status = searchParams.get("status");
      const type = searchParams.get("type");
      const minPrice = searchParams.get("minPrice");
      const maxPrice = searchParams.get("maxPrice");
      const searchTerm = searchParams.get("searchTerm");

      const where: any = {
        agent: { companyId },
      };

      if (categoryId) where.categoryId = categoryId;
      if (locationId) where.locationId = locationId;
      if (agentId) where.agentId = agentId;
      if (status) where.status = status;
      if (type) where.type = type;
      if (minPrice) where.price = { ...where.price, gte: parseFloat(minPrice) };
      if (maxPrice) where.price = { ...where.price, lte: parseFloat(maxPrice) };

      if (searchTerm) {
        where.OR = [
          { title: { contains: searchTerm, mode: "insensitive" } },
          { description: { contains: searchTerm, mode: "insensitive" } },
          { address: { contains: searchTerm, mode: "insensitive" } },
        ];
      }

      const cacheKey = buildTenantCacheKey(companyId, "properties", { categoryId, status, type });
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

            const properties = await prisma.property.findMany({
              take: 200,
              where,
              include: {
                category: true,
                location: true,
                agent: { select: { id: true, name: true, email: true } },
              },
      orderBy: { createdAt: "desc" },
    });

      try {
        await cacheSet(cacheKey, properties, 60);
  } catch (e) { }

return formatResponse(true, properties, "Properties fetched successfully");
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);

  export const POST = withApiHandler(
    async (request: Request, context: HandlerContext) => {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Tenant context is required", 403);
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


  if (!title || price === undefined || !categoryId || !locationId) {
    return formatResponse(false, null, "Missing required fields (title, price, categoryId, locationId)", 400);
  }

  const newProperty = await prisma.property.create({
    data: {
      title,
      description,
      price,
      currency,
      type,
      status,
      categoryId,
      locationId,
      agentId: agentId || context.user?.id,
      bedrooms,
      bathrooms,
      areaSqFt,
      plotSizeAcres,
      yearBuilt,
      address,
      photos: photos || [],
      features: features || [],
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:properties:*`);
  } catch (e) { }

  return formatResponse(true, newProperty, "Property created successfully", 201);
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);
