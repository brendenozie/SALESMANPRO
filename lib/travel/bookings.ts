/**
 * lib/travel/bookings.ts
 *
 * The only place a travel booking is created, moved, changed or cancelled, whichever screen it came from.
 * Seats, balances, history and the customer's message are written in one transaction.
 */
import { randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { runBalanceTransaction } from "@/lib/payments/ledgerService";
import {
  dayOf, formatDay, holdsSeats, isTravelStatus, mayMove, money, moneyOf, referenceOf, refundToSettle, seatsOf,
  TRAVEL_BOOKING_TYPES, type TravelBookingType, type TravelStatus,
  partyText,
} from "./bookingRules";
import { notifyTravelTeam, queueTravelUpdate, sendSoon, type TravelUpdateEvent } from "./travelNotifications";

type Tx = Prisma.TransactionClient;
export interface Actor {
  id: string;
  name: string;
}
export const SYSTEM: Actor = { id: "system", name: "System" };
/** How long seats are kept while an online payment is awaited. */
export const HOLD_MINUTES = 30;

/** Safe to show to the person who asked. */
export class TravelError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Reruns on a write conflict, which is how two people taking the last seat are told apart. */
export const inTransaction = runBalanceTransaction;

export const TRAVEL_WHERE = { bookingType: { in: [...TRAVEL_BOOKING_TYPES] } };

const history = (booking: { auditLog?: unknown }) => (Array.isArray(booking.auditLog) ? (booking.auditLog as any[]) : []);
export const historyEntry = (actor: Actor, action: string, extra: Record<string, unknown> = {}) => ({
  timestamp: new Date().toISOString(),
  actorId: actor.id,
  actorName: actor.name,
  action,
  ...extra,
});

/** Takes seats on a departure, or refuses. Staff may add people after the public cut-off. */
export async function takeSeats(tx: Tx, input: { companyId: string; departureId: string; seats: number; byStaff?: boolean }) {
  const departure = await tx.tourDeparture.findFirst({ where: { id: input.departureId, companyId: input.companyId } });
  if (!departure) throw new TravelError("That departure was not found.", 404);
  const left = Math.max(0, departure.totalCapacity - departure.bookedSeats);
  if (departure.status === "FULL" || left < input.seats) {
    if (["OPEN", "FULL", "CLOSED"].includes(departure.status)) {
      throw new TravelError(left > 0 ? `Only ${left} ${left === 1 ? "place is" : "places are"} left on this departure.` : "This departure is full.", 409);
    }
  }
  if (departure.status !== "OPEN" && !(input.byStaff && departure.status === "CLOSED")) {
    throw new TravelError("This departure is no longer open for booking.", 409);
  }
  if (!input.byStaff && (departure.departureDate <= new Date() || (departure.cutoffDate && departure.cutoffDate <= new Date()))) {
    throw new TravelError("Booking for this departure has closed.", 409);
  }
  const booked = departure.bookedSeats + input.seats;
  await tx.tourDeparture.update({
    where: { id: departure.id },
    data: { bookedSeats: { increment: input.seats }, ...(booked >= departure.totalCapacity && departure.status === "OPEN" ? { status: "FULL" } : {}) },
  });
  return departure;
}

export async function giveBackSeats(tx: Tx, departureId: string, seats: number) {
  const departure = await tx.tourDeparture.findUnique({ where: { id: departureId } });
  if (!departure) return;
  const booked = Math.max(0, departure.bookedSeats - seats);
  await tx.tourDeparture.update({
    where: { id: departure.id },
    data: { bookedSeats: booked, ...(departure.status === "FULL" && booked < departure.totalCapacity ? { status: "OPEN" } : {}) },
  });
}

export interface NewBooking {
  companyId: string;
  actor: Actor;
  /** WEBSITE follows the public rules. STAFF may override dates and prices. */
  source: "WEBSITE" | "STAFF";
  bookingType?: TravelBookingType;
  title: string;
  description?: string | null;
  tourPackageId?: string | null;
  departureId?: string | null;
  destinationId?: string | null;
  clientId?: string | null;
  consumerId?: string | null;
  assignedToId?: string | null;
  startDate: Date;
  endDate: Date;
  adultsCount: number;
  childrenCount: number;
  travelers?: unknown;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  specialRequests?: string | null;
  notes?: string | null;
  currency: string;
  unitPrice?: number | null;
  totalPrice: number;
  discountAmount?: number;
  supplierCost?: number;
  depositAmount?: number;
  status?: "PENDING" | "CONFIRMED";
  /** An online payment follows, so the seats are kept only for a while. */
  awaitingPayment?: boolean;
  requestId?: string | null;
  /** Runs in the same transaction, for example to use up a promo code. */
  also?: (tx: Tx, bookingId: string) => Promise<unknown>;
}

export async function createTravelBooking(input: NewBooking) {
  const status: TravelStatus = input.status || "PENDING";
  const booking = await inTransaction(async (tx) => {
    let { startDate, endDate } = input;
    if (input.departureId) {
      const departure = await takeSeats(tx, {
        companyId: input.companyId, departureId: input.departureId, seats: seatsOf(input), byStaff: input.source === "STAFF",
      });
      if (input.tourPackageId && departure.tourPackageId !== input.tourPackageId) throw new TravelError("That departure belongs to another package.");
      startDate = departure.departureDate;
      if (departure.returnDate) endDate = departure.returnDate;
    }
    const bookingRef = `TRV-${dayOf(new Date()).replace(/-/g, "")}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const data = {
      companyId: input.companyId,
      bookingRef,
      title: input.title,
      description: input.description || null,
      bookingType: input.bookingType || "TOUR_PACKAGE_BOOKING",
      tourPackageId: input.tourPackageId || null,
      departureId: input.departureId || null,
      destinationId: input.destinationId || null,
      clientId: input.clientId || null,
      consumerId: input.consumerId || null,
      assignedToId: input.assignedToId || null,
      startDate,
      endDate,
      adultsCount: input.adultsCount,
      childrenCount: input.childrenCount,
      travelers: (Array.isArray(input.travelers) && input.travelers.length ? input.travelers : undefined) as any,
      contactName: input.contactName || null,
      contactEmail: input.contactEmail || null,
      contactPhone: input.contactPhone || null,
      specialRequests: input.specialRequests || null,
      notes: input.notes || null,
      currency: input.currency,
      price: input.unitPrice ?? null,
      totalPrice: money(input.totalPrice),
      discountAmount: money(input.discountAmount || 0),
      supplierCost: money(input.supplierCost || 0),
      depositAmount: money(input.depositAmount || 0),
      status,
      amountPaid: 0,
      refundAmount: 0,
      balanceDue: money(input.totalPrice),
      paymentStatus: "UNPAID",
      payments: [],
      paymentRefs: input.requestId ? [`req:${input.requestId}`] : [],
      holdExpiresAt: input.awaitingPayment ? new Date(Date.now() + HOLD_MINUTES * 60_000) : null,
      auditLog: [historyEntry(input.actor, input.source === "WEBSITE" ? "BOOKED_ONLINE" : "BOOKED_BY_STAFF", { toStatus: status })],
    };
    // While a payment is awaited the customer is still on the page. They hear once it is settled.
    const told = input.awaitingPayment ? {} : queueTravelUpdate({ id: "", ...data }, status === "CONFIRMED" ? "CONFIRMED" : "REQUESTED");
    const created = await tx.booking.create({ data: { ...data, ...told } });
    await input.also?.(tx, created.id);
    return created;
  });
  sendSoon(booking.id);
  void notifyTravelTeam({
    companyId: booking.companyId,
    eventType: "ORDER_CREATED",
    title: `New booking: ${booking.title}`,
    message: `${booking.contactName || "A customer"}, ${seatsOf(booking)} travelling${booking.startDate ? ` on ${formatDay(booking.startDate)}` : ""}. ${
      input.awaitingPayment ? "Waiting for their payment." : status === "PENDING" ? "Please confirm it." : "It is confirmed."
    }`,
    bookingId: booking.id,
    key: `travel-new-${booking.id}`,
    userIds: [booking.assignedToId],
    excludeUserId: input.source === "STAFF" ? input.actor.id : null,
  });
  return booking;
}

export interface BookingChange {
  status?: TravelStatus;
  cancellationReason?: string | null;
  departureId?: string | null;
  startDate?: Date;
  endDate?: Date;
  adultsCount?: number;
  childrenCount?: number;
  travelers?: unknown;
  totalPrice?: number;
  assignedToId?: string | null;
  title?: string;
  description?: string | null;
  bookingType?: TravelBookingType;
  tourPackageId?: string | null;
  destinationId?: string | null;
  clientId?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  specialRequests?: string | null;
  notes?: string | null;
}
const PLAIN = ["title", "description", "bookingType", "tourPackageId", "destinationId", "clientId", "contactName", "contactEmail", "contactPhone", "specialRequests", "notes", "travelers"] as const;

export interface ChangeOptions {
  /** Added to the lookup, so staff with their own records only cannot reach others. */
  scope?: Record<string, any>;
  byCustomer?: boolean;
  /** Which message the customer gets instead of the usual one, or none. */
  tell?: TravelUpdateEvent | false;
  note?: string | null;
  /** A last check inside the transaction. Return false to leave the booking as it is. */
  onlyIf?: (current: any) => boolean;
}

/** Changes a booking inside the caller's transaction. */
export async function applyBookingChange(tx: Tx, companyId: string, bookingId: string, change: BookingChange, actor: Actor, options: ChangeOptions = {}) {
  const before = await tx.booking.findFirst({ where: { id: bookingId, companyId, ...TRAVEL_WHERE, ...options.scope } });
  if (!before) throw new TravelError("Booking not found.", 404);
  if (options.onlyIf && !options.onlyIf(before)) return { before, after: before, changed: false };

  const status = change.status ?? (before.status as TravelStatus);
  if (!isTravelStatus(status) || !mayMove(before.status, status)) {
    throw new TravelError(`A ${before.status.toLowerCase().replace("_", " ")} booking cannot become ${String(status).toLowerCase().replace("_", " ")}.`, 409);
  }
  const moved = status !== before.status;
  let startDate = change.startDate ?? before.startDate;
  let endDate = change.endDate ?? before.endDate;
  const departureId = change.departureId === undefined ? before.departureId : change.departureId || null;
  const party = { adultsCount: change.adultsCount ?? before.adultsCount ?? 1, childrenCount: change.childrenCount ?? before.childrenCount ?? 0 };

  if (moved && (status === "COMPLETED" || status === "NO_SHOW") && startDate && dayOf(startDate) > dayOf(new Date())) {
    throw new TravelError("This trip has not started yet.", 409);
  }

  const had = holdsSeats(before.status) && before.departureId ? { id: before.departureId, seats: seatsOf(before) } : null;
  const needs = holdsSeats(status) && departureId ? { id: departureId, seats: seatsOf(party) } : null;
  if (had?.id !== needs?.id || had?.seats !== needs?.seats) {
    // Given back first, so moving within a full departure still finds its own places.
    if (had) await giveBackSeats(tx, had.id, had.seats);
    if (needs) {
      const departure = await takeSeats(tx, { companyId, departureId: needs.id, seats: needs.seats, byStaff: !options.byCustomer });
      const packageId = change.tourPackageId === undefined ? before.tourPackageId : change.tourPackageId;
      if (packageId && departure.tourPackageId !== packageId) throw new TravelError("That departure belongs to another package.");
    }
  }
  if (departureId && departureId !== before.departureId) {
    const departure = await tx.tourDeparture.findFirst({ where: { id: departureId, companyId } });
    if (departure) {
      startDate = departure.departureDate;
      endDate = departure.returnDate ?? endDate;
    }
  }
  if (startDate && endDate && startDate > endDate) throw new TravelError("The trip cannot end before it starts.");

  const totalPrice = change.totalPrice === undefined ? before.totalPrice ?? 0 : money(change.totalPrice);
  if (totalPrice < 0) throw new TravelError("The price cannot be negative.");
  const entries: any[] = [];
  if (moved) entries.push(historyEntry(actor, "STATUS_CHANGED", { fromStatus: before.status, toStatus: status, note: change.cancellationReason || options.note || undefined }));
  const sameDay = (a?: Date | null, b?: Date | null) => (a ? dayOf(a) : "") === (b ? dayOf(b) : "");
  const facts = [
    !sameDay(startDate, before.startDate) || !sameDay(endDate, before.endDate) ? `Dates: ${startDate ? dayOf(startDate) : "none"} to ${endDate ? dayOf(endDate) : "none"}` : "",
    seatsOf(party) !== seatsOf(before) || party.adultsCount !== before.adultsCount ? `Travellers: ${partyText(party.adultsCount, party.childrenCount)}` : "",
    totalPrice !== (before.totalPrice ?? 0) ? `Price: ${totalPrice.toLocaleString("en-US")}` : "",
  ].filter(Boolean);
  if (facts.length) entries.push(historyEntry(actor, "DETAILS_CHANGED", { note: facts.join(". ") }));
  const reassigned = change.assignedToId !== undefined && (change.assignedToId || null) !== before.assignedToId;
  if (reassigned) entries.push(historyEntry(actor, "ASSIGNED", { assignedToId: change.assignedToId || null }));

  const plain = Object.fromEntries(PLAIN.filter((k) => change[k] !== undefined).map((k) => [k, change[k] === "" ? null : change[k]]));
  const data: Record<string, any> = {
    ...plain,
    ...party,
    status,
    startDate,
    endDate,
    departureId,
    totalPrice,
    ...moneyOf({ ...before, status, totalPrice }),
    ...(reassigned ? { assignedToId: change.assignedToId || null } : {}),
    ...(moved ? { holdExpiresAt: null } : {}),
    ...(moved && status === "CANCELLED" ? { cancelledAt: new Date(), cancellationReason: change.cancellationReason || null } : {}),
    ...(moved && before.status === "CANCELLED" ? { cancelledAt: null, cancellationReason: null } : {}),
    ...(entries.length ? { auditLog: [...history(before), ...entries] } : {}),
  };
  const usual: TravelUpdateEvent | null = !moved
    ? facts.length && holdsSeats(status) ? "CHANGED" : null
    : status === "CONFIRMED" && (before.status === "PENDING" || before.status === "CANCELLED") ? "CONFIRMED"
      : status === "CANCELLED" ? "CANCELLED"
        : status === "COMPLETED" ? "FEEDBACK" : null;
  const event = options.tell === undefined ? usual : options.tell || null;
  const told = event ? queueTravelUpdate({ ...before, ...data } as any, event, event === "CANCELLED" ? change.cancellationReason : options.note) : {};
  const after = await tx.booking.update({ where: { id: before.id }, data: { ...data, ...told } as any });
  return { before, after, changed: true };
}

type Changed = Awaited<ReturnType<typeof applyBookingChange>>;

/** Sends messages and tells staff, once the change is saved. */
export function announceBookingChange({ before, after, changed }: Changed, actor: Actor) {
  if (!changed) return;
  sendSoon(after.id);
  const what = `${after.title} (${referenceOf(after)})`;
  const who = after.contactName || "a customer";
  const when = after.startDate ? ` on ${formatDay(after.startDate)}` : "";
  const stamp = after.updatedAt.getTime();
  if (after.assignedToId && after.assignedToId !== before.assignedToId) {
    void notifyTravelTeam({
      companyId: after.companyId, eventType: "TASK_ASSIGNED", only: true, userIds: [after.assignedToId], excludeUserId: actor.id, bookingId: after.id,
      title: `A booking for you: ${after.title}`, message: `${who}, ${seatsOf(after)} travelling${when}. ${referenceOf(after)}`, key: `travel-assigned-${after.id}-${after.assignedToId}-${stamp}`,
    });
  }
  if (after.status !== before.status) {
    const owed = refundToSettle(after);
    void notifyTravelTeam({
      companyId: after.companyId, bookingId: after.id, excludeUserId: actor.id, userIds: [after.assignedToId],
      eventType: after.status === "CANCELLED" ? "ORDER_CANCELLED" : after.status === "COMPLETED" ? "ORDER_FULFILLED" : "ORDER_UPDATED",
      severity: owed > 0 ? "WARNING" : "INFO",
      title: `${after.status === "NO_SHOW" ? "No-show" : after.status.charAt(0) + after.status.slice(1).toLowerCase()}: ${what}`,
      message: `${who}${when}. By ${actor.name}.${after.cancellationReason ? ` ${after.cancellationReason}.` : ""}${owed > 0 ? ` ${after.currency} ${owed.toLocaleString("en-US")} was paid. Decide on the refund.` : ""}`,
      key: `travel-status-${after.id}-${after.status}-${stamp}`,
    });
  } else if (after.assignedToId && after.assignedToId === before.assignedToId && (seatsOf(after) !== seatsOf(before) || after.startDate?.getTime() !== before.startDate?.getTime())) {
    void notifyTravelTeam({
      companyId: after.companyId, only: true, userIds: [after.assignedToId], excludeUserId: actor.id, bookingId: after.id,
      title: `Changed: ${what}`, message: `Now ${seatsOf(after)} travelling${when}.`, key: `travel-changed-${after.id}-${stamp}`,
    });
  }
}

export async function changeTravelBooking(companyId: string, bookingId: string, change: BookingChange, actor: Actor, options: ChangeOptions = {}) {
  const result = await inTransaction((tx) => applyBookingChange(tx, companyId, bookingId, change, actor, options));
  announceBookingChange(result, actor);
  return result.after;
}

/** Writes to the customer, and keeps the message with the booking. */
export async function messageCustomer(companyId: string, bookingId: string, text: string, actor: Actor, scope: Record<string, any> = {}) {
  const after = await inTransaction(async (tx) => {
    const booking = await tx.booking.findFirst({ where: { id: bookingId, companyId, ...TRAVEL_WHERE, ...scope } });
    if (!booking) throw new TravelError("Booking not found.", 404);
    return tx.booking.update({
      where: { id: booking.id },
      data: { ...queueTravelUpdate(booking, "STORE_MESSAGE", text), auditLog: [...history(booking), historyEntry(actor, "MESSAGE_TO_CUSTOMER", { note: text })] },
    });
  });
  sendSoon(after.id);
  return after;
}

/** A question or change request from the customer. It stays with the booking and reaches the people who can act on it. */
export async function messageFromCustomer(companyId: string, bookingId: string, text: string, name: string) {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, companyId, ...TRAVEL_WHERE },
    select: { id: true, title: true, bookingRef: true, contactName: true, assignedToId: true, auditLog: true, departure: { select: { guideId: true } } },
  });
  if (!booking) throw new TravelError("Booking not found.", 404);
  const actor = { id: "customer", name: name || booking.contactName || "Customer" };
  await prisma.booking.update({ where: { id: booking.id }, data: { auditLog: [...history(booking), historyEntry(actor, "MESSAGE_FROM_CUSTOMER", { note: text })] } });
  await notifyTravelTeam({
    companyId, bookingId, eventType: "CUSTOMER_MESSAGE", severity: "WARNING", userIds: [booking.assignedToId],
    title: `${actor.name} wrote about ${booking.title} (${referenceOf(booking)})`, message: text, key: `travel-customer-message-${booking.id}-${Date.now()}`,
  });
}

/** A problem reported by staff. It goes on the store's task board and to its managers. */
export async function reportTravelIssue(input: { companyId: string; bookingId?: string; departureId?: string; about: string; dueDate?: Date | null; text: string; urgent?: boolean; actor: Actor }) {
  const task = await prisma.task.create({
    data: {
      kind: "ISSUE", taskName: `${input.about}: ${input.text}`.slice(0, 140), description: input.text, dueDate: input.dueDate || new Date(), dueTime: "",
      priority: input.urgent ? "HIGH" : "MEDIUM", companyId: input.companyId, createdById: input.actor.id,
    },
    select: { id: true },
  });
  if (input.bookingId) {
    const booking = await prisma.booking.findUnique({ where: { id: input.bookingId }, select: { auditLog: true } });
    await prisma.booking.update({ where: { id: input.bookingId }, data: { auditLog: [...history(booking || {}), historyEntry(input.actor, "PROBLEM_REPORTED", { note: input.text })] } });
  }
  await notifyTravelTeam({
    companyId: input.companyId, bookingId: input.bookingId, departureId: input.departureId, excludeUserId: input.actor.id,
    severity: input.urgent ? "CRITICAL" : "WARNING", title: `${input.urgent ? "Urgent: " : "Problem: "}${input.about}`,
    message: `${input.actor.name}: ${input.text}`, key: `travel-issue-${task.id}`,
  });
  return task;
}

/** Cron: gives back the seats of online bookings whose payment never came. */
export async function expireTravelHolds(limit = 200) {
  const due = await prisma.booking.findMany({
    where: { status: "PENDING", holdExpiresAt: { lte: new Date() }, ...TRAVEL_WHERE },
    select: { id: true, companyId: true },
    take: limit,
  });
  let expired = 0;
  for (const { id, companyId } of due) {
    const result = await inTransaction((tx) =>
      applyBookingChange(tx, companyId, id, { status: "CANCELLED", cancellationReason: HOLD_EXPIRED }, SYSTEM, {
        tell: "HOLD_EXPIRED",
        // Paid in the meantime.
        onlyIf: (b) => b.status === "PENDING" && b.holdExpiresAt && b.holdExpiresAt <= new Date() && !(b.amountPaid > 0),
      }),
    ).catch((err) => {
      console.error("[TRAVEL_HOLD]", id, err?.message);
      return null;
    });
    if (!result?.changed) continue;
    expired++;
    sendSoon(id);
  }
  return { expired };
}
export const HOLD_EXPIRED = "No payment was received in time";
