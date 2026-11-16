import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
  searchParams: Promise<{ phone?: string; loginCode?: string }> | { phone?: string; loginCode?: string };
}

export default async function LegacySchoolParentRedirect({ params, searchParams }: PageProps) {
  const { slug } = await Promise.resolve(params);
  const query = await Promise.resolve(searchParams);
  const qs = new URLSearchParams();
  if (query?.phone) qs.set("phone", query.phone);
  if (query?.loginCode) qs.set("loginCode", query.loginCode);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  redirect(`/admin/${slug}/parent-portal${suffix}`);
}
