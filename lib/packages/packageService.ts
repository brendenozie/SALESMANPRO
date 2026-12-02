import prisma from "@/server/db/prismadb";
import crypto from "crypto";
import {
  PackageComponentType,
  PackageInventoryMode,
  PackageStatus,
  StorePackageType,
} from "@prisma/client";

export interface PackageComponentInput {
  id?: string;
  tierId?: string | null;
  componentType: PackageComponentType;
  productId?: string | null;
  marketplaceListingId?: string | null;
  serviceId?: string | null;
  digitalAssetId?: string | null;
  courseId?: string | null;
  tourPackageId?: string | null;
  membershipPlanId?: string | null;
  title: string;
  description?: string | null;
  quantity: number;
  isOptional?: boolean;
  allowVariantSelection?: boolean;
  unitValue?: number;
  sortOrder?: number;
  metadata?: any;
}

export interface PackageTierInput {
  id?: string;
  name: string;
  badge?: string | null;
  description?: string | null;
  price: number;
  compareAtPrice?: number | null;
  isPopular?: boolean;
  sortOrder?: number;
  features?: string[];
  validityDays?: number | null;
  componentOverrides?: any;
}

export interface PackageAddonInput {
  id?: string;
  title: string;
  description?: string | null;
  price: number;
  componentType?: PackageComponentType;
  productId?: string | null;
  marketplaceListingId?: string | null;
  maxQuantity?: number;
  isActive?: boolean;
  sortOrder?: number;
}

export interface StorePackagePayload {
  name: string;
  slug?: string;
  shortDescription?: string | null;
  description?: string | null;
  images?: string[];
  category?: string | null;
  vertical?: string | null;
  packageType: StorePackageType;
  basePrice: number;
  compareAtPrice?: number | null;
  currency?: string;
  discountType?: string | null;
  discountValue?: number | null;
  taxRate?: number | null;
  inclusions?: string[];
  exclusions?: string[];
  highlights?: string[];
  terms?: string | null;
  cancellationPolicy?: string | null;
  durationLabel?: string | null;
  durationDays?: number | null;
  validityDays?: number | null;
  validFrom?: string | Date | null;
  validUntil?: string | Date | null;
  maxPurchasesPerCustomer?: number | null;
  maxQuantityPerOrder?: number | null;
  inventoryMode?: PackageInventoryMode;
  packageStock?: number | null;
  fulfillmentType?: string;
  bookingRequired?: boolean;
  subscriptionInterval?: string | null;
  allowPartialFulfilment?: boolean;
  status?: PackageStatus;
  isPublished?: boolean;
  isFeatured?: boolean;
  showOnGhuba?: boolean;
  sortOrder?: number;
  metadata?: any;
  tiers?: PackageTierInput[];
  components?: PackageComponentInput[];
  addons?: PackageAddonInput[];
}

function slugifyPackageName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = crypto.randomBytes(2).toString("hex");
  return `${base || "package"}-${suffix}`;
}

function normalizeObjectId(id?: string | null): string | null {
  if (!id || typeof id !== "string") return null;
  return /^[0-9a-fA-F]{24}$/.test(id) ? id : null;
}

