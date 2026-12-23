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

  // GET /api/admin/travel-packages
  async function handleGET(_request: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Company context is required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "travel-packages", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch { }

        const tourPackages = await prisma.tourPackage.findMany({
          where: { companyId },
          take: 100,
          include: {
            destinations: true,
            departures: {
              orderBy: { departureDate: "asc" },
            },
          },
          orderBy: { createdAt: "desc" },
        });

            try {
              await cacheSet(cacheKey, tourPackages, 60);
        } catch {}

    return formatResponse(true, tourPackages);
      } catch (error: any) {
        console.error("Error fetching tour packages:", error);
        return formatResponse(false, null, "Failed to fetch tour packages", 500);
      }
    }

      // POST /api/admin/travel-packages
      async function handlePOST(request: Request, context: HandlerContext) {
        const companyId = context.companyId;
        if (!companyId) return formatResponse(false, null, "Company context is required", 400);

        try {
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

          if (!name || !description || !duration || price === undefined || !imageUrl) {
            return formatResponse(false, null, "Missing required fields: name, description, duration, price, imageUrl", 400);
          }

          const parsedPrice = parseFloat(price);
          if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
            return formatResponse(false, null, "Price must be a valid non-negative number", 400);
          }

          const validDestinationIds: string[] = Array.isArray(destinationIds)
            ? destinationIds.filter((id: any) => typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id))
            : [];

          const baseSlug = slugify(name) || `package-${Date.now()}`;
          const existingSlug = await prisma.tourPackage.findFirst({
            where: { companyId, slug: baseSlug },
            select: { id: true },
          });
          const uniqueSlug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

          const newTourPackage = await prisma.$transaction(async (tx) => {
            const newPackage = await tx.tourPackage.create({
              data: {
                companyId,
                name,
                slug: uniqueSlug,
                description,
                longDescription: longDescription || null,
                duration,
                durationDays: durationDays ? parseInt(durationDays, 10) : 1,
                durationNights: durationNights !== undefined ? parseInt(durationNights, 10) : 0,
                category: category || null,
                tourType: tourType || "GROUP",
                minParticipants: minParticipants ? parseInt(minParticipants, 10) : 1,
                maxParticipants: maxParticipants ? parseInt(maxParticipants, 10) : 20,
                price: parsedPrice,
                childPrice: childPrice !== undefined && childPrice !== null && childPrice !== "" ? parseFloat(childPrice) : null,
                currency: currency || "KES",
                departureLocation: departureLocation || null,
                returnLocation: returnLocation || null,
                difficulty: difficulty || null,
                inclusions: Array.isArray(inclusions) ? inclusions : [],
                exclusions: Array.isArray(exclusions) ? exclusions : [],
                highlights: Array.isArray(highlights) ? highlights : [],
                itinerary: Array.isArray(itinerary) ? itinerary : undefined,
                cancellationPolicy: cancellationPolicy || null,
                bookingMode: bookingMode || "INSTANT",
                depositPercent: depositPercent !== undefined ? parseFloat(depositPercent) : 0,
                ...(Array.isArray(seasonalPricing) && { seasonalPricing }),
                ...(Array.isArray(groupDiscounts) && { groupDiscounts }),
                ...(supplierCost !== undefined && supplierCost !== "" && { supplierCost: parseFloat(supplierCost) || 0 }),
                status: status || "DRAFT",
                imageUrl,
                images: Array.isArray(images) ? images : [],
                destinationIds: validDestinationIds,
              },
              include: { destinations: true, departures: true },
            });

              if (validDestinationIds.length > 0) {
                await tx.destination.updateMany({
                  where: { id: { in: validDestinationIds }, companyId },
                  data: { tourPackageId: newPackage.id },
                });
              }

              return newPackage;
            });

          try {
          await cacheDel(`tenant:${companyId}:travel-packages:*`);
          await cacheDel(`admin:travel-packages:${companyId}:*`);
        } catch { }

        return formatResponse(true, newTourPackage, "Tour package created successfully", 201);
      } catch (error: any) {
        console.error("Error creating tour package:", error);
        return formatResponse(false, null, "Failed to create tour package", 500);
      }
    }

    export const GET = withApiHandler(handleGET, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { destinationIds: "destination", tourPackageId: "tourPackage" },
    });

    export const POST = withApiHandler(handlePOST, {
      requireAuth: true,
      requireTenant: true,
      requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { destinationIds: "destination", tourPackageId: "tourPackage" },
    });
