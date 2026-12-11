/**
 * lib/website-builder/destination-validator.server.ts
 *
 * Server-side, multi-tenant destination validation & health diagnostics.
 * Verifies:
 *  - Entity existence (detects deleted/missing records)
 *  - Tenant/store ownership (detects cross-tenant references)
 *  - Publication, availability & approval status
 *  - Theme compatibility & dynamic [id] route resolution
 */

import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  ContentDestination,
  DestinationValidationResult,
} from "@/types/website-builder";
import {
  checkThemeDestinationCompatibility,
  destinationTypeToEntityType,
  isSafeCustomUrl,
  resolveContentDestination,
} from "@/lib/website-builder/destination-registry";
import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";

export interface ValidateServerOptions {
  category?: string | null;
  variant?: string | null;
  explicitTemplateId?: string | null;
  tenantSlug?: string | null;
}

export async function validateDestinationServer(
  companyId: string,
  destination: ContentDestination | null | undefined,
  options: ValidateServerOptions = {}
): Promise<DestinationValidationResult> {
  if (!destination) {
    return {
      valid: true,
      status: "UNCONFIGURED",
      message: "No destination configured; visitors will be routed to the store catalog.",
      compatibleWithTheme: true,
      warnings: [],
    };
  }

  const compat = checkThemeDestinationCompatibility(
    destination,
    options.explicitTemplateId || options.category,
    options.variant
  );

  const resolved = resolveContentDestination({
    destination,
    category: options.category,
    variant: options.variant,
    explicitTemplateId: options.explicitTemplateId,
    tenantSlug: options.tenantSlug,
  });

  // 1. CUSTOM_URL
  if (destination.type === "CUSTOM_URL") {
    if (!isSafeCustomUrl(destination.customUrl)) {
      return {
        valid: false,
        status: "INVALID_CUSTOM_URL",
        message: "Custom URL is missing, malformed, or uses a disallowed protocol.",
        compatibleWithTheme: true,
        suggestedRepair: "Enter a valid https://, /, or # link, or select a store listing.",
        warnings: ["Invalid custom URL"],
      };
    }
    return {
      valid: true,
      status: "VALID",
      message: "Custom URL is valid.",
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      compatibleWithTheme: true,
      warnings: [],
    };
  }

  // 2. STORE_PAGE
  if (destination.type === "STORE_PAGE") {
    const template = resolveCanonicalTemplate(
      options.category,
      options.variant,
      options.explicitTemplateId
    );
    const page = template.defaultPages.find((candidate) =>
      (destination.pageId && candidate.id === destination.pageId) ||
      (destination.pageSlug && candidate.slug === destination.pageSlug) ||
      (destination.pageType && candidate.pageType === destination.pageType)
    );
    if (!page) {
      return {
        valid: false,
        status: "MISSING_STORE_PAGE",
        message: "Selected store page does not exist in the active theme.",
        compatibleWithTheme: false,
        suggestedRepair: "Choose a page supported by the active theme or clear this destination.",
        warnings: ["Store page missing from active theme"],
      };
    }
    return {
      valid: true,
      status: "VALID",
      message: "Store page destination is valid.",
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      compatibleWithTheme: compat.compatible,
      warnings: compat.warnings,
    };
  }

  // 3. CATEGORY
  if (destination.type === "CATEGORY") {
    const catId = destination.categoryId || destination.entityId;
    if (!catId) {
      return {
        valid: false,
        status: "MISSING_ENTITY_ID",
        message: "No category is attached to this destination.",
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Select an active category from your store.",
        warnings: ["Missing category ID"],
      };
    }
    if (!isValidObjectId(catId)) {
      return {
        valid: false,
        status: "LISTING_NOT_FOUND",
        message: "Selected category ID is invalid.",
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Select an active category from your store.",
        warnings: ["Invalid category ID"],
      };
    }
    const cat = await prisma.storeCategory.findFirst({
      where: { id: catId },
      select: { id: true, companyId: true, visible: true, displayName: true },
    });
    if (!cat) {
      return {
        valid: false,
        status: "LISTING_NOT_FOUND",
        message: "Selected category no longer exists.",
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Select an active category from your store.",
        warnings: ["Category deleted or missing"],
      };
    }
    if (cat.companyId !== companyId) {
      return {
        valid: false,
        status: "WRONG_TENANT",
        message: "Selected category belongs to another store.",
        compatibleWithTheme: false,
        suggestedRepair: "Select a category belonging to this store.",
        warnings: ["Cross-tenant category reference blocked"],
      };
    }
    if (cat.visible === false) {
      return {
        valid: false,
        status: "LISTING_UNPUBLISHED",
        message: "Selected category is currently hidden.",
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Make the category visible or choose another destination.",
        warnings: ["Category is hidden from storefront visitors"],
      };
    }
    return {
      valid: true,
      status: "VALID",
      message: "Category destination is valid.",
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      compatibleWithTheme: compat.compatible,
      warnings: compat.warnings,
    };
  }

  // 4. COLLECTION
  if (destination.type === "COLLECTION") {
    const colId = destination.collectionId || destination.entityId;
    if (!colId || !isValidObjectId(colId)) {
      return {
        valid: false,
        status: "MISSING_ENTITY_ID",
        message: "No collection selected.",
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Choose a store collection.",
        warnings: ["Missing collection ID"],
      };
    }
    const col = await prisma.collection.findFirst({
      where: { id: colId },
      select: { id: true, companyId: true, name: true },
    });
    if (!col) {
      return {
        valid: false,
        status: "LISTING_NOT_FOUND",
        message: "Selected collection no longer exists.",
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Select another collection.",
        warnings: ["Collection not found"],
      };
    }
    if (col.companyId !== companyId) {
      return {
        valid: false,
        status: "WRONG_TENANT",
        message: "Selected collection belongs to another store.",
        compatibleWithTheme: false,
        suggestedRepair: "Select a collection belonging to this store.",
        warnings: ["Cross-tenant collection blocked"],
      };
    }
    return {
      valid: true,
      status: "VALID",
      message: `Collection "${col.name}" is valid.`,
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      compatibleWithTheme: compat.compatible,
      warnings: compat.warnings,
    };
  }

  // 5. ENTITY DETAIL PAGES
  const entityId = destination.entityId?.trim();
  if (!entityId) {
    return {
      valid: false,
      status: "MISSING_ENTITY_ID",
      message: "No listing or item ID is attached to this destination.",
      compatibleWithTheme: compat.compatible,
      suggestedRepair: "Select a listing, product, or service from your inventory.",
      warnings: ["Missing entityId"],
    };
  }

  if (!isValidObjectId(entityId)) {
    return {
      valid: false,
      status: "LISTING_NOT_FOUND",
      message: "Invalid listing ID format.",
      compatibleWithTheme: compat.compatible,
      suggestedRepair: "Re-select a valid item from your store inventory.",
      warnings: ["Invalid ObjectId"],
    };
  }

  const entityType = destinationTypeToEntityType(destination.type, destination.entityType);

  // A. StorePackage
  if (entityType === "PACKAGE") {
    const pkg = await prisma.storePackage.findFirst({
      where: { id: entityId },
      select: { id: true, companyId: true, name: true, isPublished: true, status: true },
    });
    if (!pkg) {
      return {
        valid: false,
        status: "LISTING_NOT_FOUND",
        message: "Selected package was deleted or does not exist.",
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Select another package or listing.",
        warnings: ["Package not found"],
      };
    }
    if (pkg.companyId !== companyId) {
      return {
        valid: false,
        status: "WRONG_TENANT",
        message: "Selected package belongs to another store.",
        compatibleWithTheme: false,
        suggestedRepair: "Select a package owned by this store.",
        warnings: ["Cross-tenant package blocked"],
      };
    }
    if (!pkg.isPublished || !["ACTIVE", "FEATURED"].includes(pkg.status)) {
      return {
        valid: false,
        status: "LISTING_UNPUBLISHED",
        message: `Package "${pkg.name}" is unpublished or inactive (${pkg.status}).`,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Publish the package or choose an active listing.",
        warnings: ["Package is not publicly visible"],
      };
    }
    return {
      valid: compat.compatible,
      status: compat.compatible ? "VALID" : compat.status,
      message: compat.compatible ? `Package "${pkg.name}" is valid.` : compat.warnings[0] || "Theme fallback active.",
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      compatibleWithTheme: compat.compatible,
      warnings: compat.warnings,
    };
  }

  // B. Blog
  if (entityType === "BLOG") {
    const blog = await prisma.blog.findFirst({
      where: { id: entityId },
      select: { id: true, companyId: true, title: true, status: true, isDeleted: true },
    });
    if (!blog || blog.isDeleted) {
      return {
        valid: false,
        status: "LISTING_NOT_FOUND",
        message: "Selected article was deleted or does not exist.",
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Select another published article.",
        warnings: ["Blog not found"],
      };
    }
    if (blog.companyId !== companyId) {
      return {
        valid: false,
        status: "WRONG_TENANT",
        message: "Selected article belongs to another store.",
        compatibleWithTheme: false,
        suggestedRepair: "Select an article owned by this store.",
        warnings: ["Cross-tenant blog blocked"],
      };
    }
    if (blog.status !== "PUBLISHED") {
      return {
        valid: false,
        status: "LISTING_UNPUBLISHED",
        message: `Article "${blog.title}" is in ${blog.status} status.`,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Publish the article or select a published item.",
        warnings: ["Article is not published"],
      };
    }
    return {
      valid: compat.compatible,
      status: compat.compatible ? "VALID" : compat.status,
      message: compat.compatible ? `Article "${blog.title}" is valid.` : compat.warnings[0] || "Theme fallback active.",
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      compatibleWithTheme: compat.compatible,
      warnings: compat.warnings,
    };
  }

  // C. Service
  if (entityType === "SERVICE") {
    const service = await prisma.service.findFirst({
      where: { id: entityId },
      select: { id: true, companyId: true, name: true, status: true },
    });
    if (!service) {
      return {
        valid: false,
        status: "LISTING_NOT_FOUND",
        message: "Selected service was deleted or does not exist.",
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Select another active service.",
        warnings: ["Service not found"],
      };
    }
    if (service.companyId !== companyId) {
      return {
        valid: false,
        status: "WRONG_TENANT",
        message: "Selected service belongs to another store.",
        compatibleWithTheme: false,
        suggestedRepair: "Select a service owned by this store.",
        warnings: ["Cross-tenant service blocked"],
      };
    }
    if (service.status !== "ACTIVE") {
      return {
        valid: false,
        status: "LISTING_UNAVAILABLE",
        message: `Service "${service.name}" is currently ${service.status.toLowerCase()}.`,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Activate the service or choose another service.",
        warnings: ["Service is not active"],
      };
    }
    return {
      valid: compat.compatible,
      status: compat.compatible ? "VALID" : compat.status,
      message: compat.compatible
        ? `Service "${service.name}" is valid.`
        : compat.warnings[0] || "Theme compatibility warning.",
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      compatibleWithTheme: compat.compatible,
      warnings: compat.warnings,
    };
  }

  // D. MarketplaceListings (and fallback Product check)
  const listing = await prisma.marketplaceListings.findFirst({
    where: { id: entityId },
    select: {
      id: true,
      companyId: true,
      name: true,
      isAvailable: true,
      ghubaStatus: true,
      itemType: true,
      status: true,
      showOnGhuba: true,
      ghubaAdminApproved: true,
    },
  });

  if (listing) {
    if (listing.companyId !== companyId) {
      return {
        valid: false,
        status: "WRONG_TENANT",
        message: "Selected listing belongs to another store.",
        compatibleWithTheme: false,
        suggestedRepair: "Select a listing from your own store inventory.",
        warnings: ["Cross-tenant listing blocked"],
      };
    }
    if (listing.isAvailable === false) {
      return {
        valid: false,
        status: "LISTING_UNAVAILABLE",
        message: `Listing "${listing.name}" is currently marked unavailable.`,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Mark the listing available or choose another item.",
        warnings: ["Listing is unavailable"],
      };
    }
    if (listing.ghubaStatus === "REJECTED") {
      return {
        valid: false,
        status: "LISTING_UNPUBLISHED",
        message: `Listing "${listing.name}" is rejected (${listing.ghubaStatus}).`,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Select an approved listing.",
        warnings: ["Listing rejected"],
      };
    }
    if (listing.status !== "ACTIVE") {
      return {
        valid: false,
        status: "LISTING_UNPUBLISHED",
        message: `Listing "${listing.name}" is not active.`,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Activate the listing or select a published listing.",
        warnings: ["Listing is not active"],
      };
    }
    const activeTemplateId = (options.explicitTemplateId || "").toLowerCase();
    const isGhubaTemplate = activeTemplateId.includes("ghuba");
    if (
      isGhubaTemplate &&
      (listing.showOnGhuba === false ||
        listing.ghubaAdminApproved === false ||
        listing.ghubaStatus !== "APPROVED")
    ) {
      return {
        valid: false,
        status: "LISTING_UNPUBLISHED",
        message: `Listing "${listing.name}" is not published on Ghuba.`,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Publish and approve the listing on Ghuba, or choose another listing.",
        warnings: ["Listing is not visible on Ghuba"],
      };
    }

    return {
      valid: compat.compatible,
      status: compat.compatible ? "VALID" : compat.status,
      message: compat.compatible
        ? `Listing "${listing.name}" is valid.`
        : compat.warnings[0] || "Theme compatibility warning.",
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      fallbackUsed: resolved.isFallback,
      compatibleWithTheme: compat.compatible,
      warnings: compat.warnings,
    };
  }

  // Check if it was a raw Product ID (and check if a linked marketplaceListing exists or if Product exists)
  const product = await prisma.product.findFirst({
    where: { id: entityId },
    select: { id: true, companyId: true, name: true, isAvailable: true },
  });

  if (product) {
    if (product.companyId !== companyId) {
      return {
        valid: false,
        status: "WRONG_TENANT",
        message: "Selected product belongs to another store.",
        compatibleWithTheme: false,
        suggestedRepair: "Select a product from your own store.",
        warnings: ["Cross-tenant product blocked"],
      };
    }
    if (product.isAvailable === false) {
      return {
        valid: false,
        status: "LISTING_UNAVAILABLE",
        message: `Product "${product.name}" is unavailable.`,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
        compatibleWithTheme: compat.compatible,
        suggestedRepair: "Mark product available or select another.",
        warnings: ["Product is unavailable"],
      };
    }
    return {
      valid: compat.compatible,
      status: compat.compatible ? "VALID" : compat.status,
      message: `Product "${product.name}" is valid.`,
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
      compatibleWithTheme: compat.compatible,
      warnings: compat.warnings,
    };
  }

  return {
    valid: false,
    status: "LISTING_NOT_FOUND",
    message: "Selected listing or product has been deleted or no longer exists.",
    compatibleWithTheme: compat.compatible,
    suggestedRepair: "Replace this destination with an active listing from your store.",
    warnings: ["Entity not found in database"],
  };
}