export async function syncPackageToMarketplaceListing(
  storePackageId: string,
  companyId: string,
) {
  const pkg = await prisma.storePackage.findFirst({
    where: { id: storePackageId, companyId },
    include: {
      tiers: { orderBy: { sortOrder: "asc" } },
      components: { orderBy: { sortOrder: "asc" } },
      addons: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
    },
  });

  if (!pkg) return null;

  const effectivePrice =
    pkg.packageType === "TIERED_PACKAGE" && pkg.tiers.length > 0
      ? Math.min(...pkg.tiers.map((t) => t.price))
      : pkg.basePrice;

  const effectiveCompareAt =
    pkg.compareAtPrice && pkg.compareAtPrice > effectivePrice
      ? pkg.compareAtPrice
      : effectivePrice;

  const discountPct =
    effectiveCompareAt > effectivePrice && effectiveCompareAt > 0
      ? Math.round(((effectiveCompareAt - effectivePrice) / effectiveCompareAt) * 100)
      : 0;

  const listingStatus = pkg.isPublished && pkg.status !== "ARCHIVED" && pkg.status !== "INACTIVE"
    ? "ACTIVE"
    : "INACTIVE";

  const isAvailable =
    listingStatus === "ACTIVE" &&
    (pkg.inventoryMode !== "DEDUCT_PACKAGE_STOCK" || (pkg.packageStock ?? 0) > 0);

  const pricingTiersJson = pkg.tiers.map((t) => ({
    id: t.id,
    name: t.name,
    badge: t.badge,
    description: t.description,
    price: t.price,
    compareAtPrice: t.compareAtPrice,
    isFeatured: t.isPopular,
    features: t.features,
    validityDays: t.validityDays,
  }));

  const listingPayload: any = {
    name: pkg.name,
    description: pkg.shortDescription || pkg.description || `${pkg.name} package`,
    longDescription: pkg.description || pkg.shortDescription || null,
    itemType: "PACKAGE",
    storePackageId: pkg.id,
    category: pkg.category || pkg.vertical || "Packages",
    subCategory: { packageType: pkg.packageType, vertical: pkg.vertical || "GENERAL" },
    subCategoryName: pkg.packageType,
    images: pkg.images || [],
    sellingPrice: effectiveCompareAt,
    finalPrice: effectivePrice,
    discount: discountPct,
    isDiscounted: discountPct > 0,
    isFeatured: pkg.isFeatured,
    isAvailable,
    quantity: pkg.packageStock ?? 999,
    duration: pkg.durationLabel || null,
    pricingTiers: pricingTiersJson,
    status: listingStatus,
    listingSystemStatus: listingStatus === "ACTIVE" ? "ACTIVE" : "INACTIVE",
    listingMarketStatus: isAvailable ? "AVAILABLE" : "SOLD",
    showOnGhuba: Boolean(pkg.showOnGhuba && pkg.isPublished),
    ghubaStatus: pkg.showOnGhuba && pkg.isPublished ? "APPROVED" : "PENDING",
    updatedAt: new Date(),
  };

  if (pkg.marketplaceListingId) {
    const existing = await prisma.marketplaceListings.findFirst({
      where: { id: pkg.marketplaceListingId, companyId },
      select: { id: true },
    });
    if (existing) {
      const updated = await prisma.marketplaceListings.update({
        where: { id: existing.id },
        data: listingPayload,
      });
      return updated;
    }
  }

  const created = await prisma.marketplaceListings.create({
    data: {
      ...listingPayload,
      company: { connect: { id: companyId } },
      tags: ["package", pkg.packageType.toLowerCase()],
      option: [],
      color: [],
      size: [],
      weight: [],
      material: [],
      videos: [],
      ebooks: [],
      bookingSlots: [],
      createdAt: new Date(),
    },
  });

  await prisma.storePackage.update({
    where: { id: pkg.id },
    data: { marketplaceListingId: created.id },
  });

  return created;
}

