/**
 * app/api/stores/[id]/hero-promos/route.ts
 *
 * Tenant-isolated Admin API for managing Store Hero Slides & Promotions
 * (including 1-click "Promote Listing" from Admin Marketplace Listings).
 * Syncs changes bidirectionally to Website draftConfig & publishedConfig and purges caches.
 */

import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { buildStoreOwnershipWhere } from "@/lib/stores/store-domain";
import { resolveContentDestination } from "@/lib/website-builder/destination-registry";
import { validateDestinationServer } from "@/lib/website-builder/destination-validator.server";
import { syncCompanyToWebsiteConfig } from "@/lib/website-builder/store-website-sync";
import { invalidateAllStoreAndWebsiteCaches } from "@/lib/website-builder/store-website-cache";
import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import {
  ContentDestination,
  ContentDestinationSchema,
} from "@/types/website-builder";

export const dynamic = "force-dynamic";

function extractFirstImage(images: any): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images[0];
  if (typeof first === "string") return first;
  if (first && typeof first === "object" && typeof first.url === "string") return first.url;
  return null;
}

async function syncWebsiteAfterMutation(companyId: string, changedHero: boolean, changedPromo: boolean) {
  const fullCompany = await prisma.company.findUnique({
    where: { id: companyId },
    include: {
      heroSlides: { orderBy: { order: "asc" } },
      promotions: true,
      website: true,
    },
  });
  if (!fullCompany) return;

  if (fullCompany.website) {
    const hydratedCompany = {
      ...fullCompany,
      heroSlides: fullCompany.heroSlides.map((h: any) => ({
        ...h,
        destination: h.destination || (h.stats as any)?.__destination || null,
      })),
    };
    const template = resolveCanonicalTemplate(
      fullCompany.category,
      fullCompany.variant,
      fullCompany.website.templateKey
    );

    const nextDraft = fullCompany.website.draftConfig
      ? syncCompanyToWebsiteConfig(
          fullCompany.website.draftConfig as any,
          hydratedCompany
        )
      : undefined;

    const nextPublished = fullCompany.website.publishedConfig
      ? syncCompanyToWebsiteConfig(
          fullCompany.website.publishedConfig as any,
          hydratedCompany
        )
      : undefined;

    await prisma.website.update({
      where: { id: fullCompany.website.id },
      data: {
        ...(nextDraft ? { draftConfig: nextDraft as any } : {}),
        ...(nextPublished ? { publishedConfig: nextPublished as any } : {}),
      },
    });
  }

  await invalidateAllStoreAndWebsiteCaches({
    companyId: fullCompany.id,
    slug: fullCompany.slug,
    userId: fullCompany.userId,
  });
}

