import { isVehicleVisible } from "@/lib/automotive/vehicleStatus";

/**
 * A service shown only on the store's own website is not a marketplace listing:
 * it needs no marketplace plan and uses no listing slot. In return it must stay
 * off Ghuba, so every Ghuba query includes `NOT_WEBSITE_ONLY`. Vehicles (listings with a make) follow
 * the same switch, so a dealership can keep one on its own website.
 */
export function isWebsiteOnlyService(
  listing: { itemType?: string | null; showOnGhuba?: boolean | null } | null | undefined
): boolean {
  return listing?.itemType === "SERVICE" && listing.showOnGhuba === false;
}

/**
 * Prisma condition for Ghuba queries. Put it inside `AND`. A plain `NOT` would also
 * drop older rows that were saved before these fields existed.
 */
export const NOT_WEBSITE_ONLY = {
  OR: [
    { showOnGhuba: true },
    { showOnGhuba: null },
    { showOnGhuba: { isSet: false } },
    { itemType: { not: "SERVICE" }, OR: [{ make: null }, { make: { isSet: false } }, { make: "" }] },
  ],
};

/** A vehicle Ghuba must not show even by link: kept off Ghuba, unfinished, under inspection or archived. */
export const isVehicleOffGhuba = (listing: { make?: string | null; showOnGhuba?: boolean | null; status?: string | null; listingMarketStatus?: string | null; fulfillmentStatus?: string | null; isAvailable?: boolean | null }) =>
  Boolean(listing.make) && (listing.showOnGhuba === false || !isVehicleVisible(listing));

/** What the seller paid, spent and noted, and the full VIN. Shoppers' browsers never receive these. */
export function withoutSellerFigures<T extends Record<string, any>>(listing: T): T {
  const { buyingPrice, profitMargin, reconCost, inspectionSummary, lastServiceReminderAt, vin, ...shown } = listing;
  return shown as unknown as T;
}
