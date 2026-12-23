import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const slugify = (text: string) =>
  text
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "")
    .replace(/--+/g, "-");

  // GET /api/admin/travel-packages/[id]
  async function handleGET(_request: Request, context: HandlerContext) {
    const companyId = context.companyId;
    const id = context.params?.id;
    if (!companyId) return formatResponse(false, null, "Company context is required", 400);
    if (!id) return formatResponse(false, null, "Tour package ID is required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "travel-packages", { id });
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch { }

        const tourPackage = await prisma.tourPackage.findFirst({
          where: { id, companyId },
          include: {
            destinations: true,
            departures: { orderBy: { departureDate: "asc" } },
          },
        });

        if(!tourPackage) return formatResponse(false, null, "Tour package not found", 404);

        try {
          await cacheSet(cacheKey, tourPackage, 60);
        } catch {}

        return formatResponse(true, tourPackage);
      } catch (error: any) {
        console.error("Error fetching tour package:", error);
        return formatResponse(false, null, "Failed to fetch tour package", 500);
      }
    }

      // PUT /api/admin/travel-packages/[id]
      async function handlePUT(request: Request, context: HandlerContext) {
        const companyId = context.companyId;
        const id = context.params?.id;
        if (!companyId) return formatResponse(false, null, "Company context is required", 400);
        if (!id) return formatResponse(false, null, "Tour package ID is required", 400);

        try {
          const existing = await prisma.tourPackage.findFirst({
            where: { id, companyId },
            select: { id: true, slug: true },
          });
          if (!existing) {
            return formatResponse(false, null, "Tour package not found or unauthorized", 404);
          }

          const parsed_body = await parseJsonBody(request, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const {
            name,
            description,
            longDescription,
            duration,
            durationDays,
            durationNights,
            category,
            tourType,
            minParticipants,
            maxParticipants,
            price,
            childPrice,
            currency,
            departureLocation,
            returnLocation,
            difficulty,
            inclusions,
            exclusions,
            highlights,
            itinerary,
            cancellationPolicy,
            bookingMode,
            depositPercent,
            seasonalPricing,
            groupDiscounts,
            supplierCost,
            status,
            imageUrl,
            images,
            destinationIds,
          } = body;

          const validDestinationIds: string[] = Array.isArray(destinationIds)
            ? destinationIds.filter((destId: any) => typeof destId === "string" && /^[0-9a-fA-F]{24}$/.test(destId))
            : [];

          const updatedPackage = await prisma.$transaction(async (tx) => {
              if (Array.isArray(destinationIds)) {
                await tx.destination.updateMany({
                  where: { tourPackageId: id, companyId },
                  data: { tourPackageId: null },
                });
                if (validDestinationIds.length > 0) {
                  await tx.destination.updateMany({
                    where: { id: { in: validDestinationIds }, companyId },
                    data: { tourPackageId: id },
                  });
                }
              }

              return tx.tourPackage.update({
                where: { id },
                data: {
                  ...(name !== undefined && { name, slug: slugify(name) || existing.slug }),
                  ...(description !== undefined && { description }),
                  ...(longDescription !== undefined && { longDescription }),
                  ...(duration !== undefined && { duration }),
                  ...(durationDays !== undefined && { durationDays: parseInt(durationDays, 10) }),
                  ...(durationNights !== undefined && { durationNights: parseInt(durationNights, 10) }),
                  ...(category !== undefined && { category }),
                  ...(tourType !== undefined && { tourType }),
                  ...(minParticipants !== undefined && { minParticipants: parseInt(minParticipants, 10) }),
                  ...(maxParticipants !== undefined && { maxParticipants: parseInt(maxParticipants, 10) }),
                  ...(price !== undefined && { price: parseFloat(price) }),
                  ...(childPrice !== undefined && {
                    childPrice: childPrice === null || childPrice === "" ? null : parseFloat(childPrice),
                  }),
                  ...(currency !== undefined && { currency }),
                  ...(departureLocation !== undefined && { departureLocation }),
                  ...(returnLocation !== undefined && { returnLocation }),
                  ...(difficulty !== undefined && { difficulty }),
                  ...(Array.isArray(inclusions) && { inclusions }),
                  ...(Array.isArray(exclusions) && { exclusions }),
                  ...(Array.isArray(highlights) && { highlights }),
                  ...(itinerary !== undefined && { itinerary }),
                  ...(cancellationPolicy !== undefined && { cancellationPolicy }),
                  ...(bookingMode !== undefined && { bookingMode }),
                  ...(depositPercent !== undefined && { depositPercent: parseFloat(depositPercent) }),
                  ...(seasonalPricing !== undefined && { seasonalPricing }),
                  ...(groupDiscounts !== undefined && { groupDiscounts }),
                  ...(supplierCost !== undefined && {
                    supplierCost: supplierCost === null || supplierCost === "" ? 0 : parseFloat(supplierCost),
                  }),
                  ...(status !== undefined && { status }),
                  ...(imageUrl !== undefined && { imageUrl }),
                  ...(Array.isArray(images) && { images }),
                  ...(Array.isArray(destinationIds) && { destinationIds: validDestinationIds }),
                },
                include: { destinations: true, departures: true },
              });
            });

          try {
          await cacheDel(`tenant:${companyId}:travel-packages:*`);
          await cacheDel(`admin:travel-packages:${companyId}:*`);
        } catch { }

        return formatResponse(true, updatedPackage, "Tour package updated successfully");
      } catch (error: any) {
        console.error("Error updating tour package:", error);
        return formatResponse(false, null, "Failed to update tour package", 500);
      }
    }

      // DELETE /api/admin/travel-packages/[id]
      async function handleDELETE(_request: Request, context: HandlerContext) {
        const companyId = context.companyId;
        const id = context.params?.id;
        if (!companyId) return formatResponse(false, null, "Company context is required", 400);
        if (!id) return formatResponse(false, null, "Tour package ID is required", 400);

        try {
          const existing = await prisma.tourPackage.findFirst({
            where: { id, companyId },
            select: { id: true },
          });
          if (!existing) {
            return formatResponse(false, null, "Tour package not found or unauthorized", 404);
          }

          await prisma.$transaction(async (tx) => {
            await tx.destination.updateMany({
              where: { tourPackageId: id, companyId },
              data: { tourPackageId: null },
            });
            await tx.tourPackage.delete({ where: { id } });
          });

          try {
          await cacheDel(`tenant:${companyId}:travel-packages:*`);
          await cacheDel(`admin:travel-packages:${companyId}:*`);
        } catch { }

        return formatResponse(true, null, "Tour package deleted successfully");
      } catch (error: any) {
        console.error("Error deleting tour package:", error);
        return formatResponse(false, null, "Failed to delete tour package", 500);
      }
    }

    export const GET = withApiHandler(handleGET, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "tourPackage", destinationIds: "destination", tourPackageId: "tourPackage" },
    });

    export const PUT = withApiHandler(handlePUT, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { id: "tourPackage", destinationIds: "destination", tourPackageId: "tourPackage" },
    });

    export const DELETE = withApiHandler(handleDELETE, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { id: "tourPackage", destinationIds: "destination", tourPackageId: "tourPackage" },
    });
