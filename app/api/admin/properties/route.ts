import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { ListingStatus } from "@prisma/client";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

function mapToListingStatus(rawStatus?: string | null): ListingStatus {
  const upper = String(rawStatus || "").toUpperCase();
  if (upper === "AVAILABLE" || upper === "ACTIVE" || upper === "PUBLISHED") return "ACTIVE";
  if (upper === "UNDER_OFFER") return "Under_Offer";
  if (upper === "SOLD") return "SOLD";
  if (upper === "RENTED") return "RENTED";
  if (upper === "DRAFT") return "DRAFT";
  if (upper === "PENDING") return "PENDING";
  return "ACTIVE";
}

function serializePropertyListing(item: any) {
  return {
    id: item.id,
    companyId: item.companyId,
    title: item.name,
    name: item.name,
    description: item.description,
    price: item.finalPrice ?? item.sellingPrice ?? 0,
    finalPrice: item.finalPrice ?? item.sellingPrice ?? 0,
    sellingPrice: item.sellingPrice ?? item.finalPrice ?? 0,
    type: item.type,
    status: item.status,
    isAvailable: item.isAvailable,
    isFeatured: item.isFeatured,
    categoryId: item.productCategoryId,
    category: item.productCategory || item.category,
    locationId: item.locationId,
    location: item.myLocation,
    locationName: item.locationName,
    latitude: item.latitude,
    longitude: item.longitude,
    bedrooms: item.bedrooms,
    bathrooms: item.bathrooms,
    area: item.area,
    areaSqFt: item.area ? parseFloat(item.area) || null : null,
    photos: item.images,
    images: item.images,
    features: item.features,
    amenities: item.amenities,
    contactName: item.contactName,
    contact: item.contact,
    email: item.email,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export const GET = withApiHandler(
  async (request: Request, context: HandlerContext) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant context is required", 403);
    }

    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get("categoryId");
    const locationId = searchParams.get("locationId");
    const status = searchParams.get("status");
    const type = searchParams.get("type");
    const minPrice = searchParams.get("minPrice");
    const maxPrice = searchParams.get("maxPrice");
    const searchTerm = searchParams.get("searchTerm");

    const where: any = { companyId };

    if (categoryId) where.productCategoryId = categoryId;
    if (locationId) where.locationId = locationId;
    if (status) where.status = mapToListingStatus(status);
    if (type) where.type = type;
    if (minPrice) where.finalPrice = { ...where.finalPrice, gte: parseFloat(minPrice) };
    if (maxPrice) where.finalPrice = { ...where.finalPrice, lte: parseFloat(maxPrice) };

    if (searchTerm) {
      where.OR = [
        { name: { contains: searchTerm, mode: "insensitive" } },
        { description: { contains: searchTerm, mode: "insensitive" } },
        { locationName: { contains: searchTerm, mode: "insensitive" } },
      ];
    }

    const cacheKey = buildTenantCacheKey(companyId, "properties", {
      categoryId,
      locationId,
      status,
      type,
      minPrice,
      maxPrice,
      searchTerm,
    });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const listings = await prisma.marketplaceListings.findMany({
      take: 200,
      where,
      include: {
        productCategory: true,
        myLocation: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const properties = listings.map(serializePropertyListing);

    try {
      await cacheSet(cacheKey, properties, 60);
    } catch (e) {}

    return formatResponse(true, properties, "Properties fetched successfully");
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] }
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

    const name = body.title || body.name;
    const price = Number(body.finalPrice ?? body.price ?? body.sellingPrice);
    if (!name || Number.isNaN(price)) {
      return formatResponse(false, null, "Missing required fields (title/name, price)", 400);
    }

    if (!(await ownsRecords(companyId, "location", body.locationId))) {
      return formatResponse(false, null, "Location not found for this company", 404);
    }

    const mappedStatus = mapToListingStatus(body.status);
    const images = Array.isArray(body.images)
      ? body.images
      : Array.isArray(body.photos)
        ? body.photos
        : [];

    const newListing = await prisma.marketplaceListings.create({
      data: {
        companyId,
        name,
        description: body.description || "",
        category: body.category || "property",
        subCategory: body.subCategory || { name: "Property", type: "Real Estate" },
        type: body.type || "For Sale",
        status: mappedStatus,
        isAvailable: mappedStatus === "ACTIVE" || mappedStatus === "RENT" || mappedStatus === "BUY",
        sellingPrice: Number(body.sellingPrice ?? price),
        finalPrice: price,
        productCategoryId: body.productCategoryId || body.categoryId || undefined,
        locationId: body.locationId || undefined,
        locationName: body.locationName || body.address || undefined,
        latitude: typeof body.latitude === "number" ? body.latitude : undefined,
        longitude: typeof body.longitude === "number" ? body.longitude : undefined,
        bedrooms: Array.isArray(body.bedrooms) ? body.bedrooms : [],
        bathrooms: body.bathrooms !== undefined ? String(body.bathrooms) : undefined,
        area: body.area !== undefined ? String(body.area) : body.areaSqFt !== undefined ? String(body.areaSqFt) : undefined,
        images,
        features: Array.isArray(body.features) ? body.features : [],
        amenities: Array.isArray(body.amenities) ? body.amenities : [],
        contactName: body.contactName || context.user?.name || undefined,
        email: body.email || context.user?.email || undefined,
        contact: body.contact || undefined,
      },
      include: {
        productCategory: true,
        myLocation: true,
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:properties:*`);
      await cacheDel(`admin:my-market-place:${companyId}:*`);
    } catch (e) {}

    return formatResponse(true, serializePropertyListing(newListing), "Property created successfully", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
