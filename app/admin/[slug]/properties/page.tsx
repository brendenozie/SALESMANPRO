import { BuildingOfficeIcon } from "@heroicons/react/24/outline";
import PropertyClientPage from "./PropertyClientPage";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { hasPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { ILocation, IStoreCategory, MarketListingForm } from "@/types/typings";

interface PropertyPageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertyManagementPage({ params }: PropertyPageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-rose-500 font-sans">Company not found</div>;
  }
  await requireAdminPage(company, "properties");

  const companyId = company.id;
  const canManage = hasPermission(await resolveAuthorizationContext(session?.user as any, companyId), "property.manage");

  let initialProperties: MarketListingForm[] = [];
  let initialCategories: IStoreCategory[] = [];
  let initialLocations: ILocation[] = [];
  let agents: { id: string; name: string; email: string }[] = [];
  let serverLoadError: string | null = null;

  try {
    const [listings, categories, companyLocations, agentsRaw] = await Promise.all([
      prisma.marketplaceListings.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { productCategory: true },
      }),
      prisma.storeCategory.findMany({
        where: { companyId },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.companyLocation.findMany({
        where: { companyId },
        include: { location: true },
      }),
      prisma.salesAgent.findMany({
        where: { companyId, isActive: true, userId: { not: null } },
        select: { userId: true, user: { select: { name: true, email: true } } },
        take: 200,
      }),
    ]);
    agents = agentsRaw.map((a) => ({ id: a.userId!, name: a.user?.name || a.user?.email || "Agent", email: a.user?.email || "" }));

    initialProperties = JSON.parse(JSON.stringify(listings));
    initialCategories = JSON.parse(JSON.stringify(categories));
    initialLocations = JSON.parse(
      JSON.stringify(
        companyLocations
          .map((cl: any) => cl.location || cl)
          .filter((loc: any) => loc && loc.id)
      )
    );
  } catch (e: any) {
    console.error("[PropertyManagementPage] Failed to load properties:", e);
    serverLoadError = e?.message || "Failed to load property listings.";
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen font-sans text-slate-900 dark:text-slate-100">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8 bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 border-b-4 border-b-teal-600">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight flex items-center">
            <BuildingOfficeIcon className="h-9 w-9 text-teal-600 dark:text-teal-400 mr-3" />
            Property Listings Management
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
            Manage your property portfolio, add new listings, and update pricing, availability, and media.
          </p>
        </div>
      </div>

      <PropertyClientPage
        companyId={companyId}
        initialProperties={initialProperties}
        initialCategories={initialCategories}
        initialLocations={initialLocations}
        agents={agents}
        canManage={canManage}
        slug={slug}
        serverLoadError={serverLoadError}
      />
    </div>
  );
}
