import React from "react";
import { notFound } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getTeacherPupils } from "@/lib/school/teacherPages";
import TeachersStudentListPage from "../../../../teacherstudents/TeachersStudentListPage";

export const dynamic = "force-dynamic";

/** The pupils of one class. */
export default async function ClassRosterPage({ params }: { params: Promise<{ slug: string; academicLevelId: string; classId: string }> }) {
  const { slug, academicLevelId, classId } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "teacherclasslist/[academicLevelId]/[classId]/manage-students");
  const pupils = await getTeacherPupils((await getAuthSession())?.user, company.id, { academicLevelId, classroomId: classId });
  return <TeachersStudentListPage adminSlug={company.slug || slug} pupils={pupils} />;
}
