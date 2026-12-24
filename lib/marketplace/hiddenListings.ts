import prisma from "@/server/db/prismadb";

/** Taken down, unfinished or refused. PENDING concerns Ghuba only: the store's own site still shows it. */
export const HIDDEN_LISTING_STATUSES = ["INACTIVE", "DRAFT", "Draft", "REJECTED"] as any[];

/**
 * Records saved before listings had a status read back as ACTIVE, but no database filter on status matches
 * them, not even `notIn` or `NOT`. So check the status after loading, or exclude the hidden ids.
 */
export const isHiddenListing = (listing: { status?: string | null }) =>
  HIDDEN_LISTING_STATUSES.includes(listing.status);

/** A filter for paged lists. Put it inside `AND`, so it does not clash with other filters on `id`. */
export async function notHidden(companyId: string) {
  const hidden = await prisma.marketplaceListings.findMany({
    where: { companyId, status: { in: HIDDEN_LISTING_STATUSES } },
    select: { id: true },
  });
  return { id: { notIn: hidden.map((l) => l.id) } };
}
