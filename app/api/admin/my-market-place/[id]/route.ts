import { mayManageListing } from "@/lib/marketplace/listingAccess";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isWebsiteOnlyService } from "@/lib/marketplace/websiteOnly";
import { enforceMarketplaceAccess } from "@/lib/subscriptions/enforce-limits";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { isVehicleBusiness } from "@/lib/automotive/business";
import { vehicleStatusFields } from "@/lib/automotive/vehicleStatus";
import { refreshVehiclePages } from "@/lib/automotive/refresh";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper to safely resolve route param in Next.js 15
async function resolveParamId(context: HandlerContext): Promise<string | null> {
  const params = await context.params;
  return params?.id || null;
}

/** The company, when the listing is one of a dealership's vehicles. */
async function dealershipOf(listing: { companyId: string | null; itemType: string }) {
  if (!listing.companyId || listing.itemType === "SERVICE") return null;
  const company = await prisma.company.findUnique({ where: { id: listing.companyId }, select: { id: true, slug: true, category: true, variant: true } });
  return isVehicleBusiness(company) ? company : null;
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

  // Staff who sell vehicles see what they cost only if they also price them or see finances.
  const hideCosts = !["products.edit", "finance.view", "reports.finance"].some((p) => context.permissions?.includes(p as any)) && (await dealershipOf(listing));
  return formatResponse(true, hideCosts ? { ...listing, buyingPrice: 0, reconCost: 0, profitMargin: 0 } : listing, "Listing fetched successfully", 200);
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

  // A vehicle changes stage through /api/admin/automotive/status or a deal, so a held one cannot be put back on sale here.
  const dealership = await dealershipOf(existing);
  if (dealership) {
    delete updateData.status;
    delete updateData.isAvailable;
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
    if (dealership) await refreshVehiclePages(dealership, id);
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

  // A vehicle that customers asked about, drove or bought is part of the dealership's records.
  const dealership = await dealershipOf(existing);
  if (dealership) {
    const where = { companyId: dealership.id, propertyId: id };
    const [deals, open, drives, inquiries] = await Promise.all([
      prisma.offerContract.count({ where }),
      prisma.offerContract.count({ where: { ...where, status: { in: ["Pending", "Accepted"] } } }),
      prisma.showing.count({ where }),
      prisma.inquiry.count({ where }),
    ]);
    if (open) return formatResponse(false, null, "This vehicle has an open deal. Complete or cancel it first", 409);
    if (deals || drives || inquiries) {
      const archived = await prisma.marketplaceListings.update({ where: { id }, data: vehicleStatusFields("ARCHIVED") });
      await refreshVehiclePages(dealership, id);
      return formatResponse(true, archived, "This vehicle has customer records, so it was archived instead of deleted.", 200);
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
    if (dealership) await refreshVehiclePages(dealership, id);
  } catch (e) {}

  return formatResponse(true, null, "Listing permanently removed", 200);
}

export const GET = withApiHandler(handleGetListing, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.view", "products.publish", "services.view", "services.manage", "property.view", "property.manage"], companyRecords: { id: "marketplaceListings", locationId: "location" } });
export const PATCH = withApiHandler(handleUpdateListing, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.edit", "products.publish", "services.manage", "property.manage"], companyRecords: { id: "marketplaceListings", locationId: "location" } });
export const PUT = withApiHandler(handleUpdateListing, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.edit", "products.publish", "services.manage", "property.manage"], companyRecords: { id: "marketplaceListings", locationId: "location" } });
export const DELETE = withApiHandler(handleDeleteListing, { requireAuth: true, requireTenant: true, requiredPermissions: ["products.delete", "services.manage", "property.manage"], companyRecords: { id: "marketplaceListings", locationId: "location" } });
