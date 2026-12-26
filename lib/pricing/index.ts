// lib/pricing/index.ts

import prisma from "@/server/db/prismadb";
import { isRestaurantCompany, normalizeOrderPolicies } from "@/lib/restaurant/orderPolicies";
import { findServiceArea, normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import { splitDishOptions } from "@/lib/restaurant/dishOptions";

import {
  PricingError,
  ListingNotFoundError,
  ListingUnavailableError,
  InvalidQuantityError,
  InvalidOptionError,
  InvalidCompanyError,
  PromoCodeError,
} from "./errors";

import type {
  PricingMode,
  PricingOption,
  PricingItemInput,
  PricingRequest,
  PricingResult,
  PricingItemResult,
} from "./types";

import {
  resolveVariantSelection,
} from "@/lib/products/variant-engine";

export * from "./types";
export * from "./errors";

type ListingRecord = {
  id: string;
  itemType?: string | null;
  productId?: string | null;
  companyId: string | null;

  name: string;

  sellingPrice: number;
  finalPrice: number | null;

  buyingPrice: number;

  discount: number | null;
  tax: number | null;

  shippingCost: number | null;
  /** false = made to order, so quantity is not counted. */
  trackStock?: boolean | null;

  quantity: number;

  isAvailable: boolean;

  isOnOffer: boolean;
  isFlashDeal: boolean;
  isDiscounted: boolean;

  delivery: boolean;

  paymentOption: string;

  duration: string | null;

  hourlyRate: number | null;
  minimumHours: number | null;

  listingTransactionType: string;
  listingMarketStatus: string;
  listingSystemStatus: string;

  pricingTiers: unknown[];

  option: unknown[];

  startDealDate: Date | null;
  endDealDate: Date | null;

  availabilityStart: Date | null;
  availabilityEnd: Date | null;

  color?: string[] | null;
  size?: string[] | null;
  weight?: string | null;
  material?: string[] | null;
  categoryAttributes?: unknown;
  images?: unknown;
};

const DEFAULT_CURRENCY = "KES";

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function positiveNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(0, parsed);
}

function normalizeQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) {
    throw new InvalidQuantityError();
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new InvalidQuantityError();
  }

  return quantity;
}

function normalizeOptions(options?: PricingOption[]): PricingOption[] {
  if (!options) {
    return [];
  }

  return options.map((option) => ({
    category: String(option.category ?? "").trim(),
    name: String(option.name ?? "").trim(),
    extraPrice: positiveNumber(option.extraPrice),
  }));
}

function derivePricingMode(
  listing: ListingRecord,
  item?: Pick<PricingItemInput, "date" | "timeSlot">,
  isServiceOrder?: boolean,
): PricingMode {
  // A service has no stock. Pricing one as a product sold it out after the first booking.
  if (String(listing.itemType ?? "").toUpperCase() === "SERVICE") return "SERVICE";
  // Services saved before itemType was recorded: booked for a time, with no product behind them.
  if (isServiceOrder && !listing.productId && (item?.date || item?.timeSlot || listing.quantity <= 0)) {
    return "SERVICE";
  }

  const transactionType = String(
    listing.listingTransactionType ?? "",
  ).toUpperCase();

  const duration = String(listing.duration ?? "").toLowerCase();

  if (
    transactionType.includes("RENT") ||
    duration.includes("hour") ||
    duration.includes("day")
  ) {
    return "RENTAL";
  }

  if (
    transactionType.includes("SERVICE") ||
    listing.hourlyRate !== null ||
    listing.minimumHours !== null
  ) {
    return "SERVICE";
  }

  if (transactionType.includes("BOOK")) {
    return "BOOKING";
  }

  if (transactionType.includes("PROPERTY")) {
    return "PROPERTY";
  }

  if (
    transactionType.includes("VEHICLE") ||
    transactionType.includes("AUTOMOTIVE")
  ) {
    return "VEHICLE";
  }

  if (transactionType.includes("DIGITAL")) {
    return "DIGITAL";
  }

  return "PRODUCT";
}

