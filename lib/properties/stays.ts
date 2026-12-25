/**
 * lib/properties/stays.ts
 *
 * Which bookings hold the dates of a short stay: confirmed ones, and unpaid ones for half an hour.
 */
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { bookingMatchesVariant, type PropertyVariant } from "./variantBooking";

export const STAY_HOLD_MS = 30 * 60 * 1000;

/** `notes` on a stay is its details as JSON. */
export function stayDetails(booking: { notes?: string | null }): Record<string, any> {
  try {
    return JSON.parse(booking.notes || "{}") || {};
  } catch {
    return {};
  }
}

export async function heldStays(db: Prisma.TransactionClient | typeof prisma, companyId: string, propertyId: string, variant: PropertyVariant | null, exceptId?: string) {
  const bookings = await db.booking.findMany({
    where: {
      companyId, bookingType: "ACCOMMODATION_BOOKING", ...(exceptId ? { id: { not: exceptId } } : {}),
      OR: [{ notes: { contains: propertyId } }, { description: { contains: propertyId } }],
      AND: [{ OR: [{ status: "CONFIRMED" }, { status: "PENDING", createdAt: { gte: new Date(Date.now() - STAY_HOLD_MS) } }] }],
      endDate: { gt: new Date(Date.now() - 86_400_000) },
    },
    select: { id: true, startDate: true, endDate: true, status: true, notes: true },
    take: 1000,
  });
  return bookings.filter((b) => b.startDate && b.endDate && bookingMatchesVariant(b, variant)) as (typeof bookings[number] & { startDate: Date; endDate: Date })[];
}

export const overlaps = (a: { startDate: Date; endDate: Date }, start: Date, end: Date) => start < a.endDate && end > a.startDate;
