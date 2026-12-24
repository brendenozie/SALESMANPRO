
import OffersClient from "./OffersClient";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { loadTeam, loadVehicleOptions } from "@/lib/automotive/adminPages";
import { leadPageScope } from "@/lib/properties/pageAccess";
import DealDesk, { type Deal } from "@/components/admin/automotive/DealDesk";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function Page({ params, searchParams }: PageProps) {

    const { slug } = await params;
  
    const session = await getAuthSession();
  
    // 1. Safely resolve the exact same identifier used in AdminStoreLayout
    const identifier = slug || session?.user?.id || '';
  
    // 2. Retrieve the memoized company data (no extra DB cost)
    const company = await findCompanyCached(identifier, "page");
  
    if (!company) {
      return <div>Company not found</div>;
    }
    await requireAdminPage(company, "offers");
  
    // Use the actual database ID for your API calls, ensuring consistency
    const companyId = company.id;

  if (!isVehicleBusiness(company)) return <OffersClient adminSlug={companyId} />;

  const query = await searchParams;
  const scope = await leadPageScope(session?.user, companyId, "offerContract");
  const [deals, vehicles, team] = await Promise.all([
    prisma.offerContract.findMany({ where: { companyId, ...scope.where }, orderBy: { offerDate: "desc" }, take: 300 }),
    loadVehicleOptions(companyId), loadTeam(companyId),
  ]);
  return (
    <DealDesk
      companyId={companyId} currency={(company as any).currency || "KES"} initialDeals={JSON.parse(JSON.stringify(deals)) as Deal[]} vehicles={vehicles} team={team} canAssign={!scope.ownOnly}
      initialTab={query.tab === "trade-ins" ? "TRADE_INS" : query.tab === "financing" ? "FINANCING" : "DEALS"}
      draft={query.new === "1" ? { propertyId: query.vehicleId || "", clientName: query.clientName || "", clientEmail: query.clientEmail || "", clientPhone: query.clientPhone || "" } : null}
    />
  );
}
