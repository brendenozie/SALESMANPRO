import React from "react";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getSchoolReports } from "@/lib/school/schoolReports";
import AdminReportsPageClient from "./AdminReportsPageClient";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return <div>Company not found</div>;
  await requireAdminPage(company, "school-reports");
  return <AdminReportsPageClient {...await getSchoolReports(company.id)} />;
}
