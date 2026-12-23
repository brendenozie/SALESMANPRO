/**
 * lib/marketplace/publicationService.ts
 *
 * Controlled Domain Service for Product Publication, Unpublication,
 * Availability Derivation, and Non-destructive Reconciliation.
 */

import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { isWebsiteOnlyService } from "@/lib/marketplace/websiteOnly";
import { enforceMarketplaceItemLimit } from "@/lib/subscriptions/enforce-limits";
import {
  canSyncProductFieldToListing,
  sanitizePublicListingData,
  createSyncContext,
  SyncContext,
} from "./productListingPolicy";

export interface PublishOptions {
  actorId?: string;
  marketplacePrice?: number;
  customTitle?: string;
  customDescription?: string;
  showOnGhuba?: boolean;
}

/**
 * Explicitly publishes an internal Product to consumer-facing MarketplaceListings.
 * - Idempotent: If an active listing already exists, activates/refreshes it without duplication.
 * - Sanitized: Strictly strips internal costs, profit margins, and warehouse internals.
 */
export async function publishProductToMarketplace(
  productId: string,
  options: PublishOptions = {}
) {
  const syncContext = createSyncContext("PRODUCT", options.actorId);

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      company: {
        select: { id: true, slug: true },
      },
      inventoryItems: {
        select: { id: true, quantity: true },
      },
    },
  });

  if (!product || !product.companyId) {
    return { success: false, error: `Product with ID ${productId} not found or has no company.` };
  }

  // Authoritative stock from InventoryItem (fallback to product.quantity)
  const authoritativeQty =
    product.inventoryItems && product.inventoryItems.length > 0
      ? product.inventoryItems.reduce((sum, inv) => sum + Math.max(0, inv.quantity || 0), 0)
      : Math.max(0, product.quantity ?? 0);

  // Check if a listing already exists for this product
  const existingListing = await prisma.marketplaceListings.findFirst({
    where: {
      productId: product.id,
      companyId: product.companyId,
    },
  });

  // Calculate derived availability: service listings do not require physical warehouse stock
  const isServiceItem = Boolean(
    existingListing?.hourlyRate != null ||
    existingListing?.duration ||
    existingListing?.totalCapacity != null ||
    (product as any).isService ||
    (product as any).duration
  );
  const isAvailable = isServiceItem
    ? Boolean(product.isAvailable ?? true)
    : Boolean((product.isAvailable ?? true) && (product.trackStock === false || authoritativeQty > 0));

  // Enforce authoritative marketplace item limits when a listing first takes a marketplace slot
  const goesToGhuba = (options.showOnGhuba ?? product.showOnGhuba ?? true) !== false;
  if (!existingListing || (goesToGhuba && isWebsiteOnlyService(existingListing))) {
    const limitCheck = await enforceMarketplaceItemLimit(product.companyId, 1);
    if (!limitCheck.allowed) {
      return {
        success: false,
        error: limitCheck.message,
        limit: limitCheck.limit,
        currentCount: limitCheck.currentCount,
        upgradeRequired: limitCheck.upgradeRequired,
      };
    }
  }

  if (existingListing) {
    // Reactivate existing listing and update availability, media and content
    const updated = await prisma.marketplaceListings.update({
      where: { id: existingListing.id },
      data: {
        status: "ACTIVE",
        listingSystemStatus: "ACTIVE",
        listingMarketStatus: isAvailable ? "AVAILABLE" : "SOLD",
        showOnGhuba: options.showOnGhuba ?? (product.showOnGhuba ?? true),
        isAvailable,
        quantity: authoritativeQty,
        trackStock: product.trackStock,
        images: Array.isArray(product.images) ? product.images : [],
        videos: Array.isArray(product.videos) ? product.videos : [],
        ebooks: Array.isArray(product.ebooks) ? product.ebooks : [],
        ...(Array.isArray(product.option) ? { option: product.option } : {}),
        ...(Array.isArray(product.pricingTiers) ? { pricingTiers: product.pricingTiers } : {}),
        ...(options.marketplacePrice != null ? { sellingPrice: options.marketplacePrice } : {}),
        ...(options.customTitle ? { name: options.customTitle } : {}),
        ...(options.customDescription ? { description: options.customDescription } : {}),
        updatedAt: new Date(),
      },
    });

    await invalidatePublicCaches(product.companyId, product.company?.slug, updated.id);

    return {
      success: true,
      listingId: updated.id,
      action: "REACTIVATED",
      operationId: syncContext.operationId,
    };
  }

  // Construct sanitized initial prefill payload for new listing
  const rawInitialPayload: Record<string, any> = {
    name: options.customTitle || product.name,
    description: options.customDescription || product.description,
    longDescription: product.longDescription,
    tags: Array.isArray(product.tags) ? product.tags : [],
    brand: product.brand,
    model: product.model,
    option: Array.isArray(product.option) ? product.option : [],
    pricingTiers: Array.isArray(product.pricingTiers) ? product.pricingTiers : [],
    color: Array.isArray(product.color) ? product.color : [],
    size: Array.isArray(product.size) ? product.size : [],
    weight: Array.isArray(product.weight) ? product.weight : [],
    condition: product.condition,
    dimensions: product.dimensions,
    material: Array.isArray(product.material) ? product.material : [],
    quantity: authoritativeQty,
    trackStock: product.trackStock,
    images: Array.isArray(product.images) ? product.images : [],
    videos: Array.isArray(product.videos) ? product.videos : [],
    ebooks: Array.isArray(product.ebooks) ? product.ebooks : [],
    // Public Price: use specified marketplace price or prefill with product's sellingPrice
    sellingPrice: options.marketplacePrice != null ? options.marketplacePrice : (product.sellingPrice ?? 0),
    finalPrice: options.marketplacePrice != null ? options.marketplacePrice : (product.finalPrice ?? product.sellingPrice ?? 0),
    discount: product.discount ?? 0,
    isAvailable,
    isOnOffer: product.isOnOffer ?? false,
    isFlashDeal: product.isFlashDeal ?? false,
    isNewArrival: product.isNewArrival ?? false,
    isDiscounted: product.isDiscounted ?? false,
    isFeatured: product.isFeatured ?? false,
    startDealDate: product.startDealDate,
    endDealDate: product.endDealDate,
    category: product.category,
    productCategoryId: product.productCategoryId,
    subCategory: product.subCategory ?? {},
    subCategoryName: product.subCategoryName,
    // Category specific specs
    year: product.year,
    make: product.make,
    trim: product.trim,
    type: product.type,
    mileage: product.mileage,
    engineType: product.engineType,
    engineSize: product.engineSize,
    horsepower: product.horsepower,
    torque: product.torque,
    fuelType: product.fuelType,
    fuelEconomy: product.fuelEconomy,
    transmission: product.transmission,
    drivetrain: product.drivetrain,
    vin: product.vin,
    logbookStatus: product.logbookStatus,
    serviceHistory: product.serviceHistory,
    features: product.features ?? [],
    previousOwners: product.previousOwners,
    tireCondition: product.tireCondition,
    accidentalHistory: product.accidentalHistory ?? false,
    author: product.author,
    publisher: product.publisher,
    isbn: product.isbn,
    fabricComposition: product.fabricComposition,
    careInstructions: product.careInstructions,
    energyRating: product.energyRating,
    warrantyPeriod: product.warrantyPeriod,
    applianceDimensions: product.applianceDimensions,
    ingredients: product.ingredients,
    usageInstructions: product.usageInstructions,
    expirationDate: product.expirationDate,
    area: product.area,
    bedrooms: product.bedrooms ?? [],
    studios: product.studios ?? [],
    bathrooms: product.bathrooms,
    amenities: product.amenities ?? [],
    serviceSchedule: product.serviceSchedule,
    hourlyRate: product.hourlyRate,
    minimumHours: product.minimumHours,
    minNoticePeriod: product.minNoticePeriod,
    maxBookingAhead: product.maxBookingAhead,
    totalCapacity: product.totalCapacity,
    bookingSlots: product.bookingSlots ?? [],
    deliveryMethod: product.deliveryMethod,
    listingTransactionType: product.listingTransactionType,
    negotiable: product.negotiable ?? false,
    financingAvailable: product.financingAvailable ?? false,
    tradeIn: product.tradeIn ?? false,
    categoryAttributes: product.categoryAttributes ?? undefined,
    delivery: product.delivery ?? false,
    paymentOption: product.paymentOption || "AT SHOP",
    location: product.location,
    locationName: product.locationName,
    latitude: product.latitude,
    longitude: product.longitude,
    contact: product.contact,
    contactName: product.contactName,
    email: product.email,
  };

  // Strictly sanitize
  const sanitized = sanitizePublicListingData(rawInitialPayload);
  delete (sanitized as any).productCategoryId;
  delete (sanitized as any).companyId;
  delete (sanitized as any).productId;

  // Validate ProductCategory existence before attempting relation connect
  let canConnectCategory = false;
  if (product.productCategoryId && /^[0-9a-fA-F]{24}$/.test(product.productCategoryId)) {
    try {
      const exists = await prisma.productCategory.findUnique({
        where: { id: product.productCategoryId },
        select: { id: true },
      });
      canConnectCategory = Boolean(exists);
    } catch {
      canConnectCategory = false;
    }
  }

  const createdListing = await prisma.marketplaceListings.create({
    data: {
      ...sanitized,
      subCategory: (sanitized.subCategory ?? product.subCategory ?? {}) as any,
      company: { connect: { id: product.companyId } },
      product: { connect: { id: product.id } },
      ...(canConnectCategory && product.productCategoryId
        ? { productCategory: { connect: { id: product.productCategoryId } } }
        : {}),
      status: "ACTIVE",
      listingSystemStatus: "ACTIVE",
      listingMarketStatus: "AVAILABLE",
      listingTransactionType: product.listingTransactionType || "SALE",
      showOnGhuba: options.showOnGhuba ?? (product.showOnGhuba ?? true),
      ghubaAdminApproved: true,
      ghubaStatus: "APPROVED",
      whatsappEnabled: true,
      whatsappSearchable: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  await invalidatePublicCaches(product.companyId, product.company?.slug, createdListing.id);

  return {
    success: true,
    listingId: createdListing.id,
    action: "CREATED",
    operationId: syncContext.operationId,
  };
}

/**
 * Unpublishes a consumer-facing listing without deleting the underlying internal Product.
 */
export async function unpublishListing(listingId: string, reason?: string) {
  const listing = await prisma.marketplaceListings.findUnique({
    where: { id: listingId },
    include: {
      company: { select: { id: true, slug: true } },
    },
  });

  if (!listing) {
    return { success: false, error: `Listing with ID ${listingId} not found.` };
  }

  await prisma.marketplaceListings.update({
    where: { id: listingId },
    data: {
      status: "INACTIVE",
      listingSystemStatus: "INACTIVE",
      isAvailable: false,
      showOnGhuba: false,
      whatsappSearchable: false,
      updatedAt: new Date(),
    },
  });

  if (listing.companyId) {
    await invalidatePublicCaches(listing.companyId, listing.company?.slug);
  }

  return { success: true, listingId, reason };
}

/**
 * Unpublishes all marketplace listings attached to a source Product without deleting the product itself.
 */
export async function unpublishProductFromMarketplace(
  productId: string,
  options?: { actorId?: string; reason?: string }
) {
  const listings = await prisma.marketplaceListings.findMany({
    where: { productId },
    select: { id: true, companyId: true, company: { select: { slug: true } } },
  });

  if (listings.length === 0) {
    return { success: true, unpublishedCount: 0 };
  }

  const results = [];
  for (const l of listings) {
    results.push(await unpublishListing(l.id, options?.reason));
  }

  return { success: true, unpublishedCount: results.length };
}

/**
 * Synchronizes approved shared technical specifications and derived availability
 * from internal Product to attached listings.
 */
export async function syncApprovedSharedFields(
  productId: string,
  modifiedFieldNames?: string[],
  context?: SyncContext
) {
  const syncContext = context || createSyncContext("PRODUCT");

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      company: { select: { id: true, slug: true } },
      inventoryItems: { select: { id: true, quantity: true } },
    },
  });

  if (!product) return { success: false, error: "Product not found" };

  const attachedListings = await prisma.marketplaceListings.findMany({
    where: { productId: product.id },
  });

  if (attachedListings.length === 0) {
    return { success: true, message: "No attached listings to synchronize.", syncedCount: 0 };
  }

  const authoritativeQty =
    product.inventoryItems && product.inventoryItems.length > 0
      ? product.inventoryItems.reduce((sum, inv) => sum + Math.max(0, inv.quantity || 0), 0)
      : Math.max(0, product.quantity ?? 0);

  // Derived availability. A made-to-order item has no stock to run out of.
  const isAvailable = Boolean((product.isAvailable ?? true) && (product.trackStock === false || authoritativeQty > 0));

  // Determine fields to sync
  const updateData: Record<string, any> = {
    quantity: authoritativeQty,
    trackStock: product.trackStock,
    isAvailable,
    listingMarketStatus: isAvailable ? "AVAILABLE" : "SOLD",
    updatedAt: new Date(),
  };

  const productRecord = product as Record<string, any>;
  const fieldsToCheck = modifiedFieldNames || Object.keys(productRecord);

  for (const field of fieldsToCheck) {
    if (canSyncProductFieldToListing(field, false, false)) {
      if (productRecord[field] !== undefined) {
        // A listing's sub-category cannot be null, the same as when it is first published.
        updateData[field] = field === "subCategory" ? productRecord[field] ?? {} : productRecord[field];
      }
    }
  }

  const sanitizedUpdate = sanitizePublicListingData(updateData);

  for (const listing of attachedListings) {
    await prisma.marketplaceListings.update({
      where: { id: listing.id },
      data: sanitizedUpdate as any,
    });
  }

  if (product.companyId) {
    await invalidatePublicCaches(product.companyId, product.company?.slug, attachedListings[0]?.id);
  }

  return {
    success: true,
    syncedCount: attachedListings.length,
    operationId: syncContext.operationId,
  };
}

