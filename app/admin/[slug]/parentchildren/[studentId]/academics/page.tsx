import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { childOfVisitor, getChildClasses } from "@/lib/school/childClasses";
import AcademicsClient from "./AcademicsClient";

export const dynamic = "force-dynamic";

export default async function StudentAcademicsPage({ params }: { params: Promise<{ slug: string; studentId: string }> }) {
  const { slug, studentId } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "parentchildren/[studentId]/academics");
  const child = await childOfVisitor((await getAuthSession())?.user, company.id, studentId);
  if (!child) notFound();

  const data = await getChildClasses(child);
  return <AcademicsClient adminSlug={company.slug || slug} {...data} />;
}
