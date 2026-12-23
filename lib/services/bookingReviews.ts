/**
 * lib/services/bookingReviews.ts
 *
 * Service reviews. A booking review can only be left from a completed booking, once per visit. The
 * service page shows these together with ProductReview entries left by signed-in customers.
 */
import prisma from "../../server/db/prismadb";
import { BookingInputError } from "./serviceLifecycle";

export function getBookingReview(booking: any) {
  return booking?.reviewRating
    ? { rating: booking.reviewRating, comment: booking.reviewComment || "", at: booking.reviewedAt }
    : null;
}

export async function saveBookingReview(booking: { id: string; companyId: string; status: string }, input: { rating: unknown; comment?: unknown }) {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new BookingInputError("Please choose a rating from 1 to 5.");
  if (booking.status !== "COMPLETED") throw new BookingInputError("You can review this service once it is complete.", 409);
  return prisma.serviceBooking.update({
    where: { id: booking.id },
    data: { reviewRating: rating, reviewComment: String(input.comment ?? "").trim().slice(0, 1000) || null, reviewedAt: new Date() },
  });
}

export interface ServiceReviews {
  average: number | null;
  count: number;
  latest: Array<{ id: string; name: string; rating: number; comment: string; at: string | null; verified: boolean }>;
}

/** First name and initial only: these are shown to everyone. */
const publicName = (name?: string | null) => {
  const [first = "Customer", second] = String(name || "").trim().split(/\s+/);
  return second ? `${first} ${second[0].toUpperCase()}.` : first || "Customer";
};

export async function getServiceReviews(companyId: string, listingId: string): Promise<ServiceReviews> {
  const visible = {
    companyId,
    marketplaceListingId: listingId,
    status: "COMPLETED" as const,
    reviewRating: { not: null },
    // Unset on most bookings, and MongoDB does not match a missing field with "not true".
    OR: [{ reviewHidden: false }, { reviewHidden: null }, { reviewHidden: { isSet: false } }],
  };
  const [bookings, products] = await Promise.all([
    prisma.serviceBooking.findMany({
      where: visible,
      orderBy: { reviewedAt: "desc" },
      take: 200,
      select: { id: true, customerName: true, reviewRating: true, reviewComment: true, reviewedAt: true },
    }),
    prisma.productReview.findMany({
      where: { productId: listingId, product: { is: { companyId } } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, rating: true, comment: true, createdAt: true, user: { select: { name: true } } },
    }),
  ]);
  const all = [
    ...bookings.map((b: any) => ({ id: b.id, name: publicName(b.customerName), rating: b.reviewRating, comment: b.reviewComment || "", at: b.reviewedAt, verified: true })),
    ...products.map((r: any) => ({ id: r.id, name: publicName(r.user?.name), rating: r.rating, comment: r.comment || "", at: r.createdAt, verified: false })),
  ].sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime());
  return {
    count: all.length,
    average: all.length ? Math.round((all.reduce((s, r) => s + r.rating, 0) / all.length) * 10) / 10 : null,
    latest: all.slice(0, 6).map((r) => ({ ...r, at: r.at ? new Date(r.at).toISOString() : null })),
  };
}
