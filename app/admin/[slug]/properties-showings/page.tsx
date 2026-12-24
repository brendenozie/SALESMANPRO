import { notFound } from "next/navigation";
import { CalendarDaysIcon } from "@heroicons/react/24/outline";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { leadPageScope } from "@/lib/properties/pageAccess";
import ShowingsClientPage, { Showing, SelectOption } from "./ShowingsClientPage";

interface ShowingsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ShowingsPage({ params }: ShowingsPageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-rose-500 font-sans">Company not found</div>;
  }
  await requireAdminPage(company, "properties-showings");

  const companyId = company.id;
  const scope = await leadPageScope(session?.user, companyId, "showing");

  let initialShowings: Showing[] = [];
  let allProperties: SelectOption[] = [];
  let allClients: SelectOption[] = [];
  let allAgents: SelectOption[] = [];
  let initialLoadSuccessful = true;
  let serverLoadError: string | null = null;

  try {
    const [showingsRaw, listingsRaw, clientsRaw, consumersRaw, agentsRaw] = await Promise.all([
      prisma.showing.findMany({
        where: { companyId, ...scope.where },
        include: { agent: { select: { id: true, name: true } } },
        orderBy: { dateTime: "desc" },
        take: 200,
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

    initialShowings = showingsRaw.map((s) => ({
      id: s.id,
      propertyId: s.propertyId,
      propertyName: s.propertyName,
      clientId: s.clientId || "",
      clientName: s.clientName,
      clientEmail: s.clientEmail || undefined,
      clientPhone: s.clientPhone || undefined,
      activity: s.activity as unknown as Showing["activity"],
      agentId: s.agentId || "",
      agentName: s.agent?.name || s.agentName || "Unassigned",
      dateTime: s.dateTime.toISOString(),
      status: s.status as Showing["status"],
      notes: s.notes || undefined,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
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
    console.error("[ShowingsPage] Failed to load showings:", e);
    initialLoadSuccessful = false;
    serverLoadError = e?.message || "Failed to load showings.";
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen font-sans text-slate-900 dark:text-slate-100">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight flex items-center">
            <CalendarDaysIcon className="h-9 w-9 text-teal-600 dark:text-teal-400 mr-3" />
            Property Showings
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
            Schedule, track, and manage property viewings and agent appointments.
          </p>
        </div>
      </div>

      <ShowingsClientPage
        adminSlug={companyId}
        initialShowings={initialShowings}
        isInitialLoadSuccessful={initialLoadSuccessful}
        serverLoadError={serverLoadError}
        allProperties={allProperties}
        allClients={allClients}
        allAgents={allAgents}
      />
    </div>
  );
}
