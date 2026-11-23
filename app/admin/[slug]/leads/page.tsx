import { redirect } from "next/navigation";

interface LegacyLeadsPageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Redirects legacy `/admin/[slug]/leads` (previously a static mock page)
 * to the canonical, database-backed CRM at `/admin/[slug]/salesleads`.
 */
export default async function LegacyLeadsRedirectPage({ params }: LegacyLeadsPageProps) {
  const { slug } = await params;
  redirect(`/admin/${slug}/salesleads`);
}
