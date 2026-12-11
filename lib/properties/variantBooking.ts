export interface PropertyVariant {
  key: string;
  category: "Bedroom" | "Studio";
  type: string;
  size?: string | number;
  price: number;
}

export interface StayPricing {
  nights: number;
  nightlyRate: number;
  subtotal: number;
  cleaningFee: number;
  serviceFee: number;
  taxes: number;
  total: number;
  currency: string;
}

function normalizeUnits(
  units: unknown,
  category: "Bedroom" | "Studio",
  prefix: "bedroom" | "studio"
): PropertyVariant[] {
  if (!Array.isArray(units)) return [];

  const result: PropertyVariant[] = [];
  units.forEach((raw, idx) => {
    if (!raw || typeof raw !== "object") return;
    const unit = raw as Record<string, unknown>;
    const rawType = typeof unit.type === "string" ? unit.type.trim() : "";
    const type = rawType || `${category} ${idx + 1}`;
    const price = Number(unit.price || 0);
    result.push({
      key: `${prefix}:${idx}`,
      category,
      type,
      size: unit.size as string | number | undefined,
      price: Number.isFinite(price) && price > 0 ? price : 0,
    });
  });
  return result;
}

/**
 * Extracts normalized property variants (bedrooms & studios) from a listing.
 */
export function extractPropertyVariants(listing: {
  bedrooms?: unknown;
  studios?: unknown;
}): PropertyVariant[] {
  return [
    ...normalizeUnits(listing?.bedrooms, "Bedroom", "bedroom"),
    ...normalizeUnits(listing?.studios, "Studio", "studio"),
  ];
}

/**
 * Resolves a requested variant identifier (by key like "bedroom:0" or type like "1 Bedroom")
 * against a listing's configured variants.
 */
export function resolvePropertyVariant(
  listing: { bedrooms?: unknown; studios?: unknown },
  variantParam?: string | null
): { variant: PropertyVariant | null; error?: string } {
  const trimmed = (variantParam || "").trim();
  if (!trimmed) {
    return { variant: null };
  }

  const variants = extractPropertyVariants(listing);
  const lower = trimmed.toLowerCase();
  const match =
    variants.find((v) => v.key.toLowerCase() === lower) ||
    variants.find((v) => v.type.toLowerCase() === lower);

  if (!match) {
    return {
      variant: null,
      error: `Selected property variant "${trimmed}" was not found`,
    };
  }

  return { variant: match };
}

/**
 * Computes authoritative short-stay pricing from a nightly rate and date range.
 */
export function computeStayPricing(
  nightlyRate: number,
  requestedStart: Date,
  requestedEnd: Date
): StayPricing {
  const diffMs = requestedEnd.getTime() - requestedStart.getTime();
  const nights = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  const subtotal = nights * nightlyRate;
  const cleaningFee = Math.round(nightlyRate * 0.2);
  const serviceFee = Math.round(subtotal * 0.05);
  const taxes = Math.round((subtotal + cleaningFee + serviceFee) * 0.16);
  const total = subtotal + cleaningFee + serviceFee + taxes;

  return {
    nights,
    nightlyRate,
    subtotal,
    cleaningFee,
    serviceFee,
    taxes,
    total,
    currency: "USD",
  };
}

/**
 * Determines whether an existing booking conflicts with a selected property variant.
 * Legacy/whole-property bookings (without variant metadata) conflict with all variants.
 */
export function bookingMatchesVariant(
  booking: { notes?: string | null },
  selectedVariant: PropertyVariant | null
): boolean {
  if (!selectedVariant) return true;
  if (!booking?.notes) return true;

  try {
    const meta = JSON.parse(booking.notes) as Record<string, unknown>;
    const bookedKey = typeof meta.variantKey === "string" ? meta.variantKey.trim() : "";
    const bookedType = typeof meta.variantType === "string" ? meta.variantType.trim() : "";

    if (!bookedKey && !bookedType) {
      return true;
    }

    if (bookedKey && bookedKey.toLowerCase() === selectedVariant.key.toLowerCase()) {
      return true;
    }

    if (bookedType && bookedType.toLowerCase() === selectedVariant.type.toLowerCase()) {
      return true;
    }

    return false;
  } catch {
    return true;
  }
}
