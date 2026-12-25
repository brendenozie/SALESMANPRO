import React from "react";
import LogisticsSettingsClient from "./LogisticsSettingsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/** Services, rates, zones and payment terms: what the website offers and charges. */
export default async function LogisticsSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");
  if (!company) return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  const access = await requireAdminPage(company, "logistics-settings");
  return <LogisticsSettingsClient slug={company.slug || slug} canManage={hasPermission(access, "logistics.manage")} />;
}