async function getHeroPromos(
  _req: NextRequest,
  context: { params: { id: string }; user?: any }
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) return formatResponse(false, null, "Unauthorized", 401);
  if (!isValidObjectId(params.id)) return formatResponse(false, null, "Invalid store ID", 400);

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(params.id, actor),
    include: {
      heroSlides: { orderBy: { order: "asc" } },
      promotions: { orderBy: { createdAt: "desc" } },
      website: {
        select: { templateKey: true, draftConfig: true, publishedConfig: true },
      },
    },
  });

  if (!company) return formatResponse(false, null, "Store not found", 404);

  const templateKey = company.website?.templateKey;
  const cfg = (company.website?.publishedConfig || company.website?.draftConfig) as any;
  const home = cfg?.pages?.find((p: any) => p.isHomepage || p.slug === "home");
  const promoSec = home?.sections?.find((s: any) => s.type === "ctaBanner" || s.id?.includes("promo"));
  const promoSectionList: any[] = Array.isArray(promoSec?.content?.promotions)
    ? promoSec.content.promotions
    : [];
  const promoOrderMap = new Map<string, number>();
  const promoDestById = new Map<string, ContentDestination>();
  promoSectionList.forEach((item: any, idx: number) => {
    if (item?.id) promoOrderMap.set(item.id, idx);
    if (item?.id && item?.destination) promoDestById.set(item.id, item.destination);
  });

  const orderedPromos = [...company.promotions].sort((a: any, b: any) => {
    const idxA = promoOrderMap.has(a.id) ? promoOrderMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const idxB = promoOrderMap.has(b.id) ? promoOrderMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
    return idxA - idxB;
  });

  const heroSlides = await Promise.all(
    company.heroSlides.map(async (h: any) => {
      const dest: ContentDestination | null =
        h.destination || (h.stats as any)?.__destination || null;
      const health = await validateDestinationServer(company.id, dest, {
        category: company.category,
        variant: company.variant,
        explicitTemplateId: templateKey,
        tenantSlug: company.slug,
      });
      return { ...h, destination: dest, health };
    })
  );

  const promotions = await Promise.all(
    orderedPromos.map(async (p: any, idx: number) => {
      const dest: ContentDestination | null =
        p.destination || promoDestById.get(p.id) || promoSectionList[idx]?.destination || null;
      const health = await validateDestinationServer(company.id, dest, {
        category: company.category,
        variant: company.variant,
        explicitTemplateId: templateKey,
        tenantSlug: company.slug,
      });
      return { ...p, destination: dest, health };
    })
  );

  return formatResponse(
    true,
    {
      storeId: company.id,
      storeSlug: company.slug,
      category: company.category,
      variant: company.variant,
      templateKey: templateKey || null,
      heroSlides,
      promotions,
    },
    "Hero slides and promotions loaded"
  );
}

