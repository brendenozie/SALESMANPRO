import { ownsRecords } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { propertyStatusFields, toPropertyStage } from "@/lib/properties/propertyStatus";
import { findTeamMember, refreshPropertyPages } from "@/lib/properties/leads";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function refresh(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, slug: true } });
  if (company) await refreshPropertyPages(company);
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

    const stage = toPropertyStage(body.status);
    if (body.status !== undefined && !stage) {
      return formatResponse(false, null, "Unknown property status", 400);
    }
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
    if (stage) Object.assign(updateData, propertyStatusFields(stage));
    if (["SALE", "RENT"].includes(body.listingTransactionType)) {
      updateData.listingTransactionType = body.listingTransactionType;
      if (body.type === undefined) updateData.type = body.listingTransactionType === "RENT" ? "For Rent" : "For Sale";
    }
    if (typeof body.isFeatured === "boolean") updateData.isFeatured = body.isFeatured;
    // The agent is the contact shown on the listing, and receives its leads.
    if (body.agentId) {
      const agent = await findTeamMember(companyId, body.agentId);
      const user = agent && (await prisma.user.findUnique({ where: { id: agent.id }, select: { name: true, email: true, phone: true } }));
      if (!user) return formatResponse(false, null, "Agent not found", 404);
      Object.assign(updateData, { contactName: user.name, email: user.email, contact: user.phone });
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
      await refresh(companyId);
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

    // Offers, viewings, inquiries and managed units refer to the property. Keep it, off the website.
    const [offers, viewings, inquiries, blocks, orders] = await Promise.all([
      prisma.offerContract.count({ where: { companyId, propertyId: id } }),
      prisma.showing.count({ where: { companyId, propertyId: id } }),
      prisma.inquiry.count({ where: { companyId, propertyId: id } }),
      prisma.hostelBlock.count({ where: { companyId, propertyId: id } }),
      prisma.orderItem.count({ where: { marketplaceListingId: id } }),
    ]);
    if (offers + viewings + inquiries + blocks + orders > 0) {
      const archived = await prisma.marketplaceListings.update({ where: { id }, data: propertyStatusFields("ARCHIVED") });
      await refresh(companyId);
      return formatResponse(true, { id, archived: true, status: archived.status }, "This property has inquiries, viewings or offers, so it was archived instead of deleted");
    }
    await prisma.marketplaceListings.delete({ where: { id } });

    try {
      await refresh(companyId);
    } catch (e) {}

    return formatResponse(true, { id }, "Property deleted successfully");
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.manage"] }
);
