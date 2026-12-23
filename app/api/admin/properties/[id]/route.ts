import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { ListingStatus } from "@prisma/client";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

function mapToListingStatus(rawStatus?: string | null): ListingStatus | undefined {
  if (!rawStatus) return undefined;
  const upper = String(rawStatus).toUpperCase();
  if (upper === "AVAILABLE" || upper === "ACTIVE" || upper === "PUBLISHED") return "ACTIVE";
  if (upper === "UNDER_OFFER") return "Under_Offer";
  if (upper === "SOLD") return "SOLD";
  if (upper === "RENTED") return "RENTED";
  if (upper === "DRAFT") return "DRAFT";
  if (upper === "PENDING") return "PENDING";
  return undefined;
}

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
    } catch (e) {}

    const property = await prisma.marketplaceListings.findFirst({
      where: { id, companyId },
      include: {
        productCategory: true,
        myLocation: true,
      },
    });

    if (!property) {
      return formatResponse(false, null, "Property not found", 404);
    }

    try {
      await cacheSet(cacheKey, property, 60);
    } catch (e) {}

    return formatResponse(true, property, "Property fetched successfully");
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] }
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

    const existing = await prisma.marketplaceListings.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Property not found", 404);
    }

    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    if (!(await ownsRecords(companyId, "location", body.locationId))) {
      return formatResponse(false, null, "Location not found for this company", 404);
    }

    const mappedStatus = mapToListingStatus(body.status);
    const updateData: any = {};

    if (body.title !== undefined || body.name !== undefined) updateData.name = body.title ?? body.name;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.finalPrice !== undefined || body.price !== undefined) {
      const p = Number(body.finalPrice ?? body.price);
      if (!Number.isNaN(p)) {
        updateData.finalPrice = p;
        updateData.sellingPrice = Number(body.sellingPrice ?? p);
      }
    }
    if (body.type !== undefined) updateData.type = body.type;
    if (mappedStatus !== undefined) {
      updateData.status = mappedStatus;
      updateData.isAvailable = mappedStatus === "ACTIVE" || mappedStatus === "RENT" || mappedStatus === "BUY";
    }
    if (body.productCategoryId !== undefined || body.categoryId !== undefined) {
      updateData.productCategoryId = body.productCategoryId ?? body.categoryId;
    }
    if (body.locationId !== undefined) updateData.locationId = body.locationId;
    if (body.locationName !== undefined || body.address !== undefined) {
      updateData.locationName = body.locationName ?? body.address;
    }
    if (typeof body.latitude === "number") updateData.latitude = body.latitude;
    if (typeof body.longitude === "number") updateData.longitude = body.longitude;
    if (body.bathrooms !== undefined) updateData.bathrooms = String(body.bathrooms);
    if (body.area !== undefined || body.areaSqFt !== undefined) {
      updateData.area = String(body.area ?? body.areaSqFt);
    }
    if (Array.isArray(body.images) || Array.isArray(body.photos)) {
      updateData.images = body.images ?? body.photos;
    }
    if (Array.isArray(body.features)) updateData.features = body.features;
    if (Array.isArray(body.amenities)) updateData.amenities = body.amenities;

    const updatedProperty = await prisma.marketplaceListings.update({
      where: { id },
      data: updateData,
      include: {
        productCategory: true,
        myLocation: true,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:properties:*`);
      await cacheDel(`admin:my-market-place:${companyId}:*`);
    } catch (e) {}

    return formatResponse(true, updatedProperty, "Property updated successfully");
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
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

    const existing = await prisma.marketplaceListings.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Property not found", 404);
    }

    await prisma.marketplaceListings.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${companyId}:properties:*`);
      await cacheDel(`admin:my-market-place:${companyId}:*`);
    } catch (e) {}

    return formatResponse(true, { id }, "Property deleted successfully");
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
