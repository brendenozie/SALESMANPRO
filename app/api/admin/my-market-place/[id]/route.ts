import { mayManageListing } from "@/lib/marketplace/listingAccess";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isWebsiteOnlyService } from "@/lib/marketplace/websiteOnly";
import { enforceMarketplaceAccess } from "@/lib/subscriptions/enforce-limits";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper to safely resolve route param in Next.js 15
async function resolveParamId(context: HandlerContext): Promise<string | null> {
  const params = await context.params;
  return params?.id || null;
}

// GET /api/admin/my-market-place/[id]
async function handleGetListing(req: Request, context: HandlerContext) {
  const id = await resolveParamId(context);
  if (!id || !isValidObjectId(id)) {
    return formatResponse(false, null, "Valid Listing ID is required", 400);
  }

  const listing = await prisma.marketplaceListings.findUnique({
    where: { id },
    include: {
      productCategory: true,
      myLocation: true,
      propertyType: true,
    },
  });

  if (!listing) {
    return formatResponse(false, null, "Listing not found", 404);
  }
  if (context.companyId && listing.companyId !== context.companyId) {
    return formatResponse(false, null, "Forbidden: cross-tenant access denied", 403);
  }

  return formatResponse(true, listing, "Listing fetched successfully", 200);
}

// PATCH/PUT /api/admin/my-market-place/[id]
async function handleUpdateListing(req: Request, context: HandlerContext) {
  const id = await resolveParamId(context);
  const companyId = context.companyId;
  if (!id) {
    return formatResponse(false, null, "Listing ID is required", 400);
  }

  const existing = await prisma.marketplaceListings.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Listing not found", 404);
  }
  if (companyId && existing.companyId !== companyId) {
    return formatResponse(false, null, "Forbidden: cross-tenant access denied", 403);
  }
  if (!mayManageListing(context.permissions, existing)) {
    return formatResponse(false, null, "Your role cannot change this kind of listing", 403);
  }

  // --- Subscription Plan Enforcement: Marketplace Access Gate ---
  // This route cannot change where a listing is shown, so website-only services stay exempt.
  if (existing.companyId && !isWebsiteOnlyService(existing)) {
    const marketCheck = await enforceMarketplaceAccess(existing.companyId);
    if (!marketCheck.allowed) {
      return formatResponse(false, { upgradeRequired: marketCheck.upgradeRequired }, marketCheck.message, 403);
    }
  }

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  // Allow updating relevant fields safely
  const updateData: any = {};
  const allowedFields = [
    "name", "description", "longDescription", "sellingPrice", "buyingPrice",
    "finalPrice", "discount", "tax", "shippingCost", "isAvailable", "status",
    "area", "bathrooms", "bedrooms", "studios", "amenities", "images", "videos",
    "category", "subCategory", "subCategoryName", "tags", "brand", "model",
    "color", "size", "weight", "condition", "dimensions", "material",
    "duration", "isOnOffer", "isFlashDeal", "isNewArrival", "isDiscounted", "isFeatured",
    "locationName", "latitude", "longitude", "locationId", "propertyTypeId",
    "contact", "email", "contactName", "bookingSlots", "hourlyRate", "minimumHours"
  ];

  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      updateData[field] = body[field];
    }
  }

  const updatedListing = await prisma.marketplaceListings.update({
    where: { id },
    data: updateData,
    include: {
      productCategory: true,
      myLocation: true,
      propertyType: true,
    }
  });

  // Invalidate relevant cache keys
  try {
    if (existing.companyId) {
      await cacheDel(`admin:my-market-place:${existing.companyId}:*`);
      await cacheDel(`property:detail:${id}`);
      await cacheDel(`property:availability:${id}`);
    }
  } catch (e) {
    console.error("Cache invalidation error:", e);
  }

  return formatResponse(true, updatedListing, "Listing updated successfully", 200);
}

// DELETE /api/admin/my-market-place/[id]
async function handleDeleteListing(req: Request, context: HandlerContext) {
  const id = await resolveParamId(context);
  if (!id) {
    return formatResponse(false, null, "Listing ID is required", 400);
  }

  const existing = await prisma.marketplaceListings.findUnique({ where: { id } });
  if (!existing) {
    return formatResponse(false, null, "Listing not found", 404);
  }
  if (context.companyId && existing.companyId !== context.companyId) {
    return formatResponse(false, null, "Forbidden: cross-tenant access denied", 403);
  }
  if (!mayManageListing(context.permissions, existing, "delete")) {
    return formatResponse(false, null, "Your role cannot change this kind of listing", 403);
  }

  // --- Subscription Plan Enforcement: Marketplace Access Gate ---
  // This route cannot change where a listing is shown, so website-only services stay exempt.
  if (existing.companyId && !isWebsiteOnlyService(existing)) {
    const marketCheck = await enforceMarketplaceAccess(existing.companyId);
    if (!marketCheck.allowed) {
      return formatResponse(false, { upgradeRequired: marketCheck.upgradeRequired }, marketCheck.message, 403);
    }
  }

  // Invariant Guard: Check if listing has historical order items
  const orderItemCount = await prisma.orderItem
    .count({
      where: { marketplaceListingId: id },
    })
    .catch(() => 0);

  if (orderItemCount > 0) {
    // Graceful Archive Invariant: Do not hard delete active inventory
    const archived = await prisma.marketplaceListings.update({
      where: { id },
      data: {
        status: "INACTIVE",
        isAvailable: false
      }
    });

    try {
      if (existing.companyId) {
        await cacheDel(`admin:my-market-place:${existing.companyId}:*`);
      }
    } catch (e) {}

    return formatResponse(
      true,
      archived,
      "Listing has active bookings or resident allocations. It has been archived and marked unavailable instead of permanently deleted.",
      200
    );
  }

  // Hard delete if safe
  await prisma.marketplaceListings.delete({
    where: { id }
  });

  try {
    if (existing.companyId) {
      await cacheDel(`admin:my-market-place:${existing.companyId}:*`);
    }
  } catch (e) {}

  return formatResponse(true, null, "Listing permanently removed", 200);
}

export const GET = withApiHandler(handleGetListing, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.view", "products.publish", "services.view", "services.manage", "property.view", "property.manage"], companyRecords: { id: "marketplaceListings", locationId: "location" } });
export const PATCH = withApiHandler(handleUpdateListing, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.edit", "products.publish", "services.manage", "property.manage"], companyRecords: { id: "marketplaceListings", locationId: "location" } });
export const PUT = withApiHandler(handleUpdateListing, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.edit", "products.publish", "services.manage", "property.manage"], companyRecords: { id: "marketplaceListings", locationId: "location" } });
export const DELETE = withApiHandler(handleDeleteListing, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.delete", "services.manage", "property.manage"], companyRecords: { id: "marketplaceListings", locationId: "location" } });
