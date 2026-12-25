import { notFound } from "next/navigation";
import { DocumentTextIcon } from "@heroicons/react/24/outline";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { documentsOf } from "@/lib/properties/applicationDocuments";
import { isRental } from "@/lib/properties/propertyStatus";
import { leadPageScope } from "@/lib/properties/pageAccess";
import OffersClientPage, { OfferContract, SelectOption } from "./OffersClientPage";

interface OffersPageProps {
  params: Promise<{ slug: string }>;
}

export default async function OffersPage({ params }: OffersPageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-rose-500 font-sans">Company not found</div>;
  }
  await requireAdminPage(company, "properties-offers");

  const companyId = company.id;
  const scope = await leadPageScope(session?.user, companyId, "offerContract");

  let initialOffers: OfferContract[] = [];
  let allProperties: SelectOption[] = [];
  let allClients: SelectOption[] = [];
  let allAgents: SelectOption[] = [];
  let initialLoadSuccessful = true;
  let serverLoadError: string | null = null;

  try {
    const [offersRaw, listingsRaw, clientsRaw, consumersRaw, agentsRaw] = await Promise.all([
      prisma.offerContract.findMany({
        where: { companyId, ...scope.where },
        orderBy: { offerDate: "desc" },
        take: 200,
        include: {
          property: { select: { name: true, id: true, listingTransactionType: true, type: true } },
          client: { select: { name: true, id: true } },
          agent: { select: { name: true, id: true } },
        },
      }),
      prisma.marketplaceListings.findMany({
        where: { companyId },
        select: { id: true, name: true },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      prisma.client.findMany({
        where: { companyId },
        select: { id: true, userId: true, user: { select: { name: true, email: true } } },
        take: 200,
      }),
      prisma.consumer.findMany({
        where: { companyId },
        select: { id: true, userId: true, user: { select: { name: true, email: true } } },
        take: 200,
      }),
      prisma.salesAgent.findMany({
        where: { companyId },
        include: { user: { select: { id: true, name: true, email: true } } },
        take: 200,
      }),
    ]);

    initialOffers = offersRaw.map((offer) => ({
      id: offer.id,
      propertyId: offer.propertyId,
      propertyName: offer.property?.name || offer.propertyName,
      clientId: offer.clientId,
      clientName: offer.client?.name || offer.clientName,
      agentId: offer.agentId,
      agentName: offer.agent?.name || offer.agentName,
      offerAmount: offer.offerAmount,
      status: offer.status as OfferContract["status"],
      offerDate: offer.offerDate.toISOString(),
      closureDate: offer.closureDate?.toISOString() || undefined,
      notes: offer.notes || undefined,
      clientEmail: offer.clientEmail || undefined,
      clientPhone: offer.clientPhone || undefined,
      activity: offer.activity as unknown as OfferContract["activity"],
      reference: offer.reference,
      leaseId: offer.leaseId,
      rental: offer.property ? isRental(offer.property) : false,
      documents: documentsOf(offer),
      contractUrl: offer.contractUrl || undefined,
      createdAt: offer.createdAt.toISOString(),
      updatedAt: offer.updatedAt.toISOString(),
    }));

    allProperties = listingsRaw.map((p) => ({ id: p.id, name: p.name }));

    const clientMap = new Map<string, SelectOption>();
    for (const c of [...clientsRaw, ...consumersRaw]) {
      const targetId = c.userId || c.id;
      const label = c.user?.name || c.user?.email || "Client";
      if (!clientMap.has(targetId)) {
        clientMap.set(targetId, { id: targetId, name: label });
      }
    }
    allClients = Array.from(clientMap.values());

    allAgents = agentsRaw.map((a) => ({
      id: a.userId || a.id,
      name: a.user?.name || a.user?.email || "Agent",
    }));
  } catch (e: any) {
    console.error("[OffersPage] Failed to load offers:", e);
    initialLoadSuccessful = false;
    serverLoadError = e?.message || "Failed to load offers.";
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen font-sans text-slate-900 dark:text-slate-100">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight flex items-center">
            <DocumentTextIcon className="h-9 w-9 text-teal-600 dark:text-teal-400 mr-3" />
            Offers &amp; Contracts
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
            Manage property offers, track negotiations, and close real estate sales contracts.
          </p>
        </div>
      </div>

      <OffersClientPage
        adminSlug={companyId}
        initialOffers={initialOffers}
        isInitialLoadSuccessful={initialLoadSuccessful}
        serverLoadError={serverLoadError}
        allProperties={allProperties}
        allClients={allClients}
        allAgents={allAgents}
      />
    </div>
  );
}
