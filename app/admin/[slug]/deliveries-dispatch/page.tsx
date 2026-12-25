import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { hasPermission } from "@/lib/rbac";
import { isLogisticsCompany } from "@/lib/logistics/shipmentNotifier";
import DispatchCenterClient from "./DispatchCenterClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DispatchCenterV2Page({ params }: PageProps) {
  const { slug } = await params;

  const session = await getAuthSession();

  // 1. Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || "";

  // 2. Retrieve the memoized company data (no extra DB cost)
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="flex items-center justify-center min-h-screen text-slate-500 font-bold">
        Company not found
      </div>
    );
  }

  const access = await requireAdminPage(company, "deliveries-dispatch");

  // Pass the resolved company ID down to the client component
  return (
    <DispatchCenterClient
      companyId={company.id}
      isLogistics={isLogisticsCompany(company as any)}
      canManage={hasPermission(access, "logistics.manage")}
      currencyCode={(company as any).currency || "KES"}
    />
  );
}