export async function createStorePackage(
  companyId: string,
  payload: StorePackagePayload,
  actorUserId?: string,
) {
  const slug = payload.slug?.trim() || slugifyPackageName(payload.name);
  const isPublished = Boolean(payload.isPublished);
  const status: PackageStatus = payload.status || (isPublished ? "ACTIVE" : "DRAFT");

  const created = await prisma.$transaction(async (tx) => {
    const pkg = await tx.storePackage.create({
      data: {
        companyId,
        name: payload.name.trim(),
        slug,
        shortDescription: payload.shortDescription ?? null,
        description: payload.description ?? null,
        images: Array.isArray(payload.images) ? payload.images : [],
        category: payload.category ?? null,
        vertical: payload.vertical ?? null,
        packageType: payload.packageType,
        basePrice: Math.max(0, Number(payload.basePrice) || 0),
        compareAtPrice: payload.compareAtPrice != null ? Math.max(0, Number(payload.compareAtPrice)) : null,
        currency: payload.currency || "KES",
        discountType: payload.discountType ?? "NONE",
        discountValue: Number(payload.discountValue) || 0,
        taxRate: Number(payload.taxRate) || 0,
        inclusions: Array.isArray(payload.inclusions) ? payload.inclusions : [],
        exclusions: Array.isArray(payload.exclusions) ? payload.exclusions : [],
        highlights: Array.isArray(payload.highlights) ? payload.highlights : [],
        terms: payload.terms ?? null,
        cancellationPolicy: payload.cancellationPolicy ?? null,
        durationLabel: payload.durationLabel ?? null,
        durationDays: payload.durationDays != null ? Number(payload.durationDays) : null,
        validityDays: payload.validityDays != null ? Number(payload.validityDays) : null,
        validFrom: payload.validFrom ? new Date(payload.validFrom) : null,
        validUntil: payload.validUntil ? new Date(payload.validUntil) : null,
        maxPurchasesPerCustomer:
          payload.maxPurchasesPerCustomer != null ? Number(payload.maxPurchasesPerCustomer) : null,
        maxQuantityPerOrder:
          payload.maxQuantityPerOrder != null ? Math.max(1, Number(payload.maxQuantityPerOrder)) : 10,
        inventoryMode: payload.inventoryMode || "DEDUCT_COMPONENTS",
        packageStock: payload.packageStock != null ? Math.max(0, Number(payload.packageStock)) : null,
        fulfillmentType: payload.fulfillmentType || "DELIVERY",
        bookingRequired: Boolean(payload.bookingRequired),
        subscriptionInterval: payload.subscriptionInterval ?? null,
        allowPartialFulfilment: payload.allowPartialFulfilment ?? true,
        status,
        isPublished,
        isFeatured: Boolean(payload.isFeatured),
        showOnGhuba: Boolean(payload.showOnGhuba),
        sortOrder: Number(payload.sortOrder) || 0,
        metadata: payload.metadata ?? undefined,
      },
    });

    if (Array.isArray(payload.tiers) && payload.tiers.length > 0) {
      for (let i = 0; i < payload.tiers.length; i++) {
        const t = payload.tiers[i];
        await tx.packageTier.create({
          data: {
            storePackageId: pkg.id,
            name: t.name.trim(),
            badge: t.badge ?? null,
            description: t.description ?? null,
            price: Math.max(0, Number(t.price) || 0),
            compareAtPrice: t.compareAtPrice != null ? Math.max(0, Number(t.compareAtPrice)) : null,
            isPopular: Boolean(t.isPopular),
            sortOrder: t.sortOrder ?? i,
            features: Array.isArray(t.features) ? t.features : [],
            validityDays: t.validityDays != null ? Number(t.validityDays) : null,
            componentOverrides: t.componentOverrides ?? undefined,
          },
        });
      }
    }

    if (Array.isArray(payload.components) && payload.components.length > 0) {
      for (let i = 0; i < payload.components.length; i++) {
        const c = payload.components[i];
        await tx.packageComponent.create({
          data: {
            storePackageId: pkg.id,
            tierId: normalizeObjectId(c.tierId),
            componentType: c.componentType || "PRODUCT",
            productId: normalizeObjectId(c.productId),
            marketplaceListingId: normalizeObjectId(c.marketplaceListingId),
            serviceId: normalizeObjectId(c.serviceId),
            digitalAssetId: normalizeObjectId(c.digitalAssetId),
            courseId: normalizeObjectId(c.courseId),
            tourPackageId: normalizeObjectId(c.tourPackageId),
            membershipPlanId: normalizeObjectId(c.membershipPlanId),
            title: c.title.trim(),
            description: c.description ?? null,
            quantity: Math.max(1, Number(c.quantity) || 1),
            isOptional: Boolean(c.isOptional),
            allowVariantSelection: Boolean(c.allowVariantSelection),
            unitValue: Math.max(0, Number(c.unitValue) || 0),
            sortOrder: c.sortOrder ?? i,
            metadata: c.metadata ?? undefined,
          },
        });
      }
    }

    if (Array.isArray(payload.addons) && payload.addons.length > 0) {
      for (let i = 0; i < payload.addons.length; i++) {
        const a = payload.addons[i];
        await tx.packageAddon.create({
          data: {
            storePackageId: pkg.id,
            title: a.title.trim(),
            description: a.description ?? null,
            price: Math.max(0, Number(a.price) || 0),
            componentType: a.componentType || "SERVICE",
            productId: normalizeObjectId(a.productId),
            marketplaceListingId: normalizeObjectId(a.marketplaceListingId),
            maxQuantity: Math.max(1, Number(a.maxQuantity) || 5),
            isActive: a.isActive ?? true,
            sortOrder: a.sortOrder ?? i,
          },
        });
      }
    }

    await tx.packageAuditLog.create({
      data: {
        companyId,
        storePackageId: pkg.id,
        actorUserId: normalizeObjectId(actorUserId),
        action: "CREATED",
        afterState: { name: pkg.name, packageType: pkg.packageType, basePrice: pkg.basePrice, isPublished },
      },
    });

    return pkg;
  });

  if (isPublished) {
    await syncPackageToMarketplaceListing(created.id, companyId);
  }

  return getStorePackageById(created.id, companyId);
}

