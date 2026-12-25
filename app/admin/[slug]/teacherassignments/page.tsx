import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getTeacherHomework } from "@/lib/school/teacherPages";
import TeachersAssignmentPage from "./TeachersAssignmentPage";

export const dynamic = "force-dynamic";

export default async function TeacherAssignmentsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return <div>Company not found</div>;
  await requireAdminPage(company, "teacherassignments");
  const data = await getTeacherHomework((await getAuthSession())?.user, company.id);
  return <TeachersAssignmentPage adminSlug={company.slug || slug} {...data} />;
}
