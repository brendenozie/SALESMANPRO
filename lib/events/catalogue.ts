/**
 * lib/events/catalogue.ts
 *
 * The store's public list of events. Read fresh, not from the cache: ticket numbers and cancellations
 * must be right when a customer looks.
 */
import prisma from "@/server/db/prismadb";
import type { Prisma } from "@prisma/client";
import { toEventCard } from "@/lib/events/eventCard";
import { publicEventWhere, PUBLIC_EVENT_SELECT } from "@/lib/events/publicEvents";

export interface EventFilters {
  search?: string;
  category?: string;
  location?: string;
  status?: string; // upcoming (default) | live | past | all
  dateRange?: string; // this-week | this-month
  sort?: string; // date-asc (default) | date-desc | price-asc | price-desc
  free?: boolean;
  page?: number;
}

export const EVENTS_PER_PAGE = 12;

export async function listPublicEvents(companyId: string, filters: EventFilters) {
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const and: Prisma.EventWhereInput[] = [];
  const status = filters.status || "upcoming";

  const notOver: Prisma.EventWhereInput = { OR: [{ endDateTime: { gte: now } }, { startDateTime: { gte: today } }] };
  if (status === "upcoming") and.push(notOver, { eventStatus: { in: ["SCHEDULED", "POSTPONED", "CANCELLED"] } });
  if (status === "live") and.push({ startDateTime: { lte: now }, eventStatus: "SCHEDULED" }, notOver);
  if (status === "past") and.push({ OR: [{ eventStatus: "COMPLETED" }, { startDateTime: { lt: today }, NOT: { endDateTime: { gte: now } } }] });

  if (filters.dateRange === "this-week" || filters.dateRange === "this-month") {
    const until = new Date(today.getTime() + (filters.dateRange === "this-week" ? 7 : 30) * 86400_000);
    and.push({ startDateTime: { gte: today, lte: until } });
  }
  const has = (text: string) => ({ contains: text, mode: "insensitive" as const });
  if (filters.search) and.push({ OR: [{ title: has(filters.search) }, { summary: has(filters.search) }, { location: has(filters.search) }] });
  if (filters.location) and.push({ location: has(filters.location) });
  if (filters.category && /^[0-9a-f]{24}$/i.test(filters.category)) {
    // Links name the store's own category; events point at the shared one behind it.
    const category = await prisma.storeCategory.findFirst({
      where: { companyId, OR: [{ id: filters.category }, { categoryId: filters.category }] },
      select: { categoryId: true, displayName: true },
    });
    and.push({
      OR: [
        { productCategoryId: category?.categoryId || filters.category },
        ...(category?.displayName ? [{ category: { equals: category.displayName, mode: "insensitive" as const } }] : []),
      ],
    });
  }

  // Prices live on the ticket types, so price order and "free" are worked out after loading.
  const rows = await prisma.event.findMany({
    where: { ...publicEventWhere(companyId), AND: and },
    select: PUBLIC_EVENT_SELECT,
    orderBy: { startDateTime: status === "past" || filters.sort === "date-desc" ? "desc" : "asc" },
    take: 500,
  });
  let cards = rows.map((e) => toEventCard(e, now));
  if (filters.free) cards = cards.filter((c) => c.price === 0);
  if (filters.sort === "price-asc") cards.sort((a, b) => a.price - b.price);
  if (filters.sort === "price-desc") cards.sort((a, b) => b.price - a.price);

  const pages = Math.max(1, Math.ceil(cards.length / EVENTS_PER_PAGE));
  const page = Math.min(Math.max(1, filters.page || 1), pages);
  return { events: cards.slice((page - 1) * EVENTS_PER_PAGE, page * EVENTS_PER_PAGE), total: cards.length, page, pages };
}
