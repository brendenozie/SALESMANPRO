/**
 * app/api/stores/[id]/destinations/route.ts
 *
 * Tenant-isolated Destination Catalog & Validation API.
 * - GET: Returns searchable, filterable listings, products, services, packages,
 *        categories, collections, blogs, and store pages belonging ONLY to the store.
 * - POST: Validates one or more ContentDestination objects server-side against
 *         ownership, availability, publication, and the active store theme.
 */

import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { buildStoreOwnershipWhere } from "@/lib/stores/store-domain";
import {
  getThemeDestinationProfile,
  resolveContentDestination,
} from "@/lib/website-builder/destination-registry";
import { validateDestinationServer } from "@/lib/website-builder/destination-validator.server";
import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import { ContentDestination } from "@/types/website-builder";

export const dynamic = "force-dynamic";

function extractFirstImage(images: any): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images[0];
  if (typeof first === "string") return first;
  if (first && typeof first === "object" && typeof first.url === "string") return first.url;
  return null;
}

function inferEntityTypeFromListing(listing: {
  itemType?: string | null;
  category?: string | null;
  make?: string | null;
  propertyTypeId?: string | null;
  bedrooms?: any[];
}): { entityType: string; destinationType: ContentDestination["type"] } {
  const itemType = (listing.itemType || "PRODUCT").toUpperCase();
  const cat = (listing.category || "").toLowerCase();

  if (itemType === "SERVICE") return { entityType: "SERVICE", destinationType: "SERVICE" };
  if (itemType === "PACKAGE") return { entityType: "PACKAGE", destinationType: "PACKAGE" };
  if (listing.make || cat.includes("automotive") || cat.includes("vehicle") || cat.includes("car")) {
    return { entityType: "VEHICLE", destinationType: "VEHICLE" };
  }
  if (listing.propertyTypeId || (Array.isArray(listing.bedrooms) && listing.bedrooms.length > 0) || cat.includes("real estate") || cat.includes("property")) {
    return { entityType: "PROPERTY", destinationType: "PROPERTY" };
  }
  if (cat.includes("restaurant") || cat.includes("food") || cat.includes("menu")) {
    return { entityType: "MENU_ITEM", destinationType: "MENU_ITEM" };
  }
  if (cat.includes("event") || cat.includes("ticket")) {
    return { entityType: "EVENT", destinationType: "EVENT" };
  }
  if (cat.includes("course") || cat.includes("education")) {
    return { entityType: "COURSE", destinationType: "COURSE" };
  }
  return { entityType: "MARKETPLACE_LISTING", destinationType: "LISTING" };
}

