import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { childOfVisitor, getChildClasses } from "@/lib/school/childClasses";
import ScheduleClient from "./ScheduleClient";

export const dynamic = "force-dynamic";

export default async function StudentSchedulePage({ params }: { params: Promise<{ slug: string; studentId: string }> }) {
  const { slug, studentId } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "parentchildren/[studentId]/schedule");
  const child = await childOfVisitor((await getAuthSession())?.user, company.id, studentId);
  if (!child) notFound();

  const { studentName, enrolledClasses } = await getChildClasses(child);
  return <ScheduleClient adminSlug={company.slug || slug} studentName={studentName} enrolledClasses={enrolledClasses} />;
}
