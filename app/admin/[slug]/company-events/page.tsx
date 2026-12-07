import { redirect } from "next/navigation";

interface CompanyEventsRedirectProps {
  params: Promise<{ slug: string }>;
}

export default async function CompanyEventsRedirectPage({
  params,
}: CompanyEventsRedirectProps) {
  const { slug } = await params;
  redirect(`/admin/${slug}/manage-events`);
}