export async function updateStorePackage(
  id: string,
  companyId: string,
  payload: Partial<StorePackagePayload>,
  actorUserId?: string,
) {
  const existing = await prisma.storePackage.findFirst({
    where: { id, companyId },
    include: { tiers: true, components: true, addons: true },
  });
  if (!existing) return null;

  await prisma.$transaction(async (tx) => {
    await tx.storePackage.update({
      where: { id: existing.id },
      data: {
        ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
        ...(payload.slug !== undefined ? { slug: payload.slug.trim() } : {}),
        ...(payload.shortDescription !== undefined ? { shortDescription: payload.shortDescription } : {}),
        ...(payload.description !== undefined ? { description: payload.description } : {}),
        ...(payload.images !== undefined ? { images: payload.images } : {}),
        ...(payload.category !== undefined ? { category: payload.category } : {}),
        ...(payload.vertical !== undefined ? { vertical: payload.vertical } : {}),
        ...(payload.packageType !== undefined ? { packageType: payload.packageType } : {}),
        ...(payload.basePrice !== undefined ? { basePrice: Math.max(0, Number(payload.basePrice) || 0) } : {}),
        ...(payload.compareAtPrice !== undefined
          ? { compareAtPrice: payload.compareAtPrice != null ? Math.max(0, Number(payload.compareAtPrice)) : null }
          : {}),
        ...(payload.currency !== undefined ? { currency: payload.currency } : {}),
        ...(payload.discountType !== undefined ? { discountType: payload.discountType } : {}),
        ...(payload.discountValue !== undefined ? { discountValue: Number(payload.discountValue) || 0 } : {}),
        ...(payload.taxRate !== undefined ? { taxRate: Number(payload.taxRate) || 0 } : {}),
        ...(payload.inclusions !== undefined ? { inclusions: payload.inclusions } : {}),
        ...(payload.exclusions !== undefined ? { exclusions: payload.exclusions } : {}),
        ...(payload.highlights !== undefined ? { highlights: payload.highlights } : {}),
        ...(payload.terms !== undefined ? { terms: payload.terms } : {}),
        ...(payload.cancellationPolicy !== undefined ? { cancellationPolicy: payload.cancellationPolicy } : {}),
        ...(payload.durationLabel !== undefined ? { durationLabel: payload.durationLabel } : {}),
        ...(payload.durationDays !== undefined
          ? { durationDays: payload.durationDays != null ? Number(payload.durationDays) : null }
          : {}),
        ...(payload.validityDays !== undefined
          ? { validityDays: payload.validityDays != null ? Number(payload.validityDays) : null }
          : {}),
        ...(payload.validFrom !== undefined
          ? { validFrom: payload.validFrom ? new Date(payload.validFrom) : null }
          : {}),
        ...(payload.validUntil !== undefined
          ? { validUntil: payload.validUntil ? new Date(payload.validUntil) : null }
          : {}),
        ...(payload.maxPurchasesPerCustomer !== undefined
          ? { maxPurchasesPerCustomer: payload.maxPurchasesPerCustomer != null ? Number(payload.maxPurchasesPerCustomer) : null }
          : {}),
        ...(payload.maxQuantityPerOrder !== undefined
          ? { maxQuantityPerOrder: payload.maxQuantityPerOrder != null ? Math.max(1, Number(payload.maxQuantityPerOrder)) : 10 }
          : {}),
        ...(payload.inventoryMode !== undefined ? { inventoryMode: payload.inventoryMode } : {}),
        ...(payload.packageStock !== undefined
          ? { packageStock: payload.packageStock != null ? Math.max(0, Number(payload.packageStock)) : null }
          : {}),
        ...(payload.fulfillmentType !== undefined ? { fulfillmentType: payload.fulfillmentType } : {}),
        ...(payload.bookingRequired !== undefined ? { bookingRequired: Boolean(payload.bookingRequired) } : {}),
        ...(payload.subscriptionInterval !== undefined ? { subscriptionInterval: payload.subscriptionInterval } : {}),
        ...(payload.allowPartialFulfilment !== undefined
          ? { allowPartialFulfilment: Boolean(payload.allowPartialFulfilment) }
          : {}),
        ...(payload.status !== undefined ? { status: payload.status } : {}),
        ...(payload.isPublished !== undefined ? { isPublished: Boolean(payload.isPublished) } : {}),
        ...(payload.isFeatured !== undefined ? { isFeatured: Boolean(payload.isFeatured) } : {}),
        ...(payload.showOnGhuba !== undefined ? { showOnGhuba: Boolean(payload.showOnGhuba) } : {}),
        ...(payload.sortOrder !== undefined ? { sortOrder: Number(payload.sortOrder) || 0 } : {}),
        ...(payload.metadata !== undefined ? { metadata: payload.metadata } : {}),
      },
    });

    if (Array.isArray(payload.tiers)) {
      await tx.packageTier.deleteMany({ where: { storePackageId: existing.id } });
      for (let i = 0; i < payload.tiers.length; i++) {
        const t = payload.tiers[i];
        await tx.packageTier.create({
          data: {
            storePackageId: existing.id,
            name: t.name.trim(),
            badge: t.badge ?? null,
            description: t.description ?? null,
            price: Math.max(0, Number(t.price) || 0),
            compareAtPrice: t.compareAtPrice != null ? Math.max(0, Number(t.compareAtPrice)) : null,
            isPopular: Boolean(t.isPopular),
            sortOrder: t.sortOrder ?? i,
            features: Array.isArray(t.features) ? t.features : [],
            validityDays: t.validityDays != null ? Number(t.validityDays) : null,
            componentOverrides: t.componentOverrides ?? undefined,
          },
        });
      }
    }

    if (Array.isArray(payload.components)) {
      await tx.packageComponent.deleteMany({ where: { storePackageId: existing.id } });
      for (let i = 0; i < payload.components.length; i++) {
        const c = payload.components[i];
        await tx.packageComponent.create({
          data: {
            storePackageId: existing.id,
            tierId: normalizeObjectId(c.tierId),
            componentType: c.componentType || "PRODUCT",
            productId: normalizeObjectId(c.productId),
            marketplaceListingId: normalizeObjectId(c.marketplaceListingId),
            serviceId: normalizeObjectId(c.serviceId),
            digitalAssetId: normalizeObjectId(c.digitalAssetId),
            courseId: normalizeObjectId(c.courseId),
            tourPackageId: normalizeObjectId(c.tourPackageId),
            membershipPlanId: normalizeObjectId(c.membershipPlanId),
            title: c.title.trim(),
            description: c.description ?? null,
            quantity: Math.max(1, Number(c.quantity) || 1),
            isOptional: Boolean(c.isOptional),
            allowVariantSelection: Boolean(c.allowVariantSelection),
            unitValue: Math.max(0, Number(c.unitValue) || 0),
            sortOrder: c.sortOrder ?? i,
            metadata: c.metadata ?? undefined,
          },
        });
      }
    }

    if (Array.isArray(payload.addons)) {
      await tx.packageAddon.deleteMany({ where: { storePackageId: existing.id } });
      for (let i = 0; i < payload.addons.length; i++) {
        const a = payload.addons[i];
        await tx.packageAddon.create({
          data: {
            storePackageId: existing.id,
            title: a.title.trim(),
            description: a.description ?? null,
            price: Math.max(0, Number(a.price) || 0),
            componentType: a.componentType || "SERVICE",
            productId: normalizeObjectId(a.productId),
            marketplaceListingId: normalizeObjectId(a.marketplaceListingId),
            maxQuantity: Math.max(1, Number(a.maxQuantity) || 5),
            isActive: a.isActive ?? true,
            sortOrder: a.sortOrder ?? i,
          },
        });
      }
    }

    await tx.packageAuditLog.create({
      data: {
        companyId,
        storePackageId: existing.id,
        actorUserId: normalizeObjectId(actorUserId),
        action: "UPDATED",
        beforeState: { name: existing.name, basePrice: existing.basePrice, isPublished: existing.isPublished },
        afterState: {
          name: payload.name ?? existing.name,
          basePrice: payload.basePrice ?? existing.basePrice,
          isPublished: payload.isPublished ?? existing.isPublished,
        },
      },
    });
  });

  if (payload.isPublished || existing.marketplaceListingId) {
    await syncPackageToMarketplaceListing(existing.id, companyId);
  }

  return getStorePackageById(existing.id, companyId);
}

