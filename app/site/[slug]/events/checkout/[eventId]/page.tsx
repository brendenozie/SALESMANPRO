import Link from "next/link";
import prisma from "@/server/db/prismadb";
import { loadStore } from "@/lib/loadStore";
import { extractListingId } from "@/lib/ghuba-slug";
import { publicEventWhere, salesProblem, ticketState } from "@/lib/events/publicEvents";
import { ticketPaymentMethods } from "@/lib/events/ticketPayment";
import EventCheckoutClient from "./EventCheckoutClient";

interface PageProps {
  params: Promise<{ slug: string; eventId: string }>;
}

export const dynamic = "force-dynamic";

export default async function EventCheckoutPage({ params }: PageProps) {
  const { slug, eventId } = await params;
  const id = extractListingId(eventId);
  const { raw } = await loadStore(slug);
  const event = raw?.id && /^[0-9a-f]{24}$/i.test(id)
    ? await prisma.event.findFirst({
        where: { id, ...publicEventWhere(raw.id) },
        select: {
          id: true, title: true, startDateTime: true, endDateTime: true, location: true, eventStatus: true, terms: true, refundPolicy: true,
          tickets: { where: { isActive: true, isVisible: true }, orderBy: { price: "asc" } },
        },
      })
    : null;
  const now = new Date();
  const left = (t: { quantityTotal: number; quantitySold: number }) => t.quantityTotal - t.quantitySold;
  const tickets = (event?.tickets ?? []).filter((t) => ticketState(t, now) === "ON_SALE" && left(t) >= t.minPerOrder);
  const problem = !event ? "We could not find this event." : salesProblem(event, now) || (tickets.length === 0 ? "No tickets are on sale for this event right now." : null);

  if (!event || problem) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <h1 className="text-2xl font-bold">{problem}</h1>
        <Link href={`/site/${slug}/events/products`} className="font-semibold underline underline-offset-4">See other events</Link>
      </main>
    );
  }

  const store = await prisma.company.findUnique({ where: { id: raw.id }, select: { PaymentSettings: true } });
  return (
    <EventCheckoutClient
      slug={slug}
      event={{
        id: event.id,
        title: event.title,
        startDateTime: event.startDateTime.toISOString(),
        endDateTime: event.endDateTime?.toISOString() || null,
        location: event.location,
        terms: event.terms,
        refundPolicy: event.refundPolicy,
      }}
      tickets={tickets.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        price: t.price,
        currency: t.currency,
        left: left(t),
        min: Math.max(1, t.minPerOrder),
        max: Math.min(t.maxPerOrder || 20, left(t)),
      }))}
      paymentMethods={ticketPaymentMethods(store?.PaymentSettings).map(({ id, label }) => ({ id, label }))}
    />
  );
}
