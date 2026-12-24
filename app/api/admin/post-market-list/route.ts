// app/api/admin/post-market-list/route.ts
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { revalidatePath } from "next/cache";
import { cacheDel } from "@/lib/cache";
import { sanitizePublicListingData } from "@/lib/marketplace/productListingPolicy";
import { isWebsiteOnlyService } from "@/lib/marketplace/websiteOnly";
import { enforceMarketplaceAccess, enforceMarketplaceItemLimit } from "@/lib/subscriptions/enforce-limits";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { refreshVehiclePages } from "@/lib/automotive/refresh";
import { toVehicleStage, vehicleStatusFields } from "@/lib/automotive/vehicleStatus";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// ----------------- Utils -----------------
const parseJsonSafely = (data: any, fallback: any = null) => {
  try {
    return typeof data === "string" ? JSON.parse(data) : data;
  } catch {
    return fallback;
  }
};

const normalizeArray = (val: any): any[] =>
  Array.isArray(val) ? val : val ? [val] : [];

const parseDate = (val: any): Date | null => {
  if (typeof val === "string" && !isNaN(Date.parse(val))) {
    return new Date(val);
  }
  return null;
};

const parseNumber = (
  val: any,
  fallback: number | null = null,
): number | null => {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const n = parseFloat(val);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
};

// ----------------- Handler -----------------
/** Price, text and image edits must show on the service and product pages at once. */
async function clearListingPages(companyId: string) {
  await Promise.allSettled(
    ["product_detail", "product_meta", "related_products"].map((name) => cacheDel(`tenant:${companyId}:${name}:*`))
  );
  try {
    revalidatePath("/site/[slug]/service-provider/products/[id]", "page");
    revalidatePath("/site/[slug]/service-provider/products", "page");
  } catch {
    // Outside a Next.js request, for example in tests.
  }
}