async function createHeroOrPromo(
  req: NextRequest,
  context: { params: { id: string }; user?: any }
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) return formatResponse(false, null, "Unauthorized", 401);
  if (!isValidObjectId(params.id)) return formatResponse(false, null, "Invalid store ID", 400);

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(params.id, actor),
    select: {
      id: true,
      slug: true,
      category: true,
      variant: true,
      currency: true,
      website: { select: { templateKey: true } },
    },
  });
  if (!company) return formatResponse(false, null, "Store not found", 404);

  const body = await req.json();
  const target: "HERO" | "PROMO" = body.target === "PROMO" ? "PROMO" : "HERO";
  const templateKey = company.website?.templateKey;

  let destination: ContentDestination | null = body.destination || null;
  let title = body.headline || body.title || "";
  let description = body.subline || body.description || "";
  let imageUrl = body.imageUrl || body.bannerUrl || "";
  let priceText = body.price || "";

  // If promoting a listing directly from Admin Marketplace Listings
  if (body.listingId) {
    if (!isValidObjectId(body.listingId)) {
      return formatResponse(false, null, "Invalid listing ID", 400);
    }
    const listing = await prisma.marketplaceListings.findFirst({
      where: { id: body.listingId, companyId: company.id },
      select: {
        id: true,
        name: true,
        description: true,
        images: true,
        sellingPrice: true,
        finalPrice: true,
        itemType: true,
        category: true,
        make: true,
        propertyTypeId: true,
      },
    });
    if (!listing) {
      return formatResponse(false, null, "Listing not found in this store", 404);
    }

    const itemType = (listing.itemType || "PRODUCT").toUpperCase();
    const cat = (listing.category || "").toLowerCase();
    let entityType = "MARKETPLACE_LISTING";
    let destType: ContentDestination["type"] = "LISTING";
    if (itemType === "SERVICE") { entityType = "SERVICE"; destType = "SERVICE"; }
    else if (listing.make || cat.includes("automotive") || cat.includes("vehicle") || cat.includes("car")) { entityType = "VEHICLE"; destType = "VEHICLE"; }
    else if (listing.propertyTypeId || cat.includes("real estate") || cat.includes("property")) { entityType = "PROPERTY"; destType = "PROPERTY"; }
    else if (cat.includes("restaurant") || cat.includes("food") || cat.includes("menu")) { entityType = "MENU_ITEM"; destType = "MENU_ITEM"; }
    else if (cat.includes("event") || cat.includes("ticket")) { entityType = "EVENT"; destType = "EVENT"; }
    else if (cat.includes("course") || cat.includes("education")) { entityType = "COURSE"; destType = "COURSE"; }

    const firstImg = extractFirstImage(listing.images);
    if (!title) title = listing.name;
    if (!description) description = listing.description || `Explore ${listing.name}`;
    if (!imageUrl && firstImg) imageUrl = firstImg;
    if (!priceText && (listing.finalPrice || listing.sellingPrice)) {
      priceText = `${company.currency || "KES"} ${Number(listing.finalPrice || listing.sellingPrice).toLocaleString()}`;
    }

    destination = {
      type: destType,
      entityType,
      entityId: listing.id,
      entityTitle: listing.name,
      entityImage: firstImg || undefined,
    };
  }

  if (destination) {
    const parsedDestination = ContentDestinationSchema.safeParse(destination);
    if (!parsedDestination.success) {
      return formatResponse(
        false,
        null,
        "Invalid destination configuration",
        400
      );
    }
    destination = parsedDestination.data;
  }

  const resolved = resolveContentDestination({
    destination,
    legacyCtaLink: body.ctaLink,
    category: company.category,
    variant: company.variant,
    explicitTemplateId: templateKey,
  });

  if (destination) {
    const health = await validateDestinationServer(company.id, destination, {
      category: company.category,
      variant: company.variant,
      explicitTemplateId: templateKey,
      tenantSlug: company.slug,
    });
    if (!health.valid) {
      return formatResponse(
        false,
        { health },
        health.message || "Destination is not valid",
        400
      );
    }
  }

  if (destination) {
    destination.resolvedPath = resolved.relativePath;
  }

  if (target === "HERO") {
    const count = await prisma.banner.count({ where: { companyId: company.id } });
    const created = await prisma.banner.create({
      data: {
        companyId: company.id,
        type: "image",
        headline: title || "Featured Offer",
        subline: description || "Discover our featured selection.",
        imageUrl: imageUrl || "",
        ctaText: body.ctaText || "Shop Now",
        ctaLink: resolved.relativePath,
        destination: destination ? (destination as any) : undefined,
        badgeText: body.badgeText || "Featured",
        price: priceText || null,
        order: count,
        stats: destination ? ({ __destination: destination } as any) : undefined,
      },
    });
    await syncWebsiteAfterMutation(company.id, true, false);
    return formatResponse(true, { ...created, destination }, "Hero slide created", 201);
  } else {
    const created = await prisma.promotion.create({
      data: {
        companyId: company.id,
        title: title || "Featured Promotion",
        description: description || "Limited time offer.",
        ctaText: body.ctaText || "Claim Offer",
        ctaLink: resolved.relativePath,
        destination: destination ? (destination as any) : undefined,
        bannerUrl: imageUrl || null,
        badgeText: body.badgeText || "Featured",
        price: priceText || null,
        code: body.code || null,
        perks: [],
        trustLogos: [],
      },
    });
    await syncWebsiteAfterMutation(company.id, false, true);
    return formatResponse(true, { ...created, destination }, "Promotion created", 201);
  }
}