function isDealActive(listing: ListingRecord): boolean {
  const now = new Date();

  if (!listing.isOnOffer && !listing.isFlashDeal && !listing.isDiscounted) {
    return false;
  }

  if (listing.startDealDate && now < listing.startDealDate) {
    return false;
  }

  if (listing.endDealDate && now > listing.endDealDate) {
    return false;
  }

  return true;
}

function calculateBaseUnitPrice(
  listing: ListingRecord,
  mode: PricingMode,
): number {
  if (
    (mode === "SERVICE" || mode === "RENTAL") &&
    listing.hourlyRate !== null &&
    listing.hourlyRate > 0
  ) {
    return listing.hourlyRate;
  }

  if (
    listing.finalPrice !== null &&
    listing.finalPrice > 0 &&
    isDealActive(listing)
  ) {
    return listing.finalPrice;
  }

  return positiveNumber(listing.sellingPrice);
}

/** A named package on a service ("Basic", "Premium"). Its price replaces the service's own price. */
function resolveServiceTier(listing: ListingRecord, tierId?: string | null) {
  const wanted = String(tierId ?? "").trim().toLowerCase();
  if (!wanted) return null;
  const tiers = (Array.isArray(listing.pricingTiers) ? listing.pricingTiers : []) as Record<string, any>[];
  const tier = tiers.find((t) => t && [t.id, t.name].some((v) => v != null && String(v).trim().toLowerCase() === wanted));
  if (!tier || !Number.isFinite(Number(tier.price))) {
    throw new InvalidOptionError(`That package is no longer available for "${listing.name}".`);
  }
  return { name: String(tier.name || tierId), price: positiveNumber(tier.price) };
}

/** The price shown to customers for a service: the final price while its deal runs, else the full price. */
export function serviceListPrice(listing: {
  sellingPrice?: number | null;
  finalPrice?: number | null;
  startDealDate?: Date | string | null;
  endDealDate?: Date | string | null;
}): number {
  const full = positiveNumber(listing.sellingPrice);
  const final = positiveNumber(listing.finalPrice);
  const now = Date.now();
  const outsideDeal =
    (listing.startDealDate && now < new Date(listing.startDealDate).getTime()) ||
    (listing.endDealDate && now > new Date(listing.endDealDate).getTime());
  return outsideDeal && full > 0 ? full : final || full;
}

function calculatePercentageDiscount(
  amount: number,
  percentage: number,
): number {
  if (percentage <= 0) {
    return 0;
  }

  return roundMoney((amount * Math.min(100, percentage)) / 100);
}

function calculateOptionsTotal(options: PricingOption[]): number {
  return roundMoney(
    options.reduce((sum, option) => sum + positiveNumber(option.extraPrice), 0),
  );
}

function validateSelectedOptions(
  listing: ListingRecord,
  selectedOptions: PricingOption[],
): void {
  if (!selectedOptions.length) {
    return;
  }

  const configuredOptions = Array.isArray(listing.option) ? listing.option : [];

  /**
   * If the listing has no configured options, we do not
   * blindly trust client-provided extraPrice.
   *
   * This prevents WhatsApp/client payloads from saying:
   *
   * extraPrice: 100000
   *
   * and manipulating the order.
   */
  if (!configuredOptions.length) {
    for (const selected of selectedOptions) {
      selected.extraPrice = 0;
    }
    return;
  }

  for (const selected of selectedOptions) {
    const category = selected.category.toLowerCase();
    const name = selected.name.toLowerCase();

    let found = false;
    let authoritativeExtraPrice = 0;

    for (const rawOption of configuredOptions) {
      if (!rawOption || typeof rawOption !== "object") {
        continue;
      }

      const option = rawOption as Record<string, unknown>;

      const optionCategory = String(option.category ?? "").toLowerCase();

      const optionName = String(option.name ?? "").toLowerCase();

      if (optionCategory === category && optionName === name) {
        found = true;

        authoritativeExtraPrice = positiveNumber(option.extraPrice);

        break;
      }
    }

    if (!found) {
      throw new InvalidOptionError(
        `Option "${selected.category}: ${selected.name}" is not available for "${listing.name}".`,
      );
    }

    /**
     * Replace the untrusted client value.
     */
    selected.extraPrice = authoritativeExtraPrice;
  }
}

