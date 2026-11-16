import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
  searchParams: Promise<{ admissionNumber?: string; loginCode?: string }> | { admissionNumber?: string; loginCode?: string };
}

export default async function LegacySchoolStudentRedirect({ params, searchParams }: PageProps) {
  const { slug } = await Promise.resolve(params);
  const query = await Promise.resolve(searchParams);
  const qs = new URLSearchParams();
  if (query?.admissionNumber) qs.set("admissionNumber", query.admissionNumber);
  if (query?.loginCode) qs.set("loginCode", query.loginCode);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  redirect(`/admin/${slug}/student-portal${suffix}`);
}
