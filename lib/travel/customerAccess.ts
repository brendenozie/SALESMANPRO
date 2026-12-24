/**
 * lib/travel/customerAccess.ts
 *
 * Which bookings a visitor may open: with the signed link they were sent, or signed in as the person who booked.
 */
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveStoreBaseUrl } from "@/lib/blog/links";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { verifySignedTrackingToken } from "@/lib/services/trackingToken";
import { changeTravelBooking, TravelError, TRAVEL_WHERE, type Actor } from "./bookings";

export const refuse = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

export function limited(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  return rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs) ? null : refuse("Too many requests", 429);
}

export function failed(error: unknown, where: string) {
  if (error instanceof TravelError) return refuse(error.message, error.status);
  console.error(where, error);
  return refuse("Something went wrong. Please try again.", 500);
}

export const findStore = (slug: string) =>
  prisma.company.findUnique({ where: { slug }, select: { id: true, name: true, slug: true, domain: true, currency: true } });

/** The booking a signed link opens, or null. */
export function bookingIdFrom(companyId: string, token: unknown): string | null {
  const opened = verifySignedTrackingToken(String(token || ""));
  if (!opened || opened.companyId !== companyId) return null;
  // Signing puts the reference in capitals.
  return /^TRAVEL\.([0-9A-F]{24})$/.exec(opened.reference)?.[1].toLowerCase() || null;
}

/** Bookings that belong to a signed-in person. An address counts only once they have proved it is theirs. */
export async function ownBookings(userId: string) {
  const [user, consumer] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } }),
    prisma.consumer.findFirst({ where: { userId }, select: { id: true } }),
  ]);
  return {
    ...TRAVEL_WHERE,
    OR: [
      // Earlier bookings kept the account's id here instead of the customer record's.
      { consumerId: { in: [userId, ...(consumer ? [consumer.id] : [])] } },
      { client: { is: { userId } } },
      ...(user?.email && user.emailVerified ? [{ contactEmail: { equals: user.email, mode: "insensitive" as const } }] : []),
    ],
  };
}

/** Where a gateway sends the customer back. Only this store's own pages, whatever the browser asks for. */
export function returnUrl(request: Request, store: { slug: string | null; domain: string | null }, path: string) {
  const origin = request.headers.get("origin") || "";
  const host = origin.replace(/^https?:\/\//, "");
  if (process.env.NODE_ENV !== "production" && /^localhost(:\d+)?$/.test(host)) return `${origin}/site/${store.slug}${path}`;
  return `${resolveStoreBaseUrl(store)}${path}`;
}

/** A customer may cancel until the trip starts. What was paid stays on the booking for the store to settle. */
export function cancelByCustomer(companyId: string, bookingId: string, reason: unknown, actor: Actor) {
  const why = typeof reason === "string" && reason.trim() ? reason.trim().slice(0, 500) : "Cancelled by the customer";
  return changeTravelBooking(companyId, bookingId, { status: "CANCELLED", cancellationReason: why }, actor, {
    byCustomer: true,
    onlyIf: (b) => {
      if (!["PENDING", "CONFIRMED"].includes(b.status)) throw new TravelError("This booking can no longer be cancelled.", 409);
      if (b.startDate && b.startDate <= new Date()) throw new TravelError("This trip has started. Please contact the business.", 409);
      return true;
    },
  });
}