async function handlePost(req: Request, context: any) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(
      false,
      null,
      "Authorized company context is required",
      403,
    );
  }

  const raw_body = await req.json().catch(() => ({}));
  const parsed_body = portalPayloadSchema.safeParse(raw_body);
  if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
  const body = parsed_body.data as any;
  if (!body) {
    return formatResponse(false, null, "Invalid JSON payload", 400);
  }

  const {
    id,
    sellerId,
    sellerType,
    productId,
    productCategoryId,
    propertyTypeId,
    collectionId,
    name,
    description,
    longDescription,
    category,
    subCategory,
    subCategoryName,
    tags,
    brand,
    model,
    option, // <-- Added new unified option array
    color,
    size,
    weight,
    condition,
    dimensions,
    material,
    quantity,
    buyingPrice,
    sellingPrice,
    discount,
    tax,
    shippingCost,
    finalPrice,
    profitMargin,
    pricingTiers,
    startDealDate,
    endDealDate,
    availabilityStart,
    availabilityEnd,
    expirationDate,
    isAvailable,
    isOnOffer,
    isFlashDeal,
    isNewArrival,
    isDiscounted,
    isFeatured,
    images,
    videos,
    ebooks,
    bookingSlots,
    requiredClientInfo,
    minNoticePeriod,
    maxBookingAhead,
    totalCapacity,
    currentBookedCount,
    providerRating,
    hourlyRate,
    minimumHours,
    fulfillmentStatus,
    author,
    publisher,
    isbn,
    fabricComposition,
    careInstructions,
    energyRating,
    warrantyPeriod,
    applianceDimensions,
    ingredients,
    usageInstructions,
    bathrooms,
    area,
    bedrooms,
    studios,
    serviceSchedule,
    amenities,
    make,
    trim,
    type,
    mileage,
    engineType,
    engineSize,
    horsepower,
    torque,
    fuelType,
    fuelEconomy,
    transmission,
    drivetrain,
    vin,
    logbookStatus,
    serviceHistory,
    negotiable,
    financingAvailable,
    tradeIn,
    features,
    previousOwners,
    tireCondition,
    accidentalHistory,
    contact,
    contactName,
    email,
    location,
    locationName,
    latitude,
    longitude,
    commissionType,
    commissionRate,
    commissionStartDate,
    commissionEndDate,
    delivery,
    paymentOption,
    showOnGhuba,
    status,
    updatedAt,
    year,
    digitalUrl,
    autoDeliver,
    listingMarketStatus,
    listingSystemStatus,
    listingTransactionType,
  } = body;

  if (!productCategoryId) {
    return formatResponse(
      false,
      null,
      "Missing required productCategoryId.",
      400,
    );
  }

  // --- Subscription Plan Enforcement: Marketplace Access & Item Limit ---
  // Services shown only on the store's own website need neither.
  const sentItemType = ["PRODUCT", "SERVICE"].find((t) => t === String(body.itemType || "").toUpperCase());
  const before = id
    ? await prisma.marketplaceListings.findFirst({ where: { id, companyId }, select: { itemType: true, showOnGhuba: true } })
    : null;
  const after = { itemType: sentItemType ?? before?.itemType, showOnGhuba: showOnGhuba ?? true };

  if (!isWebsiteOnlyService(after)) {
    const marketAccessCheck = await enforceMarketplaceAccess(companyId);
    if (!marketAccessCheck.allowed) {
      return formatResponse(false, { upgradeRequired: marketAccessCheck.upgradeRequired }, marketAccessCheck.message, 403);
    }

    // A listing takes a slot when it is created, or when a website-only service moves to the marketplace.
    if (!id || isWebsiteOnlyService(before)) {
      const itemLimitCheck = await enforceMarketplaceItemLimit(companyId);
      if (!itemLimitCheck.allowed) {
        return formatResponse(false, { upgradeRequired: itemLimitCheck.upgradeRequired, currentCount: itemLimitCheck.currentCount, limit: itemLimitCheck.limit }, itemLimitCheck.message, 403);
      }
    }
  }

  // Normalize arrays
  const safeTags = normalizeArray(tags).filter((v) => typeof v === "string");
  const safeColor = normalizeArray(color).filter((v) => typeof v === "string");
  const safeSize = normalizeArray(size).filter((v) => typeof v === "string");
  const safeMaterial = normalizeArray(material).filter(
    (v) => typeof v === "string",
  );
  const safeOption = normalizeArray(option); // <-- Normalized unified option array
  const safeImages = normalizeArray(images);
  const safeVideos = normalizeArray(videos);
  const safeEbooks = normalizeArray(ebooks);
  const safeAmenities = normalizeArray(amenities).filter(
    (v) => typeof v === "string",
  );
  const safeReqInfo = normalizeArray(requiredClientInfo).filter(
    (v) => typeof v === "string",
  );
  const safeBooking = normalizeArray(bookingSlots);
  const safePricing = normalizeArray(pricingTiers);

  // Safe JSON objects
  const safeSubCategory =
    typeof subCategory === "string"
      ? parseJsonSafely(subCategory, {})
      : subCategory || {};
  const safeLocation =
    typeof location === "string"
      ? parseJsonSafely(location, {})
      : location || {};

  // Parse dates
  const parsedStartDeal = parseDate(startDealDate);
  const parsedEndDeal = parseDate(endDealDate);
  const parsedAvailStart = parseDate(availabilityStart);
  const parsedAvailEnd = parseDate(availabilityEnd);
  const parsedExpiration = parseDate(expirationDate);

  // Parse numbers
  const parsedQuantity = parseNumber(quantity, 0) || 0;
  const parsedBuyingPrice = parseNumber(buyingPrice, 0) || 0;
  const parsedSellingPrice = parseNumber(sellingPrice, 0) || 0;
  const parsedDiscount = parseNumber(discount, 0) || 0;
  const parsedTax = parseNumber(tax, 0) || 0;
  const parsedShippingCost = parseNumber(shippingCost, 0) || 0;
  const parsedFinalPrice = parseNumber(
    finalPrice,
    parsedSellingPrice - (parsedSellingPrice * parsedDiscount) / 100,
  )!;
  const parsedProfitMargin = parseNumber(
    profitMargin,
    parsedSellingPrice > 0
      ? ((parsedFinalPrice - parsedBuyingPrice) / parsedBuyingPrice) * 100
      : 0,
  )!;

  const parsedBathrooms =
    bathrooms !== undefined && bathrooms !== null ? bathrooms.toString() : "0";
  const parsedLatitude = parseNumber(latitude, null);
  const parsedLongitude = parseNumber(longitude, null);
  const parsedYear = parseNumber(year, null);

  // Synchronize quantity and availability with underlying product inventory
  let effectiveQuantity = parsedQuantity;
  let effectiveIsAvailable = Boolean(isAvailable);

  let verifiedProductId: string | null = null;
  if (productId) {
    try {
      const parentProduct = await prisma.product.findFirst({
        where: { id: productId, companyId },
        select: { id: true, quantity: true, isAvailable: true },
      });
      if (!parentProduct) {
        return formatResponse(
          false,
          null,
          "Referenced product not found in your store.",
          404,
        );
      }
      verifiedProductId = parentProduct.id;
      if (quantity != null && Number(quantity) > 0) {
        effectiveQuantity = Number(quantity);
        effectiveIsAvailable = Boolean(effectiveQuantity > 0);
        await prisma.product.update({
          where: { id: verifiedProductId },
          data: { quantity: effectiveQuantity, isAvailable: effectiveIsAvailable },
        });
      } else {
        effectiveQuantity = parentProduct.quantity ?? 0;
        effectiveIsAvailable = Boolean(
          parentProduct.isAvailable && effectiveQuantity > 0
        );
      }
    } catch (pErr) {
      console.warn("[POST_MARKET_PRODUCT_QUANTITY_SYNC_ERROR]", pErr);
    }
  }
  // A service has no stock to run out of, so only the owner's own switch turns it off.
  if (after.itemType === "SERVICE") effectiveIsAvailable = isAvailable !== false;

  const now = new Date();
  const data: any = {
    company: { connect: { id: companyId } },
    ...(sellerId && { seller: { connect: { id: sellerId } } }),
    sellerType,
    ...(verifiedProductId && { product: { connect: { id: verifiedProductId } } }),
    productCategory: { connect: { id: productCategoryId } },
    ...(propertyTypeId && {
      propertyType: { connect: { id: propertyTypeId } },
    }),
    ...(collectionId && { Collection: { connect: { id: collectionId } } }),

    name: name || "New Name",
    description: description || null,
    longDescription: longDescription || null,
    category,
    subCategory: safeSubCategory,
    subCategoryName,
    tags: safeTags,
    brand,
    model,
    option: safeOption, // <-- Injected into Prisma payload
    color: safeColor, // <-- Kept for search/filtering fallback
    size: safeSize, // <-- Kept for search/filtering fallback
    weight,
    condition,
    dimensions,
    material: safeMaterial, // <-- Kept for search/filtering fallback
    quantity: effectiveQuantity,
    images: safeImages,
    videos: safeVideos,
    ebooks: safeEbooks,
    tax: parsedTax,
    shippingCost: parsedShippingCost,
    discount: parsedDiscount,
    buyingPrice: parsedBuyingPrice,
    sellingPrice: parsedSellingPrice,
    finalPrice: parsedFinalPrice,
    profitMargin: 0, // Never leak internal profit margin
    pricingTiers: safePricing,
    startDealDate: parsedStartDeal,
    endDealDate: parsedEndDeal,
    availabilityStart: parsedAvailStart,
    availabilityEnd: parsedAvailEnd,
    expirationDate: parsedExpiration,
    isAvailable: effectiveIsAvailable,
    isOnOffer: Boolean(isOnOffer),
    isFlashDeal: Boolean(isFlashDeal),
    isNewArrival: Boolean(isNewArrival),
    isDiscounted: Boolean(isDiscounted),
    isFeatured: Boolean(isFeatured),
    bathrooms: parsedBathrooms,
    area,
    bedrooms,
    studios,
    serviceSchedule,
    // Only when sent, so other listing forms do not clear them.
    ...(body.duration !== undefined ? { duration: String(body.duration ?? "").trim() || null } : {}),
    ...(body.deliveryMethod !== undefined ? { deliveryMethod: String(body.deliveryMethod ?? "").trim() || null } : {}),
    digitalUrl,
    autoDeliver: Boolean(autoDeliver),
    bookingSlots: safeBooking,
    requiredClientInfo: safeReqInfo,
    minNoticePeriod,
    maxBookingAhead,
    fulfillmentStatus,
    totalCapacity,
    currentBookedCount,
    providerRating,
    hourlyRate,
    minimumHours,
    author,
    publisher,
    isbn,
    fabricComposition,
    careInstructions,
    energyRating,
    warrantyPeriod,
    applianceDimensions,
    ingredients,
    usageInstructions,
    make,
    trim,
    type,
    mileage,
    engineType,
    engineSize,
    horsepower,
    torque,
    fuelType,
    fuelEconomy,
    transmission,
    drivetrain,
    vin,
    logbookStatus: serviceHistory || "Full",
    negotiable: Boolean(negotiable),
    financingAvailable: Boolean(financingAvailable),
    tradeIn: Boolean(tradeIn),
    features: features || [],
    previousOwners: parseNumber(previousOwners, null),
    tireCondition,
    accidentalHistory: Boolean(accidentalHistory),
    contact,
    contactName,
    email,
    location: safeLocation,
    locationName,
    latitude: parsedLatitude,
    longitude: parsedLongitude,
    amenities: safeAmenities,
    delivery: Boolean(delivery),
    paymentOption: paymentOption || "AT SHOP",
    showOnGhuba: showOnGhuba ?? true,
    status: status || "ACTIVE",
    updatedAt: now,
    createdAt: now,
    year: parsedYear,
    ...(body.categoryAttributes && typeof body.categoryAttributes === "object"
      ? { categoryAttributes: body.categoryAttributes }
      : {}),
    listingMarketStatus,
    listingSystemStatus,
    listingTransactionType,
    // Decides pricing, stock and where the listing appears. Left as it was when not sent.
    ...(sentItemType ? { itemType: sentItemType } : {}),
  };

  // A dealership's vehicle moves between stages through its own rules (lib/automotive/deals.ts), never by saving this form.
  const dealership = isVehicleBusiness(await prisma.company.findUnique({ where: { id: companyId }, select: { category: true, variant: true } }));
  if (dealership && after.itemType !== "SERVICE") {
    const plate = String(vin || "").trim().toUpperCase();
    if (plate) {
      const twin = await prisma.marketplaceListings.findFirst({
        where: { companyId, vin: { equals: plate, mode: "insensitive" }, status: { in: ["ACTIVE", "DRAFT"] }, ...(id ? { id: { not: id } } : {}) },
        select: { name: true },
      });
      if (twin) return formatResponse(false, null, `${twin.name} already has this VIN or registration number`, 409);
    }
    Object.assign(data, {
      vin: plate || null, logbookStatus: logbookStatus || null, serviceHistory: serviceHistory || null,
      mileage: mileage === undefined || mileage === null ? null : String(mileage), itemType: "PRODUCT",
    });
    if (id) {
      // Days in stock count from when it was first added.
      for (const field of ["status", "listingMarketStatus", "fulfillmentStatus", "isAvailable", "createdAt"]) delete data[field];
    } else {
      Object.assign(data, vehicleStatusFields(toVehicleStage(status) === "DRAFT" ? "DRAFT" : "AVAILABLE"), { quantity: Math.max(1, effectiveQuantity) });
    }
  }

  const sanitizedData = sanitizePublicListingData(data);

  let listing: any = {};

  try {
    await prisma.$transaction(async (tx) => {
      if (id) {
        // IDOR Prevention: Ensure listing belongs to caller's company
        const existing = await tx.marketplaceListings.findFirst({
          where: { id, companyId },
        });

        if (!existing) {
          throw new Error("Marketplace listing not found or unauthorized");
        }

        listing = await tx.marketplaceListings.update({
          where: { id },
          data: sanitizedData,
          select: { id: true, name: true, company: { select: { id: true, slug: true } } },
        });
        return;
      }

      listing = await tx.marketplaceListings.create({
        data: sanitizedData as any,
        select: { id: true, name: true, company: { select: { id: true, slug: true } } },
      });
    }, { timeout: 20_000 });

    if (listing?.company?.slug) {
      await revalidateCompanyCache(listing.company.slug);
      await clearListingPages(listing.company.id);
      if (dealership) await refreshVehiclePages(listing.company, listing.id);
    }

    return formatResponse(
      true,
      listing,
      "Marketplace listing processed successfully.",
      id ? 200 : 201,
    );
  } catch (err: any) {
    console.error("[POST_MARKET_LIST]", err?.message || err);
    return formatResponse(false, null, "Failed to process listing", 400);
  }
}