export async function deleteStorePackage(id: string, companyId: string, actorUserId?: string) {
  const existing = await prisma.storePackage.findFirst({
    where: { id, companyId },
    select: { id: true, name: true, marketplaceListingId: true },
  });
  if (!existing) return false;

  const activePurchases = await prisma.customerPackage.count({
    where: {
      storePackageId: existing.id,
      status: { in: ["ACTIVE", "PARTIALLY_REDEEMED", "PENDING_PAYMENT"] },
    },
  });

  if (activePurchases > 0) {
    // Archive instead of hard deleting to preserve customer entitlement integrity
    await prisma.storePackage.update({
      where: { id: existing.id },
      data: { status: "ARCHIVED", isPublished: false, showOnGhuba: false },
    });
    if (existing.marketplaceListingId) {
      await prisma.marketplaceListings.updateMany({
        where: { id: existing.marketplaceListingId, companyId },
        data: { status: "INACTIVE", isAvailable: false, showOnGhuba: false },
      });
    }
    await prisma.packageAuditLog.create({
      data: {
        companyId,
        storePackageId: existing.id,
        actorUserId: normalizeObjectId(actorUserId),
        action: "ARCHIVED",
        metadata: { reason: "Active customer purchases exist", activePurchases },
      },
    });
    return { archived: true };
  }

  if (existing.marketplaceListingId) {
    await prisma.marketplaceListings.updateMany({
      where: { id: existing.marketplaceListingId, companyId },
      data: { status: "INACTIVE", isAvailable: false, showOnGhuba: false },
    });
  }

  await prisma.storePackage.delete({ where: { id: existing.id } });
  return { deleted: true };
}