function calculateServiceDuration(
  listing: ListingRecord,
  item: PricingItemInput,
): number {
  if (item.durationHours !== undefined && item.durationHours !== null) {
    if (!Number.isFinite(item.durationHours) || item.durationHours <= 0) {
      throw new PricingError(
        "Invalid service/rental duration.",
        "INVALID_DURATION",
        400,
      );
    }

    return item.durationHours;
  }

  if (listing.minimumHours !== null && listing.minimumHours > 0) {
    return listing.minimumHours;
  }

  return 1;
}

function calculateTierPrice(
  listing: ListingRecord,
  quantity: number,
  defaultUnitPrice: number,
): number {
  if (!Array.isArray(listing.pricingTiers)) {
    return defaultUnitPrice;
  }

  let selectedPrice = defaultUnitPrice;

  for (const rawTier of listing.pricingTiers) {
    if (!rawTier || typeof rawTier !== "object") {
      continue;
    }

    const tier = rawTier as Record<string, unknown>;

    const min = Number(tier.minQuantity ?? tier.min ?? 0);

    const max = Number(tier.maxQuantity ?? tier.max ?? Infinity);

    // Named packages carry no quantity range. They apply only when chosen, never by quantity.
    if (tier.minQuantity == null && tier.min == null && tier.maxQuantity == null && tier.max == null) {
      continue;
    }

    const price = Number(tier.price ?? tier.unitPrice ?? tier.sellingPrice);

    if (
      Number.isFinite(min) &&
      quantity >= min &&
      quantity <= max &&
      Number.isFinite(price) &&
      price >= 0
    ) {
      selectedPrice = price;
    }
  }

  return selectedPrice;
}

async function getListings(
  companyId: string,
  items: PricingItemInput[],
  isMarketplace?: boolean,
): Promise<ListingRecord[]> {
  const ids = [...new Set(items.map((item) => item.marketplaceListingId))];
  const validObjectIds = ids.filter((id) => /^[0-9a-fA-F]{24}$/.test(id));

  const listings = await prisma.marketplaceListings.findMany({
    where: {
      OR: [
        ...(validObjectIds.length > 0 ? [{ id: { in: validObjectIds } }] : []),
        { productId: { in: ids } },
      ],
    },

    select: {
      id: true,
      itemType: true,
      productId: true,
      companyId: true,

      name: true,

      sellingPrice: true,
      finalPrice: true,

      buyingPrice: true,

      discount: true,
      tax: true,

      shippingCost: true,

      quantity: true,

      isAvailable: true,
      trackStock: true,

      isOnOffer: true,
      isFlashDeal: true,
      isDiscounted: true,

      delivery: true,

      duration: true,

      hourlyRate: true,
      minimumHours: true,

      listingTransactionType: true,
      listingMarketStatus: true,
      listingSystemStatus: true,

      pricingTiers: true,

      paymentOption: true,

      option: true,

      startDealDate: true,
      endDealDate: true,

      availabilityStart: true,
      availabilityEnd: true,

      color: true,
      size: true,
      weight: true,
      material: true,
      categoryAttributes: true,
      images: true,
    },
  });

  const byId = new Map(
    listings.map((listing) => [listing.id, listing as unknown as ListingRecord]),
  );

  for (const item of items) {
    const listing = byId.get(item.marketplaceListingId);

    if (!listing) {
      throw new ListingNotFoundError(item.marketplaceListingId);
    }

    if (!isMarketplace && listing.companyId && listing.companyId !== companyId) {
      throw new InvalidCompanyError();
    }
  }

  return items.map((item) => {
    const listing = byId.get(item.marketplaceListingId);

    if (!listing) {
      throw new ListingNotFoundError(item.marketplaceListingId);
    }

    return listing;
  });
}

