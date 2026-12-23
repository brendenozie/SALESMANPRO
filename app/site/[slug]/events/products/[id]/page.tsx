import React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { extractListingId } from "@/lib/ghuba-slug";
import { publicEventWhere, PUBLIC_EVENT_SELECT, salesProblem, ticketState, toPublicEvent, upcomingEventWhere } from "@/lib/events/publicEvents";
import { toEventCard } from "@/lib/events/eventCard";
import EventDetailClient, { type EventDetail } from "./EventDetailClient";

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

export const dynamic = "force-dynamic";

async function load(params: PageProps["params"]) {
  const { slug, id } = await params;
  const company = await findCompanyCached(slug, "lean");
  const eventId = extractListingId(id);
  if (!company || !/^[0-9a-f]{24}$/i.test(eventId)) return null;
  const event = await prisma.event.findFirst({
    where: { id: eventId, ...publicEventWhere(company.id) },
    include: {
      tickets: { where: { isActive: true, isVisible: true }, orderBy: { price: "asc" } },
      organizer: { select: { name: true } },
    },
  });
  return event ? { slug, company, event } : null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const found = await load(params);
  if (!found) return { title: "Event" };
  const { event, company } = found;
  const description = event.summary || event.description?.slice(0, 160) || undefined;
  return {
    title: `${event.title} | ${company.name}`,
    description,
    openGraph: { title: event.title, description, images: event.imageUrl ? [event.imageUrl] : undefined },
  };
}

export default async function EventDetailPage({ params }: PageProps) {
  const found = await load(params);
  if (!found) notFound();
  const { slug, company } = found;
  const { tickets, organizer, ...event } = found.event;
  const now = new Date();

  const related = await prisma.event.findMany({
    where: { ...upcomingEventWhere(company.id, now), id: { not: event.id } },
    select: PUBLIC_EVENT_SELECT,
    orderBy: { startDateTime: "asc" },
    take: 3,
  });

  const detail = {
    ...toPublicEvent(event),
    problem: salesProblem(event, now),
    organizerName: event.contactPerson || organizer?.name || company.name,
    schedule: Array.isArray(event.schedule) ? event.schedule : [],
    tickets: tickets.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      price: t.price,
      originalPrice: t.originalPrice,
      currency: t.currency,
      perks: t.perks,
      left: Math.max(0, t.quantityTotal - t.quantitySold),
      state: ticketState(t, now),
      salesStartDate: t.salesStartDate,
    })),
  };

  return (
    <EventDetailClient
      slug={slug}
      event={JSON.parse(JSON.stringify(detail)) as EventDetail}
      related={related.map((e) => toEventCard(e, now))}
      store={{ name: company.name, phone: (company as any).contactPhone || null, primaryColor: (company as any).themeSettings?.primaryColor || "#6366f1" }}
    />
  );
}
