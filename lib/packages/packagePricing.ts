import prisma from "@/server/db/prismadb";

export interface PackagePricingRequest {
  storePackageId: string;
  companyId?: string;
  quantity: number;
  tierId?: string | null;
  selectedAddons?: Array<{ addonId: string; quantity?: number }>;
  selectedOptions?: Record<string, any> | null;
  bookingDate?: string | null;
  timeSlot?: string | null;
  participants?: number | null;
}

export interface PackageSnapshotComponent {
  componentId: string;
  componentType: string;
  productId?: string | null;
  marketplaceListingId?: string | null;
  serviceId?: string | null;
  digitalAssetId?: string | null;
  courseId?: string | null;
  tourPackageId?: string | null;
  membershipPlanId?: string | null;
  title: string;
  quantity: number;
  unitValue: number;
}

export interface PackageSnapshotAddon {
  addonId: string;
  title: string;
  componentType: string;
  productId?: string | null;
  marketplaceListingId?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface PackagePurchaseSnapshot {
  storePackageId: string;
  marketplaceListingId?: string | null;
  packageName: string;
  packageType: string;
  fulfillmentType: string;
  inventoryMode: string;
  tierId?: string | null;
  tierName?: string | null;
  unitPrice: number;
  compareAtPrice: number;
  savingsPerUnit: number;
  addonsTotalPerUnit: number;
  taxRate: number;
  currency: string;
  validityDays?: number | null;
  subscriptionInterval?: string | null;
  bookingRequired: boolean;
  bookingDate?: string | null;
  timeSlot?: string | null;
  participants?: number | null;
  selectedOptions?: Record<string, any> | null;
  inclusions: string[];
  exclusions: string[];
  terms?: string | null;
  cancellationPolicy?: string | null;
  components: PackageSnapshotComponent[];
  addons: PackageSnapshotAddon[];
  capturedAt: string;
}

export interface AuthoritativePackagePriceResult {
  valid: boolean;
  error?: string;
  storePackageId: string;
  marketplaceListingId?: string | null;
  companyId: string;
  quantity: number;
  unitPrice: number;
  addonsTotal: number;
  taxAmount: number;
  lineTotal: number;
  compareAtTotal: number;
  savingsTotal: number;
  currency: string;
  snapshot: PackagePurchaseSnapshot;
}

/**
 * Authoritative server-side pricing, eligibility, and stock/capacity validation for packages.
 * NEVER trusts client-submitted prices, discounts, or component lists.
 */
export async function resolvePackagePricingAndAvailability(
  req: PackagePricingRequest,
): Promise<AuthoritativePackagePriceResult> {
  const quantity = Math.floor(Number(req.quantity) || 0);
  if (quantity <= 0) {
    throw new Error("Package quantity must be a positive integer.");
  }

  const pkg = await prisma.storePackage.findFirst({
    where: {
      id: req.storePackageId,
      ...(req.companyId ? { companyId: req.companyId } : {}),
    },
    include: {
      tiers: { orderBy: { sortOrder: "asc" } },
      components: { orderBy: { sortOrder: "asc" } },
      addons: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
    },
  });

  if (!pkg) {
    throw new Error("Package not found.");
  }

  if (!pkg.isPublished || !["ACTIVE", "FEATURED"].includes(pkg.status)) {
    throw new Error(`Package "${pkg.name}" is not currently available for purchase.`);
  }

  const now = new Date();
  if (pkg.validFrom && now < new Date(pkg.validFrom)) {
    throw new Error(`Package "${pkg.name}" is not yet active.`);
  }
  if (pkg.validUntil && now > new Date(pkg.validUntil)) {
    throw new Error(`Package "${pkg.name}" has expired.`);
  }

  if (pkg.maxQuantityPerOrder && quantity > pkg.maxQuantityPerOrder) {
    throw new Error(`Maximum ${pkg.maxQuantityPerOrder} units of "${pkg.name}" allowed per order.`);
  }

  // 1. Resolve Tier (mandatory for TIERED_PACKAGE if tiers exist, optional otherwise)
  let selectedTier = null as (typeof pkg.tiers)[number] | null;
  if (req.tierId) {
    selectedTier = pkg.tiers.find((t) => t.id === req.tierId) || null;
    if (!selectedTier) {
      throw new Error("Selected package tier is invalid or no longer available.");
    }
  } else if (pkg.packageType === "TIERED_PACKAGE" && pkg.tiers.length > 0) {
    selectedTier = pkg.tiers.find((t) => t.isPopular) || pkg.tiers[0];
  }

  // 2. Authoritative Base Price & Savings
  let baseUnitPrice = selectedTier ? selectedTier.price : pkg.basePrice;
  const compareAtPrice = selectedTier?.compareAtPrice ?? pkg.compareAtPrice ?? baseUnitPrice;

  if (!selectedTier && pkg.discountType === "PERCENTAGE" && (pkg.discountValue ?? 0) > 0) {
    baseUnitPrice = Math.max(0, baseUnitPrice * (1 - (pkg.discountValue ?? 0) / 100));
  } else if (!selectedTier && pkg.discountType === "FIXED" && (pkg.discountValue ?? 0) > 0) {
    baseUnitPrice = Math.max(0, baseUnitPrice - (pkg.discountValue ?? 0));
  }

  // 3. Resolve Authoritative Add-ons
  const resolvedAddons: PackageSnapshotAddon[] = [];
  let addonsPerUnit = 0;
  if (Array.isArray(req.selectedAddons)) {
    for (const sel of req.selectedAddons) {
      const addon = pkg.addons.find((a) => a.id === sel.addonId && a.isActive);
      if (!addon) continue;
      const addonQty = Math.min(addon.maxQuantity, Math.max(1, Math.floor(Number(sel.quantity) || 1)));
      const total = Number((addon.price * addonQty).toFixed(2));
      addonsPerUnit += total;
      resolvedAddons.push({
        addonId: addon.id,
        title: addon.title,
        componentType: addon.componentType,
        productId: addon.productId,
        marketplaceListingId: addon.marketplaceListingId,
        quantity: addonQty,
        unitPrice: addon.price,
        totalPrice: total,
      });
    }
  }

  // 4. Resolve Applicable Components (global components + tier-specific components)
  const activeComponents = pkg.components.filter(
    (c) => !c.tierId || (selectedTier && c.tierId === selectedTier.id),
  );

  // 5. Validate Stock / Capacity Before Checkout
  if (pkg.inventoryMode === "DEDUCT_PACKAGE_STOCK" || pkg.inventoryMode === "HYBRID") {
    if (pkg.packageStock != null && pkg.packageStock < quantity) {
      throw new Error(
        `Insufficient package stock for "${pkg.name}" (Available: ${pkg.packageStock}, Requested: ${quantity}).`,
      );
    }
  }

  if (pkg.inventoryMode === "DEDUCT_COMPONENTS" || pkg.inventoryMode === "HYBRID") {
    for (const comp of activeComponents) {
      if (comp.componentType !== "PRODUCT") continue;
      const neededQty = comp.quantity * quantity;
      if (comp.productId) {
        const prod = await prisma.product.findFirst({
          where: { id: comp.productId, companyId: pkg.companyId },
          select: { id: true, name: true, quantity: true, isAvailable: true },
        });
        if (!prod || (prod.quantity ?? 0) < neededQty) {
          throw new Error(
            `Component "${comp.title}" is out of stock (Available: ${prod?.quantity ?? 0}, Required: ${neededQty}).`,
          );
        }
      } else if (comp.marketplaceListingId) {
        const listing = await prisma.marketplaceListings.findFirst({
          where: { id: comp.marketplaceListingId, companyId: pkg.companyId },
          select: { id: true, name: true, quantity: true },
        });
        if (!listing || (listing.quantity ?? 0) < neededQty) {
          throw new Error(
            `Component "${comp.title}" is out of stock (Available: ${listing?.quantity ?? 0}, Required: ${neededQty}).`,
          );
        }
      }
    }
  }

  // Allocate proportional unitValue across components if not explicitly set
  const totalCompUnits = activeComponents.reduce((sum, c) => sum + c.quantity, 0);
  const snapshotComponents: PackageSnapshotComponent[] = activeComponents.map((c) => {
    const computedUnitValue =
      c.unitValue > 0
        ? c.unitValue
        : totalCompUnits > 0
          ? Number((baseUnitPrice / totalCompUnits).toFixed(2))
          : 0;
    return {
      componentId: c.id,
      componentType: c.componentType,
      productId: c.productId,
      marketplaceListingId: c.marketplaceListingId,
      serviceId: c.serviceId,
      digitalAssetId: c.digitalAssetId,
      courseId: c.courseId,
      tourPackageId: c.tourPackageId,
      membershipPlanId: c.membershipPlanId,
      title: c.title,
      quantity: c.quantity,
      unitValue: computedUnitValue,
    };
  });

  const unitPriceWithAddons = Number((baseUnitPrice + addonsPerUnit).toFixed(2));
  const subtotal = Number((unitPriceWithAddons * quantity).toFixed(2));
  const taxRate = Math.max(0, pkg.taxRate ?? 0);
  const taxAmount = Number(((subtotal * taxRate) / 100).toFixed(2));
  const lineTotal = Number((subtotal + taxAmount).toFixed(2));
  const savingsPerUnit = Math.max(0, Number((compareAtPrice - baseUnitPrice).toFixed(2)));

  const snapshot: PackagePurchaseSnapshot = {
    storePackageId: pkg.id,
    marketplaceListingId: pkg.marketplaceListingId,
    packageName: pkg.name,
    packageType: pkg.packageType,
    fulfillmentType: pkg.fulfillmentType,
    inventoryMode: pkg.inventoryMode,
    tierId: selectedTier?.id ?? null,
    tierName: selectedTier?.name ?? null,
    unitPrice: Number(baseUnitPrice.toFixed(2)),
    compareAtPrice: Number(compareAtPrice.toFixed(2)),
    savingsPerUnit,
    addonsTotalPerUnit: Number(addonsPerUnit.toFixed(2)),
    taxRate,
    currency: pkg.currency || "KES",
    validityDays: selectedTier?.validityDays ?? pkg.validityDays ?? null,
    subscriptionInterval: pkg.subscriptionInterval ?? null,
    bookingRequired: pkg.bookingRequired,
    bookingDate: req.bookingDate ?? null,
    timeSlot: req.timeSlot ?? null,
    participants: req.participants ?? null,
    selectedOptions: req.selectedOptions ?? null,
    inclusions: pkg.inclusions,
    exclusions: pkg.exclusions,
    terms: pkg.terms,
    cancellationPolicy: pkg.cancellationPolicy,
    components: snapshotComponents,
    addons: resolvedAddons,
    capturedAt: now.toISOString(),
  };

  return {
    valid: true,
    storePackageId: pkg.id,
    marketplaceListingId: pkg.marketplaceListingId,
    companyId: pkg.companyId,
    quantity,
    unitPrice: unitPriceWithAddons,
    addonsTotal: Number((addonsPerUnit * quantity).toFixed(2)),
    taxAmount,
    lineTotal,
    compareAtTotal: Number(((compareAtPrice + addonsPerUnit) * quantity).toFixed(2)),
    savingsTotal: Number((savingsPerUnit * quantity).toFixed(2)),
    currency: pkg.currency || "KES",
    snapshot,
  };
}
