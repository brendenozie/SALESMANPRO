import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import prisma from "@/server/db/prismadb";
import { enforceMarketplaceItemLimit } from "@/lib/subscriptions/enforce-limits";
import { resolveListingEntitlements } from "@/lib/marketplace/listingCapacityService";
import { publishProductToMarketplace } from "@/lib/marketplace/publicationService";
import { TaxonomyService } from "@/lib/taxonomy/taxonomyService";
import {
  validateAndSplitListingAttributes,
  extractUnifiedAttributesFromRecord,
} from "@/lib/marketplace/categoryAttributeRegistry";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = auth.user.id;

    // Resolve seller's company
    const company = await prisma.company.findFirst({
      where: {
        OR: [
          { userId },
          ...(auth.user.companyId ? [{ id: auth.user.companyId }] : []),
        ],
      },
      select: { id: true, slug: true, name: true },
    });

    if (!company) {
      return NextResponse.json({ error: "No store found for this seller account." }, { status: 404 });
    }

    const listings = await prisma.marketplaceListings.findMany({
      take: 500,
      where: {
        companyId: company.id,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        productId: true,
        name: true,
        description: true,
        longDescription: true,
        sellingPrice: true,
        finalPrice: true,
        discount: true,
        images: true,
        videos: true,
        ebooks: true,
        quantity: true,
        status: true,
        listingSystemStatus: true,
        listingMarketStatus: true,
        listingTransactionType: true,
        isAvailable: true,
        category: true,
        productCategoryId: true,
        subCategoryName: true,
        brand: true,
        make: true,
        model: true,
        trim: true,
        type: true,
        year: true,
        mileage: true,
        engineType: true,
        engineSize: true,
        fuelType: true,
        transmission: true,
        drivetrain: true,
        logbookStatus: true,
        serviceHistory: true,
        previousOwners: true,
        negotiable: true,
        financingAvailable: true,
        tradeIn: true,
        condition: true,
        color: true,
        size: true,
        material: true,
        dimensions: true,
        area: true,
        bathrooms: true,
        bedrooms: true,
        amenities: true,
        locationName: true,
        warrantyPeriod: true,
        deliveryMethod: true,
        duration: true,
        totalCapacity: true,
        author: true,
        isbn: true,
        delivery: true,
        categoryAttributes: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const enrichedListings = listings.map((l) => ({
      ...l,
      unifiedAttributes: extractUnifiedAttributesFromRecord(l as any),
    }));

    const entitlements = await resolveListingEntitlements(company.id, 0);

    return NextResponse.json({
      success: true,
      listings: enrichedListings,
      activeCount: entitlements.activeListings,
      totalCount: listings.length,
      limit: entitlements.totalCapacity,
      remainingSlots: entitlements.remainingSlots,
      purchasedSlots: entitlements.purchasedSlots,
      isUnlimited: entitlements.isUnlimited,
      usagePercent: entitlements.usagePercent,
    });
  } catch (error: any) {
    console.error("Error in GET /api/ghuba/seller/listings:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch listings" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = auth.user.id;

    // 1. Parse payload early to support companyId parameter
    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const requestedCompanyId = body.companyId;

    const isSuperAdmin = String(auth.user.role || "").toUpperCase() === "SUPER_ADMIN";

    // Resolve seller's company strictly scoped to authenticated owner (or SUPER_ADMIN explicit companyId)
    const company = isSuperAdmin && requestedCompanyId && /^[0-9a-fA-F]{24}$/.test(requestedCompanyId)
      ? await prisma.company.findUnique({
        where: { id: requestedCompanyId },
        select: { id: true, slug: true, name: true, storeOrigin: true, showOnGhuba: true },
      })
      : await prisma.company.findFirst({
        where: {
          OR: [
            { userId },
            ...(auth.user.companyId ? [{ id: auth.user.companyId }] : []),
          ],
        },
        select: { id: true, slug: true, name: true, storeOrigin: true, showOnGhuba: true },
      });

    if (!company) {
      return NextResponse.json({ error: "No store found. Please create a store first." }, { status: 404 });
    }

    // 2. Authoritative limit check (Strict 10-item limit for Ghuba stores)
    const check = await enforceMarketplaceItemLimit(company.id, 1);
    if (!check.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: check.message,
          currentCount: check.currentCount,
          limit: check.limit,
          upgradeRequired: check.upgradeRequired,
          planName: check.planName,
        },
        { status: 403 }
      );
    }

    const title = (body.name || body.title || "").trim();
    const price = Number(body.price || body.sellingPrice || 0);
    const stock = Number(body.stock || body.quantity || 1);
    const category = (body.category || "").trim() || "General Retail";
    const subCategoryName = (body.subCategoryName || body.subCategory || "").trim() || null;
    const brand = (body.brand || "").trim() || null;
    const description = (body.description || "").trim();
    const images: string[] = Array.isArray(body.images) ? body.images : [];
    const videos: string[] = Array.isArray(body.videos) ? body.videos : [];
    const ebooks: string[] = Array.isArray(body.ebooks) ? body.ebooks : [];

    if (!title || title.length < 2) {
      return NextResponse.json({ error: "Product title must be at least 2 characters long." }, { status: 400 });
    }
    if (price <= 0 || isNaN(price)) {
      return NextResponse.json({ error: "Please enter a valid price." }, { status: 400 });
    }
    if (images.length === 0) {
      return NextResponse.json({ error: "Please upload at least one product image." }, { status: 400 });
    }

    // Resolve category and validate taxonomy via Authoritative TaxonomyService
    const resolvedCat = await TaxonomyService.resolveCategory(body.productCategoryId || category);
    const candidateCategoryId = resolvedCat?.id || (body.productCategoryId && /^[0-9a-fA-F]{24}$/.test(body.productCategoryId) ? body.productCategoryId : null);
    const resolvedCategoryName = resolvedCat?.name || category;

    // Verify candidateCategoryId actually exists in ProductCategory before assigning relation
    let verifiedProductCategoryId: string | null = null;
    if (candidateCategoryId && /^[0-9a-fA-F]{24}$/.test(candidateCategoryId)) {
      try {
        const catExists = await prisma.productCategory.findUnique({
          where: { id: candidateCategoryId },
          select: { id: true },
        });
        if (catExists) {
          verifiedProductCategoryId = catExists.id;
        }
      } catch { }
    }

    // Validate and normalize subcategory
    const subcatValidation = TaxonomyService.validateSubcategory(resolvedCat, subCategoryName);
    const normalizedSubcategoryName = subcatValidation.normalizedName;

    // Normalize brand (rejects 'generic' / fake brands, preserves authentic unbranded products)
    const normalizedBrand = TaxonomyService.normalizeBrand(brand || body.make);

    // Validate & split category-specific attributes into dedicated Prisma columns + categoryAttributes JSON
    const isDraft = body.status === "DRAFT" || body.publish === false;
    const attrValidation = validateAndSplitListingAttributes(
      resolvedCategoryName,
      normalizedSubcategoryName,
      {
        ...body,
        brand: normalizedBrand || body.brand,
        make: body.make || normalizedBrand,
      },
      { strictRequired: !isDraft }
    );

    if (!attrValidation.valid) {
      const firstErr = Object.values(attrValidation.errors)[0] || "Missing required category specifications.";
      return NextResponse.json(
        { error: firstErr, fieldErrors: attrValidation.errors },
        { status: 400 }
      );
    }

    const sku = `GHUBA-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // Support converting an existing SalesmanPro Product into a Ghuba listing without duplication
    const existingProductId =
      typeof body.existingProductId === "string" && /^[0-9a-fA-F]{24}$/.test(body.existingProductId)
        ? body.existingProductId
        : null;

    let targetProduct: any;
    if (existingProductId) {
      const ownedProduct = await prisma.product.findFirst({
        where: { id: existingProductId, companyId: company.id },
      });
      if (!ownedProduct) {
        return NextResponse.json({ error: "Existing product not found for this store." }, { status: 404 });
      }
      targetProduct = await prisma.product.update({
        where: { id: ownedProduct.id },
        data: {
          name: title || ownedProduct.name,
          sellingPrice: price || ownedProduct.sellingPrice,
          finalPrice: price || ownedProduct.finalPrice,
          quantity: stock,
          category: resolvedCategoryName,
          subCategoryName: normalizedSubcategoryName ?? ownedProduct.subCategoryName,
          brand: normalizedBrand ?? ownedProduct.brand,
          ...(verifiedProductCategoryId ? { productCategoryId: verifiedProductCategoryId } : {}),
          ...(description ? { description } : {}),
          ...(images.length > 0 ? { images } : {}),
          ...(videos.length > 0 ? { videos } : {}),
          ...(Array.isArray(body.options) ? { option: body.options } : Array.isArray(body.option) ? { option: body.option } : {}),
          ...attrValidation.prismaFields,
          categoryAttributes: {
            ...((ownedProduct.categoryAttributes as Record<string, any>) || {}),
            ...attrValidation.categoryAttributes,
          },
          showOnGhuba: true,
        },
      });
    } else {
      // 3. Create internal warehouse Product with synchronized taxonomy & category attributes
      targetProduct = await prisma.product.create({
        data: {
          name: title,
          model: attrValidation.prismaFields.model || sku,
          sellingPrice: price,
          finalPrice: price,
          quantity: stock,
          category: resolvedCategoryName,
          subCategoryName: normalizedSubcategoryName,
          brand: normalizedBrand,
          ...(verifiedProductCategoryId ? { productCategoryId: verifiedProductCategoryId } : {}),
          description,
          images,
          videos,
          ebooks,
          ...(Array.isArray(body.options) ? { option: body.options } : Array.isArray(body.option) ? { option: body.option } : {}),
          companyId: company.id,
          isAvailable: stock > 0,
          showOnGhuba: true,
          status: isDraft ? "DRAFT" : "ACTIVE",
          ...attrValidation.prismaFields,
          ...(Object.keys(attrValidation.categoryAttributes).length > 0
            ? { categoryAttributes: attrValidation.categoryAttributes }
            : {}),
        },
      });
    }

    // 4. Publish to consumer-facing MarketplaceListings using canonical publication service
    const pubResult = await publishProductToMarketplace(targetProduct.id, {
      actorId: userId,
      marketplacePrice: price,
      customTitle: title,
      customDescription: description,
      showOnGhuba: true,
    });

    if (!pubResult.success) {
      console.error("[GhubaListings] Publish failed:", pubResult.error);
      return NextResponse.json({
        error: pubResult.error || "Failed to publish listing to marketplace.",
      }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: existingProductId
        ? "Existing product published to Ghuba Marketplace!"
        : "Marketplace listing created successfully!",
      listingId: pubResult.listingId,
      productId: targetProduct.id,
      product: targetProduct,
    }, { status: 201 });
  } catch (error: any) {
    console.error("Error in POST /api/ghuba/seller/listings:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to create listing" },
      { status: 500 }
    );
  }
}