export async function getStorePackageById(id: string, companyId?: string) {
  const where: any = { id };
  if (companyId) where.companyId = companyId;

  return prisma.storePackage.findFirst({
    where,
    include: {
      tiers: { orderBy: { sortOrder: "asc" } },
      components: { orderBy: { sortOrder: "asc" } },
      addons: { orderBy: { sortOrder: "asc" } },
    },
  });
}

export async function listStorePackages(
  companyId: string,
  filters: {
    packageType?: StorePackageType;
    publishedOnly?: boolean;
    vertical?: string;
    search?: string;
  } = {},
) {
  const where: any = { companyId };
  if (filters.packageType) where.packageType = filters.packageType;
  if (filters.publishedOnly) {
    where.isPublished = true;
    where.status = { in: ["ACTIVE", "FEATURED"] };
  }
  if (filters.vertical) where.vertical = filters.vertical;
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  return prisma.storePackage.findMany({
    where,
    include: {
      tiers: { orderBy: { sortOrder: "asc" } },
      components: { orderBy: { sortOrder: "asc" } },
      addons: { where: filters.publishedOnly ? { isActive: true } : undefined, orderBy: { sortOrder: "asc" } },
      _count: { select: { customerPackages: true } },
    },
    orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    take: 200,
  });
}

export async function getPackageAnalytics(companyId: string) {
  const [totalPackages, publishedPackages, customerPackages, redemptions] = await Promise.all([
    prisma.storePackage.count({ where: { companyId } }),
    prisma.storePackage.count({ where: { companyId, isPublished: true, status: { in: ["ACTIVE", "FEATURED"] } } }),
    prisma.customerPackage.findMany({
      where: { companyId },
      select: {
        id: true,
        storePackageId: true,
        packageName: true,
        packageType: true,
        status: true,
        totalPaid: true,
        refundedAmount: true,
        entitlements: {
          select: { totalUnits: true, usedUnits: true, remainingUnits: true },
        },
      },
    }),
    prisma.packageRedemption.count({ where: { companyId, status: "COMPLETED" } }),
  ]);

  let grossRevenue = 0;
  let totalRefunded = 0;
  let activeCount = 0;
  let completedCount = 0;
  let totalUnitsIssued = 0;
  let totalUnitsRedeemed = 0;
  const byType: Record<string, { count: number; revenue: number }> = {};

  for (const cp of customerPackages) {
    if (cp.status !== "PENDING_PAYMENT") {
      grossRevenue += cp.totalPaid || 0;
      totalRefunded += cp.refundedAmount || 0;
    }
    if (cp.status === "ACTIVE" || cp.status === "PARTIALLY_REDEEMED") activeCount++;
    if (cp.status === "COMPLETED") completedCount++;

    for (const ent of cp.entitlements) {
      totalUnitsIssued += ent.totalUnits;
      totalUnitsRedeemed += ent.usedUnits;
    }

    if (!byType[cp.packageType]) byType[cp.packageType] = { count: 0, revenue: 0 };
    byType[cp.packageType].count += 1;
    if (cp.status !== "PENDING_PAYMENT") {
      byType[cp.packageType].revenue += (cp.totalPaid || 0) - (cp.refundedAmount || 0);
    }
  }

  return {
    totalPackages,
    publishedPackages,
    totalSold: customerPackages.filter((c) => c.status !== "PENDING_PAYMENT").length,
    activeEntitlements: activeCount,
    completedPackages: completedCount,
    grossRevenue: Number(grossRevenue.toFixed(2)),
    totalRefunded: Number(totalRefunded.toFixed(2)),
    netRevenue: Number((grossRevenue - totalRefunded).toFixed(2)),
    totalRedemptions: redemptions,
    utilizationRate:
      totalUnitsIssued > 0 ? Number(((totalUnitsRedeemed / totalUnitsIssued) * 100).toFixed(1)) : 0,
    byType,
  };
}

