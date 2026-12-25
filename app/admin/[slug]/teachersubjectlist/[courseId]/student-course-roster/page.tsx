import React from "react";
import { notFound } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getTeacherPupils } from "@/lib/school/teacherPages";
import TeachersStudentListPage from "../../../teacherstudents/TeachersStudentListPage";

export const dynamic = "force-dynamic";

/** The pupils who take one subject. */
export default async function CourseRosterPage({ params }: { params: Promise<{ slug: string; courseId: string }> }) {
  const { slug, courseId } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "teachersubjectlist/[courseId]/student-course-roster");
  const pupils = await getTeacherPupils((await getAuthSession())?.user, company.id, { courseId });
  return <TeachersStudentListPage adminSlug={company.slug || slug} pupils={pupils} />;
}
