import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { childOfVisitor, getChildClasses } from "@/lib/school/childClasses";
import AssignmentClients from "./AssignmentClients";

export const dynamic = "force-dynamic";

export default async function StudentAssignmentsPage({ params }: { params: Promise<{ slug: string; studentId: string }> }) {
  const { slug, studentId } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "parentchildren/[studentId]/assignments");
  const child = await childOfVisitor((await getAuthSession())?.user, company.id, studentId);
  if (!child) notFound();

  const { studentName, enrolledClasses } = await getChildClasses(child);
  return <AssignmentClients adminSlug={company.slug || slug} studentName={studentName} enrolledClasses={enrolledClasses} />;
}
