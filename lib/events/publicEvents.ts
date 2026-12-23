/**
 * lib/events/publicEvents.ts
 *
 * What customers may see and buy. Every public page and API uses these rules, so an event cannot be
 * hidden in one place and visible in another.
 */

const PUBLIC_STATUSES = ["SCHEDULED", "POSTPONED", "COMPLETED", "CANCELLED"] as const;

/** What the home page needs. A new field on Event stays private until it is added here. */
export const PUBLIC_EVENT_SELECT = {
  id: true, title: true, summary: true, description: true, startDateTime: true, endDateTime: true, location: true,
  imageUrl: true, videoUrl: true, eventType: true, eventStatus: true, category: true, productCategoryId: true,
  isRegistrationRequired: true, maxCapacity: true, isPaid: true, price: true, companyId: true, createdAt: true, updatedAt: true,
  tickets: {
    where: { isActive: true, isVisible: true },
    select: { id: true, name: true, price: true, currency: true, quantityTotal: true, quantitySold: true, salesStartDate: true, salesEndDate: true },
    orderBy: { price: "asc" as const },
  },
} as const;

/** Drafts and events for staff or a school group are never public. */
export function publicEventWhere(companyId: string) {
  return { companyId, audience: "ALL" as const, eventStatus: { in: [...PUBLIC_STATUSES] } };
}

/** Events a customer can still attend. */
export function upcomingEventWhere(companyId: string, now = new Date()) {
  return {
    companyId,
    audience: "ALL" as const,
    eventStatus: { in: ["SCHEDULED" as const, "POSTPONED" as const] },
    AND: [{ OR: [{ endDateTime: { gte: now } }, { startDateTime: { gte: startOfDay(now) } }] }],
  };
}

function startOfDay(date: Date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

/** An event without an end time is over at the end of the day it starts. */
export function isEventOver(event: { startDateTime: Date | string; endDateTime?: Date | string | null }, now = new Date()) {
  if (event.endDateTime) return new Date(event.endDateTime) < now;
  return new Date(event.startDateTime) < startOfDay(now);
}

/** Why tickets cannot be bought for this event, or null when they can. */
export function salesProblem(
  event: { eventStatus: string; startDateTime: Date | string; endDateTime?: Date | string | null },
  now = new Date(),
): string | null {
  if (event.eventStatus === "CANCELLED") return "This event has been cancelled.";
  if (event.eventStatus === "COMPLETED" || isEventOver(event, now)) return "This event has ended.";
  if (event.eventStatus === "DRAFT") return "This event is not on sale.";
  return null;
}

export type TicketState = "ON_SALE" | "SOLD_OUT" | "NOT_STARTED" | "ENDED";

export function ticketState(
  ticket: { quantityTotal: number; quantitySold: number; salesStartDate?: Date | string | null; salesEndDate?: Date | string | null },
  now = new Date(),
): TicketState {
  if (ticket.salesStartDate && now < new Date(ticket.salesStartDate)) return "NOT_STARTED";
  if (ticket.salesEndDate && now > new Date(ticket.salesEndDate)) return "ENDED";
  return ticket.quantityTotal - ticket.quantitySold > 0 ? "ON_SALE" : "SOLD_OUT";
}

/** The joining link is part of what a ticket buys, so only `isOnline` leaves the server. */
export function toPublicEvent<T extends { onlineMeetingLink?: string | null }>(event: T) {
  const { onlineMeetingLink, ...rest } = event;
  return { ...rest, isOnline: Boolean(onlineMeetingLink) };
}