async function getDestinationsCatalog(
  req: NextRequest,
  context: { params: { id: string }; user?: any }
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  if (!isValidObjectId(params.id)) {
    return formatResponse(false, null, "Invalid store ID format", 400);
  }

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(params.id, actor),
    select: {
      id: true,
      slug: true,
      name: true,
      category: true,
      variant: true,
      currency: true,
      website: {
        select: { templateKey: true },
      },
    },
  });

  if (!company) {
    return formatResponse(false, null, "Store not found", 404);
  }

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim();
  const entityFilter = (url.searchParams.get("entityType") || "ALL").toUpperCase();
  const templateOverride = url.searchParams.get("templateKey") || company.website?.templateKey;
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 40), 1), 100);

  const profile = getThemeDestinationProfile(
    company.category,
    company.variant,
    templateOverride
  );
  const template = resolveCanonicalTemplate(
    company.category,
    company.variant,
    templateOverride
  );

  const nameWhere = q
    ? { name: { contains: q, mode: "insensitive" as const } }
    : {};

  // Parallel tenant-scoped queries
  const [listings, packages, categories, collections, blogs, products, services] = await Promise.all([
    prisma.marketplaceListings.findMany({
      where: { companyId: company.id, ...nameWhere },
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        category: true,
        itemType: true,
        images: true,
        sellingPrice: true,
        finalPrice: true,
        isAvailable: true,
        ghubaStatus: true,
        ghubaAdminApproved: true,
        make: true,
        propertyTypeId: true,
        bedrooms: true,
      },
    }),
    prisma.storePackage.findMany({
      where: { companyId: company.id, ...nameWhere },
      take: 25,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        images: true,
        basePrice: true,
        currency: true,
        isPublished: true,
        status: true,
      },
    }),
    prisma.storeCategory.findMany({
      where: { companyId: company.id },
      orderBy: { sortOrder: "asc" },
      take: 50,
      include: { category: { select: { id: true, name: true } } },
    }),
    prisma.collection.findMany({
      where: { companyId: company.id, ...nameWhere },
      orderBy: { order: "asc" },
      take: 30,
      select: { id: true, name: true, slug: true, image: true },
    }),
    prisma.blog.findMany({
      where: {
        companyId: company.id,
        isDeleted: false,
        ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
      },
      take: 20,
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, slug: true, coverImage: true, status: true },
    }),
    prisma.product.findMany({
      where: {
        companyId: company.id,
        ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      },
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        category: true,
        images: true,
        sellingPrice: true,
        finalPrice: true,
        isAvailable: true,
        make: true,
        propertyTypeId: true,
      },
    }),
    prisma.service.findMany({
      where: {
        companyId: company.id,
        ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      },
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        duration: true,
        status: true,
      },
    }),
  ]);

  const items: any[] = [];

  for (const l of listings) {
    const inferred = inferEntityTypeFromListing(l);
    if (entityFilter !== "ALL" && entityFilter !== inferred.entityType && entityFilter !== "LISTING") {
      continue;
    }
    const dest: ContentDestination = {
      type: inferred.destinationType,
      entityType: inferred.entityType,
      entityId: l.id,
      entityTitle: l.name,
    };
    const resolved = resolveContentDestination({
      destination: dest,
      category: company.category,
      variant: company.variant,
      explicitTemplateId: templateOverride,
      tenantSlug: company.slug,
    });
    items.push({
      id: l.id,
      entityType: inferred.entityType,
      destinationType: inferred.destinationType,
      title: l.name,
      subtitle: l.category || l.itemType || "Listing",
      description: l.description || "",
      image: extractFirstImage(l.images),
      price: l.finalPrice ?? l.sellingPrice ?? null,
      currency: company.currency || "KES",
      isAvailable: l.isAvailable,
      isPublished: l.isAvailable,
      approvalStatus: l.ghubaStatus || (l.ghubaAdminApproved ? "APPROVED" : "PENDING"),
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
    });
  }

  if (entityFilter === "ALL" || entityFilter === "PRODUCT" || entityFilter === "VEHICLE" || entityFilter === "PROPERTY") {
    for (const product of products) {
      const cat = (product.category || "").toLowerCase();
      let entityType = "PRODUCT";
      let destinationType: ContentDestination["type"] = "PRODUCT";
      if (product.make || cat.includes("automotive") || cat.includes("vehicle") || cat.includes("car")) {
        entityType = "VEHICLE";
        destinationType = "VEHICLE";
      } else if (product.propertyTypeId || cat.includes("real estate") || cat.includes("property")) {
        entityType = "PROPERTY";
        destinationType = "PROPERTY";
      }
      if (entityFilter !== "ALL" && entityFilter !== entityType) continue;

      const dest: ContentDestination = {
        type: destinationType,
        entityType,
        entityId: product.id,
        entityTitle: product.name,
      };
      const resolved = resolveContentDestination({
        destination: dest,
        category: company.category,
        variant: company.variant,
        explicitTemplateId: templateOverride,
        tenantSlug: company.slug,
      });
      items.push({
        id: product.id,
        entityType,
        destinationType,
        title: product.name,
        subtitle: product.category || entityType,
        image: extractFirstImage(product.images),
        price: product.finalPrice ?? product.sellingPrice ?? null,
        currency: company.currency || "KES",
        isAvailable: product.isAvailable,
        isPublished: product.isAvailable,
        approvalStatus: product.isAvailable ? "ACTIVE" : "INACTIVE",
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
      });
    }
  }

  if (entityFilter === "ALL" || entityFilter === "SERVICE") {
    for (const service of services) {
      const dest: ContentDestination = {
        type: "SERVICE",
        entityType: "SERVICE",
        entityId: service.id,
        entityTitle: service.name,
      };
      const resolved = resolveContentDestination({
        destination: dest,
        category: company.category,
        variant: company.variant,
        explicitTemplateId: templateOverride,
        tenantSlug: company.slug,
      });
      items.push({
        id: service.id,
        entityType: "SERVICE",
        destinationType: "SERVICE",
        title: service.name,
        subtitle: service.duration ? `Service · ${service.duration}` : "Service",
        image: null,
        price: service.price,
        currency: company.currency || "KES",
        isAvailable: service.status === "ACTIVE",
        isPublished: service.status === "ACTIVE",
        approvalStatus: service.status,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
      });
    }
  }

  if (entityFilter === "ALL" || entityFilter === "PACKAGE") {
    for (const p of packages) {
      const dest: ContentDestination = {
        type: "PACKAGE",
        entityType: "PACKAGE",
        entityId: p.id,
        entitySlug: p.slug,
        entityTitle: p.name,
      };
      const resolved = resolveContentDestination({
        destination: dest,
        category: company.category,
        variant: company.variant,
        explicitTemplateId: templateOverride,
        tenantSlug: company.slug,
      });
      items.push({
        id: p.id,
        entityType: "PACKAGE",
        destinationType: "PACKAGE",
        title: p.name,
        subtitle: "Package",
        image: p.images?.[0] || null,
        price: p.basePrice,
        currency: p.currency || company.currency || "KES",
        isAvailable: ["ACTIVE", "FEATURED"].includes(p.status),
        isPublished: p.isPublished,
        approvalStatus: p.status,
        slug: p.slug,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
      });
    }
  }

  if (entityFilter === "ALL" || entityFilter === "BLOG") {
    for (const b of blogs) {
      const dest: ContentDestination = {
        type: "BLOG",
        entityType: "BLOG",
        entityId: b.id,
        entitySlug: b.slug,
        entityTitle: b.title,
      };
      const resolved = resolveContentDestination({
        destination: dest,
        category: company.category,
        variant: company.variant,
        explicitTemplateId: templateOverride,
        tenantSlug: company.slug,
      });
      items.push({
        id: b.id,
        entityType: "BLOG",
        destinationType: "BLOG",
        title: b.title,
        subtitle: "Blog Article",
        image: b.coverImage || null,
        price: null,
        currency: null,
        isAvailable: b.status === "PUBLISHED",
        isPublished: b.status === "PUBLISHED",
        approvalStatus: b.status,
        slug: b.slug,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
      });
    }
  }

  const formattedCategories = categories
    .map((c) => {
      const name = c.displayName || c.category?.name || "Category";
      if (q && !name.toLowerCase().includes(q.toLowerCase())) return null;
      const dest: ContentDestination = {
        type: "CATEGORY",
        entityType: "CATEGORY",
        categoryId: c.id,
        entityTitle: name,
      };
      const resolved = resolveContentDestination({
        destination: dest,
        category: company.category,
        variant: company.variant,
        explicitTemplateId: templateOverride,
        tenantSlug: company.slug,
      });
      return {
        id: c.id,
        entityType: "CATEGORY",
        destinationType: "CATEGORY",
        title: name,
        image: c.image || null,
        isAvailable: c.visible,
        resolvedPath: resolved.relativePath,
        resolvedUrl: resolved.url,
      };
    })
    .filter(Boolean);

  const formattedCollections = collections.map((col) => {
    const dest: ContentDestination = {
      type: "COLLECTION",
      entityType: "COLLECTION",
      collectionId: col.id,
      entityTitle: col.name,
    };
    const resolved = resolveContentDestination({
      destination: dest,
      category: company.category,
      variant: company.variant,
      explicitTemplateId: templateOverride,
      tenantSlug: company.slug,
    });
    return {
      id: col.id,
      entityType: "COLLECTION",
      destinationType: "COLLECTION",
      title: col.name,
      slug: col.slug,
      image: col.image || null,
      isAvailable: true,
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
    };
  });

  const storePages = template.defaultPages.map((p) => {
    const dest: ContentDestination = {
      type: "STORE_PAGE",
      pageId: p.id,
      pageSlug: p.slug,
      pageType: p.pageType,
      entityTitle: p.title,
    };
    const resolved = resolveContentDestination({
      destination: dest,
      category: company.category,
      variant: company.variant,
      explicitTemplateId: templateOverride,
      tenantSlug: company.slug,
      storePages: template.defaultPages,
    });
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      pageType: p.pageType,
      resolvedPath: resolved.relativePath,
      resolvedUrl: resolved.url,
    };
  });

  return formatResponse(true, {
    storeId: company.id,
    storeSlug: company.slug,
    templateId: profile.templateId,
    themeProfile: profile,
    items,
    categories: formattedCategories,
    collections: formattedCollections,
    storePages,
  }, "Destinations catalog loaded");
}

