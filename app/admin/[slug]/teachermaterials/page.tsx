import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getTeachingMaterials } from "@/lib/school/teacherPages";
import TeachersTeachingMaterialsPage from "./TeachersTeachingMaterialsPage";

export const dynamic = "force-dynamic";

export default async function TeacherMaterialsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return <div>Company not found</div>;
  await requireAdminPage(company, "teachermaterials");
  const data = await getTeachingMaterials((await getAuthSession())?.user, company.id);
  return <TeachersTeachingMaterialsPage companyId={company.id} {...data} />;
}
