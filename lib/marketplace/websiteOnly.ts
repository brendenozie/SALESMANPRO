/**
 * A service shown only on the store's own website is not a marketplace listing:
 * it needs no marketplace plan and uses no listing slot. In return it must stay
 * off Ghuba, so every Ghuba query includes `NOT_WEBSITE_ONLY`.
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
    { itemType: { not: "SERVICE" } },
  ],
};
