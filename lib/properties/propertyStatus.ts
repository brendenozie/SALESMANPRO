/**
 * lib/properties/propertyStatus.ts
 *
 * One answer to "what stage is this property at" and "may a visitor act on it". A listing carries three fields
 * (status, listingMarketStatus, isAvailable); always write them together through `propertyStatusFields`.
 * No imports from the server: the website uses it too.
 */
export const PROPERTY_STAGES = ["DRAFT", "AVAILABLE", "UNDER_OFFER", "SOLD", "RENTED", "ARCHIVED"] as const;
export type PropertyStage = (typeof PROPERTY_STAGES)[number];

export const STAGE_LABELS: Record<PropertyStage, string> = {
  DRAFT: "Draft", AVAILABLE: "Available", UNDER_OFFER: "Under offer", SOLD: "Sold", RENTED: "Rented", ARCHIVED: "Archived",
};

/** Reads any spelling the older screens saved. */
export function toPropertyStage(raw?: string | null): PropertyStage | undefined {
  const value = String(raw || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (["AVAILABLE", "ACTIVE", "PUBLISHED", "BUY", "RENT"].includes(value)) return "AVAILABLE";
  if (["DRAFT", "PENDING", "REJECTED"].includes(value)) return "DRAFT";
  if (["INACTIVE", "ARCHIVED"].includes(value)) return "ARCHIVED";
  return (PROPERTY_STAGES as readonly string[]).includes(value) ? (value as PropertyStage) : undefined;
}

export function propertyStatusFields(stage: PropertyStage) {
  switch (stage) {
    case "AVAILABLE": return { status: "ACTIVE", listingMarketStatus: "AVAILABLE", isAvailable: true } as const;
    case "UNDER_OFFER": return { status: "ACTIVE", listingMarketStatus: "UNDER_OFFER", isAvailable: true } as const;
    case "SOLD": return { status: "SOLD", listingMarketStatus: "SOLD", isAvailable: false } as const;
    case "RENTED": return { status: "RENTED", listingMarketStatus: "RENTED", isAvailable: false } as const;
    case "DRAFT": return { status: "DRAFT", listingMarketStatus: "AVAILABLE", isAvailable: false } as const;
    case "ARCHIVED": return { status: "INACTIVE", isAvailable: false } as const;
  }
}

type StatusFields = { status?: string | null; listingMarketStatus?: string | null; isAvailable?: boolean | null };

export function getPropertyStage(listing: StatusFields): PropertyStage {
  const fromStatus = toPropertyStage(listing.status) || "AVAILABLE";
  if (fromStatus !== "AVAILABLE") return fromStatus;
  return toPropertyStage(listing.listingMarketStatus) || "AVAILABLE";
}

/** Whether the website shows its page at all. Sold and rented ones stay, marked as such. */
export const isPropertyVisible = (listing: StatusFields) => !["DRAFT", "ARCHIVED"].includes(getPropertyStage(listing));

/** Whether visitors may inquire, book a viewing or make an offer. */
export const isPropertyOpen = (listing: StatusFields) =>
  listing.isAvailable !== false && ["AVAILABLE", "UNDER_OFFER"].includes(getPropertyStage(listing));

type Kind = { listingTransactionType?: string | null; type?: string | null };

/** `type` is free text on older listings, and says more than the SALE that every listing starts with. */
export const isRental = (listing: Kind) =>
  listing.listingTransactionType === "RENT" || /\b(rent|rental|lease|let|short[- ]?stay)\b/i.test(listing.type || "");

/** Bedrooms are saved as unit types, e.g. [{ type: "3 Bedroom" }]. Returns the largest, or null when unknown. */
export function countBedrooms(raw: unknown): number | null {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") return raw.trim() && !Number.isNaN(parseInt(raw, 10)) ? parseInt(raw, 10) : null;
  if (!Array.isArray(raw)) return null;
  const counts = raw.map((b: any) => countBedrooms(typeof b === "object" && b ? b.type ?? b.count : b)).filter((n): n is number => n !== null);
  return counts.length ? Math.max(...counts) : null;
}

/** Let by the night. Any other rental is by the month, and its price must never be multiplied by nights. */
export const isShortStay = (listing: Kind & { duration?: string | null }) =>
  isRental(listing) && /day|night|short/i.test(`${listing.duration || ""} ${listing.type || ""}`);
