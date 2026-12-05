import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Legacy /schedule route reconciled to the live Calendar & Bookings command view.
 */
export default async function ScheduleRedirectPage({ params }: PageProps) {
  const { slug } = await params;
  redirect(`/admin/${slug}/calendar`);
}
