import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ slug: string; className: string }> | { slug: string; className: string };
  searchParams: Promise<{ academicYear?: string; term?: string }> | { academicYear?: string; term?: string };
}

export default async function LegacyClassReportCardRedirect({ params, searchParams }: PageProps) {
  const { slug, className } = await Promise.resolve(params);
  const query = await Promise.resolve(searchParams);
  const qs = new URLSearchParams();
  if (query?.academicYear) qs.set("academicYear", query.academicYear);
  if (query?.term) qs.set("term", query.term);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  redirect(`/admin/${slug}/report-card/class/${className}${suffix}`);
}
