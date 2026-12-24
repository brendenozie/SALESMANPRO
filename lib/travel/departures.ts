/**
 * lib/travel/departures.ts
 *
 * Changes to a scheduled departure reach everyone booked on it: a new date moves their bookings, cancelling
 * it cancels them, and finishing it completes them.
 */
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { dayOf, formatDay, type DepartureStatus } from "./bookingRules";
import { announceBookingChange, applyBookingChange, inTransaction, TravelError, TRAVEL_WHERE, type Actor } from "./bookings";
import { notifyTravelTeam, queueTravelUpdate, sendSoon } from "./travelNotifications";

export interface DepartureChange {
  departureDate?: Date;
  returnDate?: Date | null;
  cutoffDate?: Date | null;
  totalCapacity?: number;
  priceOverride?: number | null;
  status?: DepartureStatus;
  guideId?: string | null;
  guideName?: string | null;
  notes?: string | null;
  reason?: string | null;
  /** Told to everyone booked, for example a new meeting point. */
  messageToTravellers?: string | null;
}

const NEXT: Record<string, DepartureStatus[]> = {
  OPEN: ["CLOSED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "FULL"],
  FULL: ["OPEN", "CLOSED", "IN_PROGRESS", "COMPLETED", "CANCELLED"],
  CLOSED: ["OPEN", "FULL", "IN_PROGRESS", "COMPLETED", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CLOSED"],
  COMPLETED: ["IN_PROGRESS"],
  CANCELLED: [],
};

export async function changeDeparture(companyId: string, id: string, change: DepartureChange, actor: Actor, scope: Record<string, any> = {}) {
  const before = await prisma.tourDeparture.findFirst({ where: { id, companyId, ...scope }, include: { tourPackage: { select: { name: true } } } });
  if (!before) throw new TravelError("Departure not found.", 404);
  const name = before.tourPackage?.name || "Trip";
  let status = (change.status ?? before.status) as DepartureStatus;
  if (status !== before.status && !NEXT[before.status]?.includes(status)) {
    throw new TravelError(before.status === "CANCELLED" ? "A cancelled departure cannot be reopened. Add a new one." : "The departure cannot be changed that way.", 409);
  }
  const departureDate = change.departureDate ?? before.departureDate;
  const returnDate = change.returnDate === undefined ? before.returnDate : change.returnDate;
  if (returnDate && returnDate < departureDate) throw new TravelError("The return date cannot be before the departure date.");
  if ((status === "IN_PROGRESS" || status === "COMPLETED") && status !== before.status && dayOf(departureDate) > dayOf(new Date())) {
    throw new TravelError("This departure has not left yet.", 409);
  }
  const moved = dayOf(departureDate) !== dayOf(before.departureDate) || (returnDate ? dayOf(returnDate) : "") !== (before.returnDate ? dayOf(before.returnDate) : "");
  if (moved && !["OPEN", "FULL", "CLOSED"].includes(before.status)) throw new TravelError("The dates of a trip that has left or was cancelled cannot change.", 409);

  await inTransaction(async (tx) => {
    const now = await tx.tourDeparture.findUniqueOrThrow({ where: { id } });
    const capacity = change.totalCapacity ?? now.totalCapacity;
    if (capacity < now.bookedSeats) throw new TravelError(`${now.bookedSeats} places are already booked, so the capacity cannot be lower.`, 409);
    if (status === "OPEN" && capacity <= now.bookedSeats) status = "FULL";
    if (status === "FULL" && capacity > now.bookedSeats) status = "OPEN";
    await tx.tourDeparture.update({
      where: { id },
      data: {
        departureDate, returnDate, totalCapacity: capacity, status,
        ...(change.cutoffDate !== undefined ? { cutoffDate: change.cutoffDate } : {}),
        ...(change.priceOverride !== undefined ? { priceOverride: change.priceOverride } : {}),
        ...(change.guideId !== undefined ? { guideId: change.guideId || null } : {}),
        ...(change.guideName !== undefined ? { guideName: change.guideName || null } : {}),
        ...(change.notes !== undefined ? { notes: change.notes || null } : {}),
      },
    });
  });

  // One booking at a time, each in its own transaction, so a long list never times out half way unseen.
  const finished = status === "COMPLETED" && before.status !== "COMPLETED";
  const cancelled = status === "CANCELLED" && before.status !== "CANCELLED";
  const affected = moved || finished || cancelled || change.messageToTravellers
    ? await prisma.booking.findMany({ where: { companyId, departureId: id, status: { in: ["PENDING", "CONFIRMED"] }, ...TRAVEL_WHERE }, select: { id: true, status: true } })
    : [];
  let failed = 0;
  for (const booking of affected) {
    if (finished && booking.status !== "CONFIRMED") continue;
    try {
      const result = await inTransaction(async (tx) => {
        if (cancelled) return applyBookingChange(tx, companyId, booking.id, { status: "CANCELLED", cancellationReason: change.reason || "This departure will not run" }, actor);
        if (finished) return applyBookingChange(tx, companyId, booking.id, { status: "COMPLETED" }, actor);
        if (moved) return applyBookingChange(tx, companyId, booking.id, { startDate: departureDate, endDate: returnDate ?? undefined }, actor, { note: change.messageToTravellers });
        const current = await tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
        const after = await tx.booking.update({ where: { id: booking.id }, data: queueTravelUpdate(current, "TRIP_UPDATED", change.messageToTravellers) });
        return { before: current, after, changed: true };
      });
      // The team hears about the departure once, not once for each booking on it.
      if (cancelled) announceBookingChange(result, actor);
      else sendSoon(booking.id);
    } catch (err: any) {
      failed++;
      console.error("[TRAVEL_DEPARTURE_BOOKING]", booking.id, err?.message);
    }
  }

  const after = await prisma.tourDeparture.findUniqueOrThrow({ where: { id }, include: { tourPackage: { select: { id: true, name: true, price: true, currency: true } } } });
  const stamp = after.updatedAt.getTime();
  const when = formatDay(after.departureDate);
  if (after.guideId && after.guideId !== before.guideId) {
    void notifyTravelTeam({
      companyId, departureId: id, eventType: "TASK_ASSIGNED", only: true, userIds: [after.guideId], excludeUserId: actor.id,
      title: `You are leading ${name}`, message: `${when}, ${after.bookedSeats} booked.${after.notes ? ` ${after.notes}` : ""}`, key: `travel-guide-${id}-${after.guideId}-${stamp}`,
    });
  }
  if (after.status !== before.status || moved) {
    const words: Record<string, string> = { IN_PROGRESS: "has left", COMPLETED: "is finished", CANCELLED: "was cancelled", OPEN: "is open", FULL: "is full", CLOSED: "is closed for booking" };
    void notifyTravelTeam({
      companyId, departureId: id, userIds: [after.guideId], excludeUserId: actor.id, severity: cancelled ? "WARNING" : "INFO",
      title: `${name} ${moved && after.status === before.status ? "has new dates" : words[after.status]}`,
      message: `${when}, ${after.bookedSeats} booked. By ${actor.name}.`, key: `travel-departure-${id}-${after.status}-${stamp}`,
    });
  }
  return { departure: after, bookingsChanged: affected.length - failed, bookingsFailed: failed };
}

const day = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date").transform((v) => new Date(v));
const optionalDay = z.preprocess((v) => (v === "" ? null : v), day.nullish());
export const departureFields = z.object({
  departureDate: day,
  returnDate: optionalDay,
  cutoffDate: optionalDay,
  totalCapacity: z.coerce.number().int().min(1, "The capacity must be at least 1").max(100_000),
  priceOverride: z.preprocess((v) => (v === "" ? null : v), z.union([z.null(), z.coerce.number().min(0)]).optional()),
  guideId: z.union([z.string().regex(/^[0-9a-fA-F]{24}$/), z.literal("")]).nullish(),
  guideName: z.string().trim().max(150).nullish(),
  notes: z.string().trim().max(3000).nullish(),
  reason: z.string().trim().max(500).nullish(),
  messageToTravellers: z.string().trim().max(2000).nullish(),
}).partial();
