import { redirect } from "next/navigation";

/** Tickets are sent by message, so there is nothing to ship. Kept for old links. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  redirect(`/site/${(await params).slug}/events/helpcenter`);
}
