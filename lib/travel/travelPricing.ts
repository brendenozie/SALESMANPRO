export interface SeasonalPriceRule {
  id?: string;
  label?: string;
  startDate: string;
  endDate: string;
  priceMultiplier?: number | null;
  fixedAdultPrice?: number | null;
  fixedChildPrice?: number | null;
}

export interface GroupDiscountTier {
  minTravelers: number;
  discountPercent: number;
}

export interface TravelPriceInput {
  baseAdultPrice: number;
  baseChildPrice?: number | null;
  departurePriceOverride?: number | null;
  seasonalPricing?: unknown;
  groupDiscounts?: unknown;
  supplierCostPerTraveler?: number | null;
  adultsCount: number;
  childrenCount: number;
  travelDate?: Date | string | null;
}

export interface TravelPriceBreakdown {
  adultUnitPrice: number;
  childUnitPrice: number;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  totalPrice: number;
  supplierCost: number;
  appliedSeasonLabel: string | null;
}

/**
 * Authoritative server-side pricing calculator for Travel & Tourism bookings.
 * Priority: Departure priceOverride -> Matching seasonal rule -> Base package price.
 * Then applies the highest qualifying group discount tier.
 */
export function calculateTravelBookingPrice(input: TravelPriceInput): TravelPriceBreakdown {
  const adults = Math.max(1, Number(input.adultsCount) || 1);
  const children = Math.max(0, Number(input.childrenCount) || 0);
  const totalTravelers = adults + children;

  let adultUnitPrice = Number(input.baseAdultPrice) || 0;
  let childUnitPrice =
    input.baseChildPrice !== null && input.baseChildPrice !== undefined
      ? Number(input.baseChildPrice)
      : adultUnitPrice;
  let appliedSeasonLabel: string | null = null;

  if (
    input.departurePriceOverride !== null &&
    input.departurePriceOverride !== undefined &&
    Number(input.departurePriceOverride) > 0
  ) {
    adultUnitPrice = Number(input.departurePriceOverride);
    if (input.baseChildPrice === null || input.baseChildPrice === undefined) {
      childUnitPrice = adultUnitPrice;
    }
  } else if (input.travelDate && Array.isArray(input.seasonalPricing)) {
    const travelTime = new Date(input.travelDate).getTime();
    if (!Number.isNaN(travelTime)) {
      const matchingRule = (input.seasonalPricing as SeasonalPriceRule[]).find((rule) => {
        if (!rule?.startDate || !rule?.endDate) return false;
        const start = new Date(rule.startDate).getTime();
        const end = new Date(rule.endDate).getTime();
        return !Number.isNaN(start) && !Number.isNaN(end) && travelTime >= start && travelTime <= end;
      });

      if (matchingRule) {
        appliedSeasonLabel = matchingRule.label || "Seasonal Rate";
        if (
          matchingRule.fixedAdultPrice !== null &&
          matchingRule.fixedAdultPrice !== undefined &&
          Number(matchingRule.fixedAdultPrice) >= 0
        ) {
          adultUnitPrice = Number(matchingRule.fixedAdultPrice);
          childUnitPrice =
            matchingRule.fixedChildPrice !== null && matchingRule.fixedChildPrice !== undefined
              ? Number(matchingRule.fixedChildPrice)
              : adultUnitPrice;
        } else if (
          matchingRule.priceMultiplier !== null &&
          matchingRule.priceMultiplier !== undefined &&
          Number(matchingRule.priceMultiplier) > 0
        ) {
          const mult = Number(matchingRule.priceMultiplier);
          adultUnitPrice = Number((adultUnitPrice * mult).toFixed(2));
          childUnitPrice = Number((childUnitPrice * mult).toFixed(2));
        }
      }
    }
  }

  const subtotal = Number((adults * adultUnitPrice + children * childUnitPrice).toFixed(2));

  let discountPercent = 0;
  if (Array.isArray(input.groupDiscounts)) {
    for (const tier of input.groupDiscounts as GroupDiscountTier[]) {
      const minT = Number(tier?.minTravelers || 0);
      const pct = Number(tier?.discountPercent || 0);
      if (minT > 0 && totalTravelers >= minT && pct > discountPercent && pct <= 90) {
        discountPercent = pct;
      }
    }
  }

  const discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2));
  const totalPrice = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
  const supplierCost = Number(
    (Math.max(0, Number(input.supplierCostPerTraveler || 0)) * totalTravelers).toFixed(2),
  );

  return {
    adultUnitPrice,
    childUnitPrice,
    subtotal,
    discountPercent,
    discountAmount,
    totalPrice,
    supplierCost,
    appliedSeasonLabel,
  };
}