async function updateHeroOrPromo(
  req: NextRequest,
  context: { params: { id: string }; user?: any }
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) return formatResponse(false, null, "Unauthorized", 401);
  if (!isValidObjectId(params.id)) return formatResponse(false, null, "Invalid store ID", 400);

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(params.id, actor),
    select: {
      id: true,
      category: true,
      variant: true,
      website: { select: { templateKey: true } },
    },
  });
  if (!company) return formatResponse(false, null, "Store not found", 404);

  const body = await req.json();
  const kind: "HERO" | "PROMO" = body.kind === "PROMO" ? "PROMO" : "HERO";
  const itemId = body.itemId;
  if (!itemId || !isValidObjectId(itemId)) {
    return formatResponse(false, null, "Invalid itemId", 400);
  }

  const patch = body.patch || {};
  const dest: ContentDestination | null | undefined = patch.destination;
  let resolvedCtaLink = patch.ctaLink;
  if (dest !== undefined) {
    if (dest !== null) {
      const parsedDestination = ContentDestinationSchema.safeParse(dest);
      if (!parsedDestination.success) {
        return formatResponse(
          false,
          null,
          "Invalid destination configuration",
          400
        );
      }
    }

    const health = await validateDestinationServer(
      company.id,
      dest,
      {
        category: company.category,
        variant: company.variant,
        explicitTemplateId: company.website?.templateKey,
      }
    );
    if (!health.valid) {
      return formatResponse(
        false,
        { health },
        health.message || "Destination is not valid",
        400
      );
    }

    resolvedCtaLink = resolveContentDestination({
      destination: dest,
      legacyCtaLink: patch.ctaLink,
      category: company.category,
      variant: company.variant,
      explicitTemplateId: company.website?.templateKey,
    }).relativePath;
  }

  if (kind === "HERO") {
    const existing = await prisma.banner.findFirst({
      where: { id: itemId, companyId: company.id },
    });
    if (!existing) return formatResponse(false, null, "Hero slide not found", 404);

    const prevStats =
      existing.stats && typeof existing.stats === "object" && !Array.isArray(existing.stats)
        ? { ...(existing.stats as Record<string, any>) }
        : {};
    if (dest !== undefined) {
      if (dest) prevStats.__destination = dest;
      else delete prevStats.__destination;
    }

    const updated = await prisma.banner.update({
      where: { id: itemId },
      data: {
        ...(patch.headline !== undefined ? { headline: patch.headline } : {}),
        ...(patch.subline !== undefined ? { subline: patch.subline } : {}),
        ...(patch.ctaText !== undefined ? { ctaText: patch.ctaText } : {}),
        ...(resolvedCtaLink !== undefined ? { ctaLink: resolvedCtaLink } : {}),
        ...(dest !== undefined ? { destination: dest ? (dest as any) : null } : {}),
        ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
        ...(patch.badgeText !== undefined ? { badgeText: patch.badgeText } : {}),
        ...(patch.price !== undefined ? { price: patch.price } : {}),
        ...(patch.order !== undefined ? { order: Number(patch.order) } : {}),
        ...(dest !== undefined ? { stats: Object.keys(prevStats).length ? prevStats : null } : {}),
      },
    });
    await syncWebsiteAfterMutation(company.id, true, false);
    return formatResponse(true, { ...updated, destination: dest ?? (prevStats.__destination || null) }, "Hero slide updated");
  } else {
    const existing = await prisma.promotion.findFirst({
      where: { id: itemId, companyId: company.id },
    });
    if (!existing) return formatResponse(false, null, "Promotion not found", 404);

    const updated = await prisma.promotion.update({
      where: { id: itemId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.ctaText !== undefined ? { ctaText: patch.ctaText } : {}),
        ...(resolvedCtaLink !== undefined ? { ctaLink: resolvedCtaLink } : {}),
        ...(dest !== undefined ? { destination: dest ? (dest as any) : null } : {}),
        ...(patch.bannerUrl !== undefined ? { bannerUrl: patch.bannerUrl } : {}),
        ...(patch.badgeText !== undefined ? { badgeText: patch.badgeText } : {}),
        ...(patch.price !== undefined ? { price: patch.price } : {}),
      },
    });
    await syncWebsiteAfterMutation(company.id, false, true);
    return formatResponse(true, { ...updated, destination: dest ?? null }, "Promotion updated");
  }
}

async function deleteHeroOrPromo(
  req: NextRequest,
  context: { params: { id: string }; user?: any }
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) return formatResponse(false, null, "Unauthorized", 401);
  if (!isValidObjectId(params.id)) return formatResponse(false, null, "Invalid store ID", 400);

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(params.id, actor),
    select: { id: true },
  });
  if (!company) return formatResponse(false, null, "Store not found", 404);

  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") === "PROMO" ? "PROMO" : "HERO";
  const itemId = url.searchParams.get("itemId") || "";
  if (!isValidObjectId(itemId)) return formatResponse(false, null, "Invalid itemId", 400);

  if (kind === "HERO") {
    const res = await prisma.banner.deleteMany({
      where: { id: itemId, companyId: company.id },
    });
    if (res.count === 0) return formatResponse(false, null, "Hero slide not found", 404);
    await syncWebsiteAfterMutation(company.id, true, false);
  } else {
    const res = await prisma.promotion.deleteMany({
      where: { id: itemId, companyId: company.id },
    });
    if (res.count === 0) return formatResponse(false, null, "Promotion not found", 404);
    await syncWebsiteAfterMutation(company.id, false, true);
  }

  return formatResponse(true, { deleted: itemId }, `${kind} deleted`);
}