/**
 * Syncs legacy/onboarding Company.pricingTiers into first-class StorePackage + PackageComponent records.
 * - Automatically matches feature/item titles against existing store marketplaceListings (services/products)
 *   when available.
 * - If no listings exist yet (e.g. during initial store creation), stores sample component items with
 *   marketplaceListingId: null so packages work immediately and can be matched to catalog items later.
 * - Idempotent: updates/re-matches existing packages with the same name instead of duplicating.
 */
export async function syncCompanyPricingTiersToStorePackages(
  companyId: string,
  pricingTiers?: any[],
  options: { currency?: string; vertical?: string; actorUserId?: string } = {},
) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, currency: true, category: true, pricingTiers: true },
  });
  if (!company) return { created: 0, updated: 0, matchedComponents: 0 };

  const rawTiers =
    Array.isArray(pricingTiers) && pricingTiers.length > 0
      ? pricingTiers
      : Array.isArray(company.pricingTiers)
        ? (company.pricingTiers as any[])
        : [];

  if (rawTiers.length === 0) {
    return { created: 0, updated: 0, matchedComponents: 0 };
  }

  // Fetch store's existing services/products to auto-match component names
  const catalogListings = await prisma.marketplaceListings.findMany({
    where: { companyId, itemType: { not: "PACKAGE" } },
    select: { id: true, name: true, itemType: true, productId: true, finalPrice: true, sellingPrice: true },
    take: 500,
  });

  const catalogByName = new Map<string, (typeof catalogListings)[number]>();
  for (const item of catalogListings) {
    if (item.name) catalogByName.set(item.name.trim().toLowerCase(), item);
  }

  const currency = options.currency || company.currency || "KES";
  const vertical = options.vertical || company.category || "GENERAL";

  let created = 0;
  let updated = 0;
  let matchedComponents = 0;

  for (let i = 0; i < rawTiers.length; i++) {
    const tier = rawTiers[i];
    const name = String(tier?.name || "").trim();
    if (!name) continue;

    const price = Math.max(0, Number(tier?.price ?? tier?.monthlyPrice ?? 0) || 0);
    const packageType: StorePackageType =
      tier?.packageType && Object.values(StorePackageType).includes(tier.packageType)
        ? tier.packageType
        : vertical.toLowerCase().includes("ecommerce") || vertical.toLowerCase().includes("shop")
          ? "PRODUCT_BUNDLE"
          : "SERVICE_PACKAGE";

    const defaultCompType: PackageComponentType =
      packageType === "PRODUCT_BUNDLE" ? "PRODUCT" : "SERVICE";

    const rawFeatures: any[] = Array.isArray(tier?.components) && tier.components.length > 0
      ? tier.components
      : Array.isArray(tier?.features)
        ? tier.features
        : [];

    const components: PackageComponentInput[] = rawFeatures
      .map((f, idx) => {
        const title = typeof f === "string" ? f.trim() : String(f?.title || f?.name || "").trim();
        if (!title) return null;

        const explicitListingId = typeof f === "object" ? f?.marketplaceListingId || null : null;
        const matched = explicitListingId
          ? catalogListings.find((c) => c.id === explicitListingId)
          : catalogByName.get(title.toLowerCase());

        if (matched) matchedComponents++;

        return {
          title,
          componentType: matched
            ? matched.itemType === "SERVICE"
              ? "SERVICE"
              : "PRODUCT"
            : (typeof f === "object" && f?.componentType ? f.componentType : defaultCompType),
          marketplaceListingId: matched?.id ?? explicitListingId ?? null,
          productId: matched?.productId ?? (typeof f === "object" ? f?.productId ?? null : null),
          quantity: typeof f === "object" && f?.quantity ? Math.max(1, Number(f.quantity)) : 1,
          unitValue: matched
            ? Number(matched.finalPrice ?? matched.sellingPrice ?? 0)
            : typeof f === "object" && f?.unitValue
              ? Number(f.unitValue)
              : 0,
          sortOrder: idx,
        } as PackageComponentInput;
      })
      .filter(Boolean) as PackageComponentInput[];

    const existing = await prisma.storePackage.findFirst({
      where: {
        companyId,
        name: { equals: name, mode: "insensitive" },
      },
      select: { id: true },
    });

    const payload: StorePackagePayload = {
      name,
      shortDescription: tier?.description || null,
      description: tier?.description || null,
      packageType,
      basePrice: price,
      currency,
      vertical,
      durationLabel: tier?.duration || null,
      validityDays: tier?.validityDays ? Number(tier.validityDays) : 90,
      inventoryMode: packageType === "PRODUCT_BUNDLE" ? "DEDUCT_COMPONENTS" : "NONE",
      fulfillmentType: packageType === "PRODUCT_BUNDLE" ? "DELIVERY" : "ON_SITE",
      bookingRequired: Boolean(tier?.bookingRequired ?? packageType !== "PRODUCT_BUNDLE"),
      subscriptionInterval:
        tier?.frequency === "Monthly"
          ? "MONTHLY"
          : tier?.frequency === "Yearly"
            ? "YEARLY"
            : null,
      inclusions: components.map((c) => c.title),
      isFeatured: Boolean(tier?.isFeatured),
      isPublished: true,
      status: tier?.isFeatured ? "FEATURED" : "ACTIVE",
      sortOrder: i,
      components,
    };

    if (existing) {
      await updateStorePackage(existing.id, companyId, payload, options.actorUserId);
      updated++;
    } else {
      await createStorePackage(companyId, payload, options.actorUserId);
      created++;
    }
  }

  return { created, updated, matchedComponents };
}
