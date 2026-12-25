import React from "react";
import { notFound } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getTeachingMaterials } from "@/lib/school/teacherPages";
import TeachersTeachingMaterialsPage from "../../../teachermaterials/TeachersTeachingMaterialsPage";

export const dynamic = "force-dynamic";

/** The teacher's materials page, opened on one subject. */
export default async function CourseResourcesPage({ params }: { params: Promise<{ slug: string; courseId: string }> }) {
  const { slug, courseId } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "teachersubjectlist/[courseId]/course-resources");
  const data = await getTeachingMaterials((await getAuthSession())?.user, company.id);
  if (!data.courses.some((c) => c.id === courseId)) notFound();
  return <TeachersTeachingMaterialsPage companyId={company.id} initialCourseId={courseId} {...data} />;
}
