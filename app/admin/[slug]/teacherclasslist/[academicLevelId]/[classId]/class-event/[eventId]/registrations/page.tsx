import { redirect } from "next/navigation";

/** Event registrations are managed on one screen. */
export default async function Page({ params }: { params: Promise<{ slug: string; eventId: string }> }) {
  const { slug, eventId } = await params;
  redirect(`/admin/${slug}/school-events/${eventId}/registrations`);
}
