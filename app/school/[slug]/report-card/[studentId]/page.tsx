import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ slug: string; studentId: string }> | { slug: string; studentId: string };
  searchParams: Promise<{ academicYear?: string; term?: string }> | { academicYear?: string; term?: string };
}

export default async function LegacyReportCardRedirect({ params, searchParams }: PageProps) {
  const { slug, studentId } = await Promise.resolve(params);
  const query = await Promise.resolve(searchParams);
  const qs = new URLSearchParams();
  if (query?.academicYear) qs.set("academicYear", query.academicYear);
  if (query?.term) qs.set("term", query.term);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  redirect(`/admin/${slug}/report-card/${studentId}${suffix}`);
}