/**
 * Derives and updates public listing availability based on internal inventory stock.
 */
export async function resolveListingAvailability(productId: string) {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      isAvailable: true,
      trackStock: true,
      quantity: true,
      companyId: true,
      inventoryItems: { select: { id: true, quantity: true } },
    },
  });

  if (!product) return;

  const authoritativeQty =
    product.inventoryItems && product.inventoryItems.length > 0
      ? product.inventoryItems.reduce((sum, inv) => sum + Math.max(0, inv.quantity || 0), 0)
      : Math.max(0, product.quantity ?? 0);

  const isAvailable = Boolean((product.isAvailable ?? true) && (product.trackStock === false || authoritativeQty > 0));

  await prisma.marketplaceListings.updateMany({
    where: { productId: product.id },
    data: {
      quantity: authoritativeQty,
      isAvailable,
      listingMarketStatus: isAvailable ? "AVAILABLE" : "SOLD",
      updatedAt: new Date(),
    },
  });

  if (product.companyId) {
    await cacheDel(`tenant:${product.companyId}:products:*`);
    await cacheDel(`tenant:${product.companyId}:get-all-inventory:*`);
  }
}

/**
 * Non-destructive reconciliation diagnostic reporting mismatches between
 * Products and MarketplaceListings.
 */
export async function reconcileProductListing(companyId: string) {
  const [products, listings] = await Promise.all([
    prisma.product.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        costPrice: true,
        sellingPrice: true,
        quantity: true,
        isAvailable: true,
        showOnGhuba: true,
      },
    }),
    prisma.marketplaceListings.findMany({
      where: { companyId },
      select: {
        id: true,
        productId: true,
        name: true,
        sellingPrice: true,
        status: true,
        isAvailable: true,
        showOnGhuba: true,
      },
    }),
  ]);

  const listingByProductId = new Map<string, typeof listings[0]>();
  const orphanedListings: typeof listings = [];

  for (const listing of listings) {
    if (listing.productId) {
      listingByProductId.set(listing.productId, listing);
    } else {
      orphanedListings.push(listing);
    }
  }

  const unlistedProducts = products.filter((p) => !listingByProductId.has(p.id));
  const priceDivergences: Array<{
    productId: string;
    listingId: string;
    productSellingPrice: number;
    listingSellingPrice: number;
    differenceType: "INTENTIONAL_CHANNEL_PRICE" | "SYNC_CANDIDATE";
  }> = [];

  for (const product of products) {
    const listing = listingByProductId.get(product.id);
    if (listing) {
      if (product.sellingPrice !== listing.sellingPrice) {
        priceDivergences.push({
          productId: product.id,
          listingId: listing.id,
          productSellingPrice: product.sellingPrice,
          listingSellingPrice: listing.sellingPrice,
          differenceType: "INTENTIONAL_CHANNEL_PRICE",
        });
      }
    }
  }

  return {
    companyId,
    totalProducts: products.length,
    totalListings: listings.length,
    unlistedProductsCount: unlistedProducts.length,
    orphanedListingsCount: orphanedListings.length,
    priceDivergenceCount: priceDivergences.length,
    unlistedProducts: unlistedProducts.map((p) => ({ id: p.id, name: p.name, quantity: p.quantity })),
    orphanedListings: orphanedListings.map((l) => ({ id: l.id, name: l.name })),
    priceDivergences,
  };
}

/**
 * Invalidates tenant and public storefront caches safely.
 */
export async function invalidatePublicCaches(companyId: string, slug?: string | null, listingId?: string) {
  try {
    await cacheDel(`tenant:${companyId}:products:*`);
    await cacheDel(`tenant:${companyId}:admin_products:*`);
    await cacheDel(`tenant:${companyId}:listings:*`);
    await cacheDel(`tenant:${companyId}:bulk-create:*`);
    await cacheDel(`ghuba:feed:*`);
    await cacheDel(`ghuba:homepage:*`);
    if (listingId) {
      await cacheDel(`ghuba:listing:v2:${listingId}`);
      await cacheDel(`ghuba:similar:v2:*:${listingId}`);
    }
  } catch (err) {
    console.warn("[CACHE_DEL_ERROR]", err);
  }

  try {
    const { revalidateTag } = await import("next/cache");
    revalidateTag("ghuba-homepage");
  } catch {
    // Safe fallback outside Next.js request context
  }

  if (slug) {
    try {
      const { revalidateCompanyCache } = await import("@/lib/company-fetcher");
      await revalidateCompanyCache(slug);
    } catch {
      // Safe fallback outside Next.js request context
    }
  }
}
