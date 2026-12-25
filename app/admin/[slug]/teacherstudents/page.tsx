import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getTeacherPupils } from "@/lib/school/teacherPages";
import TeachersStudentListPage from "./TeachersStudentListPage";

export const dynamic = "force-dynamic";

export default async function TeacherStudentsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return <div>Company not found</div>;
  await requireAdminPage(company, "teacherstudents");
  const pupils = await getTeacherPupils((await getAuthSession())?.user, company.id);
  return <TeachersStudentListPage adminSlug={company.slug || slug} pupils={pupils} />;
}
