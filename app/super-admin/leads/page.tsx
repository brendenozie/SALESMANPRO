import React from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import CrmWorkspace from "@/components/crm/CrmWorkspace";
import {
  GHUBA_PLATFORM_COMPANY_ID,
  GHUBA_PLATFORM_SLUG,
  isSuperAdminRole,
} from "@/lib/crm/constants";

export default async function SuperAdminLeadsPage() {
  const session = await getAuthSession();
  const role = (session?.user as any)?.role;

  if (!session?.user || !isSuperAdminRole(role)) {
    redirect("/unauthorized");
  }

  return (
    <CrmWorkspace
      companyId={GHUBA_PLATFORM_COMPANY_ID}
      companyName="SalesmanPro Platform"
      slug={GHUBA_PLATFORM_SLUG}
      isSuperAdmin={true}
      defaultScope="PLATFORM"
      lockScope={false}
    />
  );
}