async function handleDelete(
  req: Request,
  context: any,
) {
  const companyId = context.companyId;

  // Extract ID from query params, optional JSON body, or route params
  const url = new URL(req.url);
  const queryId = url.searchParams.get("id");
  let bodyId: string | null = null;
  if (!queryId) {
    try {
      const rawText = await req.text();
      if (rawText && rawText.trim().length > 0) {
        const rawJson = JSON.parse(rawText);
        if (rawJson && typeof rawJson === "object" && "id" in rawJson) {
          bodyId = String((rawJson as any).id || "");
        }
      }
    } catch {
      // Body might be absent or non-JSON in DELETE requests
    }
  }
  const id = queryId || bodyId || context.params?.id;

  if (!companyId) {
    return formatResponse(false, null, "Authorized company context is required", 403);
  }
  if (!id) {
    return formatResponse(false, null, "Listing ID is required", 400);
  }

  try {
    let listing: any = {};
    let archivedInsteadOfDeleted = false;
    await prisma.$transaction(async (tx) => {
      const existing = await tx.marketplaceListings.findFirst({
        where: { id: String(id), companyId },
      });

      if (!existing) {
        throw new Error("Marketplace listing not found or unauthorized");
      }

      const orderItemCount = await tx.orderItem.count({
        where: { marketplaceListingId: String(id) },
      });

      if (orderItemCount > 0) {
        archivedInsteadOfDeleted = true;
        listing = await tx.marketplaceListings.update({
          where: { id: String(id) },
          data: { isAvailable: false, status: "INACTIVE" },
          select: { company: true },
        });
        return;
      }

      listing = await tx.marketplaceListings.delete({
        where: { id: String(id) },
        select: { company: true },
      });

      // Cleanup associated media assets from S3 in background
      const mediaUrlsToClean = [
        ...normalizeArray(existing.images).map((img: any) => (typeof img === "string" ? img : img?.url || img?.cdnUrl)).filter(Boolean),
        ...normalizeArray(existing.videos).map((vid: any) => (typeof vid === "string" ? vid : vid?.url || vid?.cdnUrl)).filter(Boolean),
      ];
      if (mediaUrlsToClean.length > 0) {
        import("@/lib/media-cleanup").then(({ deleteMediaAssetsFromStorage }) => {
          deleteMediaAssetsFromStorage(mediaUrlsToClean).catch((e) =>
            console.error("[LISTING_DELETE_MEDIA_CLEANUP_ERROR]", e)
          );
        });
      }
    });

    if (listing?.company?.slug) {
      await revalidateCompanyCache(listing.company.slug);
      await clearListingPages(listing.company.id);
    }

    return formatResponse(
      true,
      { archived: archivedInsteadOfDeleted },
      archivedInsteadOfDeleted
        ? "Listing has historical orders and was unpublished (marked unavailable) to preserve order history."
        : "Marketplace listing deleted successfully.",
      200,
    );
  } catch (err: any) {
    return formatResponse(false, null, "Failed to delete listing", 404);
  }
}

// Wrap withApiHandler with tenant isolation & RBAC
export const POST = withApiHandler(handlePost, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.publish"], companyRecords: { id: "marketplaceListings", productId: "product", productCategoryId: "productCategory", collectionId: "collection", marketplaceListingId: "marketplaceListings" },
});
export const PUT = withApiHandler(handlePost, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.edit"], companyRecords: { id: "marketplaceListings", productId: "product", productCategoryId: "productCategory", collectionId: "collection", marketplaceListingId: "marketplaceListings" },
});
export const DELETE = withApiHandler(handleDelete, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.delete"], companyRecords: { id: "marketplaceListings", productId: "product", productCategoryId: "productCategory", collectionId: "collection", marketplaceListingId: "marketplaceListings" },
});

