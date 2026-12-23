import type { Prisma } from "@prisma/client";
import { isEventOver, ticketState, type PUBLIC_EVENT_SELECT } from "@/lib/events/publicEvents";

type Row = Prisma.EventGetPayload<{ select: typeof PUBLIC_EVENT_SELECT }>;

export type EventCardStatus = "CANCELLED" | "ENDED" | "POSTPONED" | "LIVE" | "UPCOMING";

/** What an event card shows. */
export function toEventCard(event: Row, now = new Date()) {
  const over = isEventOver(event, now);
  const tiers = event.tickets.map((t) => ({ ...t, state: ticketState(t, now) }));
  const onSale = tiers.filter((t) => t.state === "ON_SALE");
  const left = onSale.reduce((sum, t) => sum + t.quantityTotal - t.quantitySold, 0);
  const cheapest = (onSale.length > 0 ? onSale : tiers)[0];
  const status: EventCardStatus =
    event.eventStatus === "CANCELLED" ? "CANCELLED"
    : event.eventStatus === "COMPLETED" || over ? "ENDED"
    : event.eventStatus === "POSTPONED" ? "POSTPONED"
    : new Date(event.startDateTime) <= now ? "LIVE"
    : "UPCOMING";
  return {
    id: event.id,
    name: event.title,
    title: event.title,
    summary: event.summary || "",
    images: event.imageUrl ? [event.imageUrl] : [],
    imageUrl: event.imageUrl,
    date: new Date(event.startDateTime).toISOString(),
    endDate: event.endDateTime ? new Date(event.endDateTime).toISOString() : null,
    location: event.location || "Online",
    category: event.category || (event.eventType === "GENERAL" ? "" : event.eventType),
    status,
    price: cheapest?.price ?? event.price ?? 0,
    currency: cheapest?.currency || "KES",
    hasTickets: tiers.length > 0,
    ticketsAvailable: left,
    isSoldOut: tiers.length > 0 && tiers.every((t) => t.state === "SOLD_OUT"),
  };
}
export type EventCardData = ReturnType<typeof toEventCard>;
