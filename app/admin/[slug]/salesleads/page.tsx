import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import CrmWorkspace from "@/components/crm/CrmWorkspace";
import { GHUBA_PLATFORM_COMPANY_ID, isSuperAdminRole } from "@/lib/crm/constants";

interface LeadsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function SalesLeadsPage({ params }: LeadsPageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Company workspace not found.
      </div>
    );
  }

  const isSuperAdmin = isSuperAdminRole((session?.user as any)?.role);
  const defaultScope =
    isSuperAdmin && company.id === GHUBA_PLATFORM_COMPANY_ID ? "PLATFORM" : "STORE";

  return (
    <CrmWorkspace
      companyId={company.id}
      companyName={company.name || slug}
      slug={company.slug || slug}
      isSuperAdmin={isSuperAdmin}
      defaultScope={defaultScope}
    />
  );
}
