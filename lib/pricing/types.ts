// lib/pricing/types.ts

export type PricingMode =
  | "PRODUCT"
  | "SERVICE"
  | "RENTAL"
  | "BOOKING"
  | "PROPERTY"
  | "VEHICLE"
  | "DIGITAL"
  | "PACKAGE";

export type PricingOption = {
  category: string;
  name: string;
  extraPrice?: number;
  variantId?: string;
  sku?: string;
};

export type PricingItemInput = {
  marketplaceListingId: string;
  quantity: number;

  /**
   * Optional client-supplied date/time.
   * The server does NOT trust client pricing.
   */
  date?: string | null;
  timeSlot?: string | null;

  selectedOptions?: PricingOption[];

  /**
   * Used for service-specific instructions.
   * Never used to override server price.
   */
  serviceNotes?: string | null;

  /**
   * Optional rental/service duration.
   * Server may derive this from listing configuration.
   */
  durationHours?: number | null;
  itemType?: string | null;
  storePackageId?: string | null;
  tierId?: string | null;
  selectedAddons?: Array<{ addonId: string; quantity?: number }> | null;
  participants?: number | null;
};

export type PricingRequest = {
  /** Restaurants: DELIVERY, TAKEAWAY or DINE_IN. */
  serviceMode?: string | null;
  /** Restaurants: one of the store's delivery areas. */
  deliveryZone?: string | null;
  /** Services at the customer's address: one of the business's areas. Adds its fee. */
  serviceArea?: string | null;
  companyId: string;
  items: PricingItemInput[];

  promoCode?: string | null;
  awardId?: string | null;
  awardCode?: string | null;
  userId?: string | null;
  beneficiaryEmail?: string | null;
  region?: string | null;

  /**
   * Delivery/shipping selection.
   */
  shippingMethod?: string | null;

  /**
   * Optional address used by a future delivery-rate engine.
   */
  shippingAddress?: Record<string, unknown> | null;

  /**
   * Optional mode hint from the caller.
   * Server still derives actual behavior from listing data.
   */
  mode?: PricingMode;
  isMarketplace?: boolean;
  /** Set by the server for service checkouts, never from the request body. */
  isServiceOrder?: boolean;
};

export type PricingItemResult = {
  marketplaceListingId: string;

  name: string;

  quantity: number;

  unitPrice: number;

  optionsTotal: number;

  unitPriceWithOptions: number;

  subtotal: number;

  discount: number;

  tax: number;
  itemType?: string;
  storePackageId?: string;
  packageSnapshot?: any;

  shipping: number;

  total: number;

  selectedOptions: PricingOption[];

  variantId?: string | null;
  sku?: string | null;
  variantLabel?: string | null;

  pricingMode: PricingMode;
};

export type PricingResult = {
  currency: string;

  items: PricingItemResult[];

  subtotal: number;

  itemDiscount: number;

  promoDiscount: number;

  totalDiscount: number;

  shipping: number;

  tax: number;
  itemType?: string;
  storePackageId?: string;
  packageSnapshot?: any;

  total: number;

  /**
   * Useful for WhatsApp AI and checkout.
   */
  requiresBooking: boolean;

  requiresDelivery: boolean;

  paymentOptions: string[];

  promoCode?: string | null;

  benefitBreakdown?: {
    promotionalDiscount: number;
    couponDiscount: number;
    grantContribution: number;
    totalBenefitValue: number;
    isZeroPayment: boolean;
    appliedBenefits: any[];
    rejectedBenefits: any[];
  } | null;

  calculatedAt: string;
};