async function reorderHeroOrPromos(
  req: NextRequest,
  context: { params: { id: string }; user?: any }
) {
  const { params } = context;
  const session = context.user ? null : await getAuthSession();
  const actor = context.user || session?.user;
  if (!actor?.id) return formatResponse(false, null, "Unauthorized", 401);
  if (!isValidObjectId(params.id)) return formatResponse(false, null, "Invalid store ID", 400);

  const company = await prisma.company.findFirst({
    where: buildStoreOwnershipWhere(params.id, actor),
    include: {
      heroSlides: { orderBy: { order: "asc" } },
      promotions: true,
      website: true,
    },
  });
  if (!company) return formatResponse(false, null, "Store not found", 404);

  const body = await req.json();
  const kind: "HERO" | "PROMO" = body.kind === "PROMO" ? "PROMO" : "HERO";
  const orderedIds: string[] = Array.isArray(body.orderedIds) ? body.orderedIds : [];
  if (orderedIds.length === 0) {
    return formatResponse(false, null, "orderedIds is required", 400);
  }

  if (kind === "HERO") {
    await Promise.all(
      orderedIds.map((id, idx) =>
        prisma.banner.updateMany({
          where: { id, companyId: company.id },
          data: { order: idx },
        })
      )
    );
    await syncWebsiteAfterMutation(company.id, true, false);
    return formatResponse(true, { orderedIds }, "Hero slides reordered");
  } else {
    const promoMap = new Map(company.promotions.map((p) => [p.id, p]));
    const reorderedPromos = orderedIds
      .map((id) => promoMap.get(id))
      .filter(Boolean) as any[];
    for (const p of company.promotions) {
      if (!orderedIds.includes(p.id)) reorderedPromos.push(p);
    }

    if (company.website) {
      const applyOrderToConfig = (cfg: any) => {
        if (!cfg || !Array.isArray(cfg.pages)) return cfg;
        const nextCfg = JSON.parse(JSON.stringify(cfg));
        const existingDests = new Map<string, any>();
        for (const page of nextCfg.pages) {
          for (const sec of page.sections || []) {
            if (Array.isArray(sec.content?.promotions)) {
              for (const pr of sec.content.promotions) {
                if (pr?.id && pr?.destination) existingDests.set(pr.id, pr.destination);
              }
            }
          }
        }
        const hydratedPromos = reorderedPromos.map((p: any) => ({
          ...p,
          destination: p.destination || existingDests.get(p.id) || null,
        }));
        return syncCompanyToWebsiteConfig(nextCfg, { ...company, promotions: hydratedPromos });
      };

      await prisma.website.update({
        where: { id: company.website.id },
        data: {
          ...(company.website.draftConfig ? { draftConfig: applyOrderToConfig(company.website.draftConfig) as any } : {}),
          ...(company.website.publishedConfig ? { publishedConfig: applyOrderToConfig(company.website.publishedConfig) as any } : {}),
        },
      });
    }

    await invalidateAllStoreAndWebsiteCaches({
      companyId: company.id,
      slug: company.slug,
      userId: company.userId,
    });
    return formatResponse(true, { orderedIds }, "Promotions reordered");
  }
}

export const GET = withApiHandler(getHeroPromos);
export const POST = withApiHandler(createHeroOrPromo);
export const PATCH = withApiHandler(updateHeroOrPromo);
export const PUT = withApiHandler(reorderHeroOrPromos);
export const DELETE = withApiHandler(deleteHeroOrPromo);
