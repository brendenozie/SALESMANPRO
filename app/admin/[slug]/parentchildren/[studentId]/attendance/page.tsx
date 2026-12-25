import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { childOfVisitor } from "@/lib/school/childClasses";
import { registerSummary } from "@/lib/school/portalData";
import AttendanceClient from "./AttendanceClient";

export const dynamic = "force-dynamic";

export default async function StudentAttendancePage({ params }: { params: Promise<{ slug: string; studentId: string }> }) {
  const { slug, studentId } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "parentchildren/[studentId]/attendance");
  const child = await childOfVisitor((await getAuthSession())?.user, company.id, studentId);
  if (!child) notFound();

  const register = await registerSummary(child.id, company.id);
  return <AttendanceClient adminSlug={company.slug || slug} studentName={`${child.firstName} ${child.lastName}`.trim()} register={register} />;
}