/** Add-ons are priced from the store's own records. Unknown or switched-off ones are refused. */
export async function getServiceAddons(
  companyId: string,
  listingId: string,
  selected?: PricingItemInput["selectedAddons"],
) {
  const wanted = new Map((selected ?? []).map((a) => [String(a.addonId), Math.max(1, Math.round(Number(a.quantity) || 1))]));
  if (wanted.size === 0) return { total: 0, minutes: 0, addons: [] as any[] };
  const ids = [...wanted.keys()].filter((id) => /^[0-9a-fA-F]{24}$/.test(id));
  const rows = await prisma.serviceAddon.findMany({
    where: { companyId, isActive: true, id: { in: ids } },
    select: { id: true, name: true, price: true, durationMinutes: true, marketplaceListingId: true },
  });
  const usable = rows.filter((r) => !r.marketplaceListingId || r.marketplaceListingId === listingId);
  if (usable.length !== wanted.size) throw new InvalidOptionError("One of the selected extras is no longer available.");
  const addons = usable.map((r) => ({ ...r, quantity: wanted.get(r.id)! }));
  return {
    addons,
    total: roundMoney(addons.reduce((sum, a) => sum + positiveNumber(a.price) * a.quantity, 0)),
    minutes: addons.reduce((sum, a) => sum + positiveNumber(a.durationMinutes) * a.quantity, 0),
  };
}

function validateListingAvailability(
  listing: ListingRecord,
  quantity: number,
  mode: PricingMode,
  isMarketplace?: boolean,
): void {
  if (
    listing.listingMarketStatus &&
    listing.listingMarketStatus !== "AVAILABLE" &&
    listing.listingMarketStatus !== "ACTIVE"
  ) {
    throw new ListingUnavailableError(listing.id);
  }

  // If listing availability is toggled off:
  // For standard stores, this strictly blocks checkout.
  // For Ghuba Marketplace (isMarketplace: true), allow on-demand sourcing as long as the listing exists.
  if (!listing.isAvailable && !isMarketplace) {
    throw new ListingUnavailableError(listing.id);
  }

  if (
    mode === "PRODUCT" &&
    listing.trackStock !== false &&
    listing.quantity >= 0 &&
    quantity > listing.quantity
  ) {
    if (!isMarketplace) {
      throw new PricingError(
        `"${listing.name}" only has ${listing.quantity} units available.`,
        "INSUFFICIENT_STOCK",
        409,
      );
    }
    // For Ghuba on-demand marketplace sourcing, insufficient store stock does NOT block pricing or checkout.
    // Ghuba Admin cross-sources or procures the item for the customer.
  }
}

/** Methods that mean the customer comes to the store. Checkouts also send "AT SHOP". */
const isPickupMethod = (method?: string | null) =>
  /^(pick ?up|pickupatshop|at ?shop|takeaway|dine[_ ]?in)$/i.test(String(method ?? "").trim());

async function getCompanyShippingSettings(companyId: string) {
  try {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        ShippingSettings: true,
        category: true,
        variant: true,
        restaurantOrderPolicies: true,
        serviceBookingPolicies: true,
      },
    });
    return company;
  } catch (e) {
    return null;
  }
}

function calculateItemShipping(
  listing: ListingRecord,
  shippingMethod?: string | null,
): number {
  if (!listing.delivery) {
    return 0;
  }

  if (
    !shippingMethod ||
    isPickupMethod(shippingMethod)
  ) {
    return 0;
  }

  return roundMoney(positiveNumber(listing.shippingCost));
}

function calculateTax(taxableAmount: number, taxPercentage: number): number {
  if (taxPercentage <= 0) {
    return 0;
  }

  return roundMoney((taxableAmount * Math.min(100, taxPercentage)) / 100);
}

/**
 * Unified Benefits & Promo Discount support.
 * Delegates to the authoritative Unified Benefits Pricing Engine (supports
 * BenefitCoupons, automatic BenefitProgrammes, BenefitAwards, and legacy PromotionDiscount).
 */
async function calculatePromoDiscount(
  companyId: string,
  promoCode: string | null | undefined,
  subtotalAfterItemDiscount: number,
): Promise<number> {
  if (!promoCode && subtotalAfterItemDiscount <= 0) {
    return 0;
  }
  try {
    const { evaluateCheckoutBenefits } = await import("@/lib/benefits/pricingEngine");
    const breakdown = await evaluateCheckoutBenefits({
      companyId,
      resourceType: "MARKETPLACE_LISTING",
      originalPrice: subtotalAfterItemDiscount,
      couponCode: promoCode || undefined,
    });
    return roundMoney(
      Math.min(
        subtotalAfterItemDiscount,
        breakdown.promotionalDiscount + breakdown.couponDiscount + breakdown.grantContribution
      )
    );
  } catch (err) {
    console.warn("[PricingEngine] Unified benefits evaluation fallback:", err);
    return 0;
  }
}