async function validateDestinationsPost(
  req: NextRequest,
  context: { params: { id: string }; user?: any }
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  if (!isValidObjectId(params.id)) {
    return formatResponse(false, null, "Invalid store ID format", 400);
  }

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(params.id, actor),
    select: {
      id: true,
      slug: true,
      category: true,
      variant: true,
      website: { select: { templateKey: true } },
    },
  });

  if (!company) {
    return formatResponse(false, null, "Store not found", 404);
  }

  const body = await req.json();
  const templateOverride = body.templateKey || company.website?.templateKey;

  if (Array.isArray(body.destinations)) {
    const results = await Promise.all(
      body.destinations.map((d: ContentDestination | null) =>
        validateDestinationServer(company.id, d, {
          category: company.category,
          variant: company.variant,
          explicitTemplateId: templateOverride,
          tenantSlug: company.slug,
        })
      )
    );
    return formatResponse(true, { results }, "Batch validation complete");
  }

  const result = await validateDestinationServer(company.id, body.destination, {
    category: company.category,
    variant: company.variant,
    explicitTemplateId: templateOverride,
    tenantSlug: company.slug,
  });

  return formatResponse(true, result, "Destination validated");
}

export const GET = withApiHandler(getDestinationsCatalog);
export const POST = withApiHandler(validateDestinationsPost);
