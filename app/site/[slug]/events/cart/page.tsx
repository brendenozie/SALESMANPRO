import { redirect } from "next/navigation";

/** Tickets are bought straight from an event, so there is no cart to show. Kept for old links. */
export default async function EventsCartPage({ params }: { params: Promise<{ slug: string }> }) {
  redirect(`/site/${(await params).slug}/events/products`);
}