function getPaymentOptions(listing: ListingRecord): string[] {
  /**
   * This can later be driven directly from Company/
   * PaymentSettings.
   *
   * For now these are the payment methods understood
   * by your existing order APIs.
   */
  const options = [
    "mpesa",
    "paystack",
    "stripe",
    "paypal",
    "cash",
    "cod",
    "pickupatshop",
  ];

  if (listing.paymentOption) {
    options.unshift(listing.paymentOption);
  }

  return [...new Set(options)];
}

export async function calculateOrderPricing(
  request: PricingRequest,
): Promise<PricingResult> {
  if (!request.companyId) {
    throw new PricingError("Company ID is required.", "COMPANY_REQUIRED", 400);
  }

  if (!request.items?.length) {
    throw new PricingError(
      "At least one item is required.",
      "ITEMS_REQUIRED",
      400,
    );
  }

  const normalizedItems = request.items.map((item) => ({
    ...item,
    quantity: normalizeQuantity(item.quantity),
    selectedOptions: normalizeOptions(item.selectedOptions),
  }));

  const listings = await getListings(request.companyId, normalizedItems, request.isMarketplace);

  const listingMap = new Map<string, ListingRecord>();
  for (const listing of listings) {
    listingMap.set(listing.id, listing);
    if ((listing as any).productId) {
      listingMap.set((listing as any).productId, listing);
    }
  }
  const company = await getCompanyShippingSettings(request.companyId);
  const shippingSettings = company?.ShippingSettings ?? null;

  const resultItems: PricingItemResult[] = [];
  const requestedVariantQtyTotals = new Map<string, number>();

  let subtotal = 0;
  let itemDiscount = 0;
  let rawItemShipping = 0;
  let tax = 0;

  let requiresBooking = false;
  let requiresDelivery = false;

  for (const item of normalizedItems) {
    const listing = listingMap.get(item.marketplaceListingId);

    const detectedPackageId =
      item.storePackageId ||
      (listing as any)?.storePackageId ||
      (item.itemType === "PACKAGE" ? item.marketplaceListingId : null);

    if (detectedPackageId) {
      const { resolvePackagePricingAndAvailability } = await import("@/lib/packages/packagePricing");
      const pkgQuote = await resolvePackagePricingAndAvailability({
        storePackageId: detectedPackageId,
        companyId: request.companyId,
        quantity: item.quantity,
        tierId: item.tierId ?? null,
        selectedAddons: Array.isArray(item.selectedAddons) ? item.selectedAddons : undefined,
        selectedOptions: item.selectedOptions as any,
        bookingDate: item.date ?? null,
        timeSlot: item.timeSlot ?? null,
        participants: item.participants ?? null,
      });

      const lineSubtotal = roundMoney(pkgQuote.unitPrice * pkgQuote.quantity);
      const lineTax = roundMoney(pkgQuote.taxAmount);
      const lineTotal = roundMoney(pkgQuote.lineTotal);

      if (pkgQuote.snapshot.fulfillmentType === "DELIVERY" || pkgQuote.snapshot.fulfillmentType === "HYBRID") {
        requiresDelivery = true;
      }
      if (pkgQuote.snapshot.bookingRequired) {
        requiresBooking = true;
      }

      subtotal += lineSubtotal;
      tax += lineTax;

      resultItems.push({
        marketplaceListingId: pkgQuote.marketplaceListingId || listing?.id || item.marketplaceListingId,
        name: pkgQuote.snapshot.tierName
          ? `${pkgQuote.snapshot.packageName} (${pkgQuote.snapshot.tierName})`
          : pkgQuote.snapshot.packageName,
        quantity: pkgQuote.quantity,
        unitPrice: roundMoney(pkgQuote.snapshot.unitPrice),
        optionsTotal: roundMoney(pkgQuote.snapshot.addonsTotalPerUnit),
        unitPriceWithOptions: roundMoney(pkgQuote.unitPrice),
        subtotal: lineSubtotal,
        discount: 0,
        tax: lineTax,
        shipping: 0,
        total: lineTotal,
        pricingMode: "PACKAGE",
        selectedOptions: item.selectedOptions ?? [],
        itemType: "PACKAGE",
        storePackageId: pkgQuote.storePackageId,
        packageSnapshot: pkgQuote.snapshot,
      } as any);
      continue;
    }

    if (!listing) {
      throw new ListingNotFoundError(item.marketplaceListingId);
    }

    const mode = derivePricingMode(listing, item, request.isServiceOrder);

    if (mode === "PRODUCT" || mode === "VEHICLE" || mode === "DIGITAL") {
      validateListingAvailability(listing, item.quantity, mode, request.isMarketplace);

      // A restaurant's add-ons are optional and can be combined, so they are priced apart from the dish's variant.
      const dish = isRestaurantCompany(company) ? splitDishOptions(listing.option, item.selectedOptions ?? []) : null;
      if (dish?.unknown) throw new InvalidOptionError(`Option "${dish.unknown}" is not available for "${listing.name}".`);
      const extrasPrice = roundMoney((dish?.extras ?? []).reduce((sum, o) => sum + positiveNumber(o.extraPrice), 0));
      const madeToOrder = listing.trackStock === false;
      const variantSource = dish || madeToOrder
        ? {
            ...listing,
            option: (dish ? dish.core : Array.isArray(listing.option) ? listing.option : []).map((o: any) => (madeToOrder && o && typeof o === "object" ? { ...o, quantity: undefined, stock: undefined } : o)),
            ...(madeToOrder ? { quantity: Number.MAX_SAFE_INTEGER } : {}),
          }
        : listing;

      const resolved = resolveVariantSelection(
        variantSource as any,
        dish ? dish.coreSelected : item.selectedOptions ?? [],
        item.quantity,
        {
          strictApiValidation: true,
          allowMarketplaceSourcing: Boolean(request.isMarketplace),
        }
      );

      if (resolved.validationError) {
        throw new InvalidOptionError(resolved.validationError);
      }

      const aggregateKey = `${listing.id}::${resolved.variantId || "base"}`;
      const nextAggQty = (requestedVariantQtyTotals.get(aggregateKey) || 0) + item.quantity;
      requestedVariantQtyTotals.set(aggregateKey, nextAggQty);

      const availableForVariant =
        resolved.stockQuantity !== null ? resolved.stockQuantity : positiveNumber(listing.quantity);

      if (
        mode === "PRODUCT" &&
        !madeToOrder &&
        !request.isMarketplace &&
        (!resolved.isAvailable || nextAggQty > availableForVariant)
      ) {
        throw new PricingError(
          `"${listing.name}"${resolved.variantLabel ? ` (${resolved.variantLabel})` : ""} only has ${availableForVariant} unit(s) available.`,
          "INSUFFICIENT_STOCK",
          409,
        );
      }

      const baseUnitPrice = resolved.pricing.baseSellingPrice;
      const optionsTotal = roundMoney(
        Math.max(0, resolved.pricing.regularUnitPrice - resolved.pricing.baseSellingPrice) + extrasPrice
      );
      const unitPriceWithOptions = roundMoney(resolved.pricing.regularUnitPrice + extrasPrice);
      const lineSubtotal = roundMoney(resolved.pricing.lineRegularTotal + extrasPrice * item.quantity);
      const lineDiscount = resolved.pricing.lineDiscountTotal;
      const taxableAmount = Math.max(0, roundMoney(lineSubtotal - lineDiscount));
      const lineTax = calculateTax(taxableAmount, positiveNumber(listing.tax));
      const lineShipping = calculateItemShipping(listing, request.shippingMethod);
      const lineTotal = roundMoney(taxableAmount + lineTax + lineShipping);

      if (listing.delivery) {
        requiresDelivery = true;
      }

      subtotal += lineSubtotal;
      itemDiscount += lineDiscount;
      tax += lineTax;
      rawItemShipping += lineShipping;

      resultItems.push({
        marketplaceListingId: listing.id,
        name: listing.name,
        quantity: item.quantity,
        unitPrice: roundMoney(baseUnitPrice),
        optionsTotal,
        unitPriceWithOptions,
        subtotal: lineSubtotal,
        discount: lineDiscount,
        tax: lineTax,
        shipping: lineShipping,
        total: lineTotal,
        selectedOptions: [
          ...resolved.selectedOptions,
          ...(dish?.extras ?? []).map((o) => ({ category: String(o.category), name: String(o.name), extraPrice: positiveNumber(o.extraPrice) })),
        ] as PricingOption[],
        variantId: resolved.variantId,
        sku: resolved.sku,
        variantLabel: resolved.variantLabel,
        pricingMode: mode,
      });
      continue;
    }

    validateListingAvailability(listing, item.quantity, mode, request.isMarketplace);

    validateSelectedOptions(listing, item.selectedOptions ?? []);

    const optionsTotal = calculateOptionsTotal(item.selectedOptions ?? []);

    let baseUnitPrice = calculateBaseUnitPrice(listing, mode);
    let itemName = listing.name;
    let addonsTotal = 0;

    if (mode === "SERVICE") {
      const tier = resolveServiceTier(listing, item.tierId);
      const addons = await getServiceAddons(request.companyId, listing.id, item.selectedAddons);
      // Only an hourly rate is multiplied by time. A fixed price is the price of the visit.
      baseUnitPrice = tier
        ? tier.price
        : positiveNumber(listing.hourlyRate) > 0
          ? positiveNumber(listing.hourlyRate) * calculateServiceDuration(listing, item)
          : serviceListPrice(listing);
      addonsTotal = addons.total;
      if (tier) itemName = `${listing.name} (${tier.name})`;
      requiresBooking = true;
    } else {
      if (mode === "RENTAL") {
        baseUnitPrice = baseUnitPrice * calculateServiceDuration(listing, item);
        requiresBooking = true;
      }
      baseUnitPrice = calculateTierPrice(listing, item.quantity, baseUnitPrice);
    }

    const unitPriceWithOptions = roundMoney(baseUnitPrice + optionsTotal + addonsTotal);

    const lineSubtotal = roundMoney(unitPriceWithOptions * item.quantity);

    let lineDiscount = 0;

    // A service's final price already includes its discount.
    if (mode !== "SERVICE" && isDealActive(listing) && listing.discount && listing.discount > 0) {
      lineDiscount = calculatePercentageDiscount(
        lineSubtotal,
        listing.discount,
      );
    }

    const taxableAmount = Math.max(0, lineSubtotal - lineDiscount);

    const lineTax = calculateTax(taxableAmount, positiveNumber(listing.tax));

    const lineShipping = calculateItemShipping(listing, request.shippingMethod);

    const lineTotal = roundMoney(taxableAmount + lineTax + lineShipping);

    if (listing.delivery) {
      requiresDelivery = true;
    }

    subtotal += lineSubtotal;
    itemDiscount += lineDiscount;
    tax += lineTax;
    rawItemShipping += lineShipping;

    resultItems.push({
      marketplaceListingId: listing.id,

      name: itemName,
      ...(mode === "SERVICE" ? { itemType: "SERVICE" } : {}),

      quantity: item.quantity,

      unitPrice: roundMoney(baseUnitPrice),

      optionsTotal,

      unitPriceWithOptions,

      subtotal: lineSubtotal,

      discount: lineDiscount,

      tax: lineTax,

      shipping: lineShipping,

      total: lineTotal,

      selectedOptions: item.selectedOptions ?? [],

      pricingMode: mode,
    });
  }

  subtotal = roundMoney(subtotal);
  itemDiscount = roundMoney(itemDiscount);
  tax = roundMoney(tax);

  // Determine authoritative shipping: store settings take precedence if configured
  let shipping = 0;
  // A restaurant delivers the order, not the dish: how the customer wants it decides, not each dish's own setting.
  const mealMode = isRestaurantCompany(company) ? String(request.serviceMode ?? "").toUpperCase() : "";
  if (mealMode === "DELIVERY") requiresDelivery = true;
  if (mealMode === "TAKEAWAY" || mealMode === "DINE_IN") requiresDelivery = false;
  const zone =
    mealMode === "DELIVERY" && request.deliveryZone
      ? normalizeOrderPolicies(company?.restaurantOrderPolicies).deliveryZones.find(
          (z) => z.name.toLowerCase() === String(request.deliveryZone).trim().toLowerCase(),
        )
      : undefined;
  const isPickup = isPickupMethod(request.shippingMethod);

  if (!isPickup && requiresDelivery) {
    if (zone) {
      shipping = roundMoney(zone.fee);
    } else if (shippingSettings) {
      const isExpress = request.shippingMethod === "express" || request.shippingMethod === "Express";
      const configuredRate = isExpress
        ? positiveNumber(shippingSettings.expressRate)
        : positiveNumber(shippingSettings.standardRate);

      if (configuredRate > 0) {
        shipping = roundMoney(configuredRate);
      } else {
        shipping = roundMoney(rawItemShipping);
      }
    } else {
      shipping = roundMoney(rawItemShipping);
    }
  }

  const subtotalAfterItemDiscount = roundMoney(
    Math.max(0, subtotal - itemDiscount),
  );

  let promoDiscount = 0;
  let benefitBreakdown: PricingResult["benefitBreakdown"] = null;

  try {
    const { evaluateCartBenefits } = await import("@/lib/benefits/pricingEngine");
    const lines = resultItems.map((ri) => ({
      resourceType: (ri.pricingMode === "SERVICE" || ri.pricingMode === "BOOKING"
        ? "SERVICE"
        : ri.pricingMode === "DIGITAL"
          ? "DIGITAL_PRODUCT"
          : ri.pricingMode === "RENTAL"
            ? "RENTAL"
            : ri.pricingMode === "PROPERTY"
              ? "PROPERTY"
              : "PRODUCT") as any,
      resourceId: ri.marketplaceListingId,
      amount: roundMoney(Math.max(0, ri.subtotal - ri.discount)),
    }));

    const evaluated = await evaluateCartBenefits({
      companyId: request.companyId,
      lines,
      taxAmount: tax,
      currency: DEFAULT_CURRENCY,
      userId: request.userId || null,
      beneficiaryEmail: request.beneficiaryEmail || null,
      region: request.region || null,
      couponCode: request.promoCode || null,
      awardId: request.awardId || null,
      awardCode: request.awardCode || null,
    });

    promoDiscount = roundMoney(Math.min(subtotalAfterItemDiscount, evaluated.totalBenefitValue));
    benefitBreakdown = {
      promotionalDiscount: evaluated.promotionalDiscount,
      couponDiscount: evaluated.couponDiscount,
      grantContribution: evaluated.grantContribution,
      totalBenefitValue: evaluated.totalBenefitValue,
      isZeroPayment: evaluated.isZeroPayment,
      appliedBenefits: evaluated.appliedBenefits,
      rejectedBenefits: evaluated.rejectedBenefits,
    };
  } catch (err) {
    console.warn("[PricingEngine] Unified cart benefits evaluation fallback:", err);
    promoDiscount = await calculatePromoDiscount(
      request.companyId,
      request.promoCode,
      subtotalAfterItemDiscount,
    );
  }

  if (request.isServiceOrder && request.serviceArea) {
    const policies = normalizeBookingPolicies(company?.serviceBookingPolicies);
    const area = findServiceArea(policies, request.serviceArea);
    if (!area) throw new PricingError("We do not come to that area. Please choose another.", "UNKNOWN_AREA", 400);
    const spend = roundMoney(Math.max(0, subtotalAfterItemDiscount - promoDiscount));
    shipping = policies.freeAreaFeeOver > 0 && spend >= policies.freeAreaFeeOver ? 0 : area.fee;
  }

  const totalDiscount = roundMoney(itemDiscount + promoDiscount);

  const total = roundMoney(
    Math.max(0, subtotal - totalDiscount + tax + shipping),
  );

  return {
    currency: DEFAULT_CURRENCY,

    items: resultItems,

    subtotal,

    itemDiscount,

    promoDiscount,

    totalDiscount,

    shipping,

    tax,

    total,

    requiresBooking,

    requiresDelivery,

    paymentOptions: getPaymentOptions(listings[0]),

    promoCode: request.promoCode ?? null,

    benefitBreakdown,

    calculatedAt: new Date().toISOString(),
  };
}
