import { notFound } from "next/navigation";
import {
  UsersIcon,
  HomeModernIcon,
  CurrencyDollarIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import AgentsClientPage, { AgentProfile } from "./AgentsClientPage";

interface AgentsPageProps {
  params: Promise<{ slug: string }>;
}

interface AgentSummaryCardProps {
  title: string;
  value: string | number;
  icon: React.ElementType;
  colorClass: string;
}

const AgentSummaryCard: React.FC<AgentSummaryCardProps> = ({
  title,
  value,
  icon: Icon,
  colorClass,
}) => (
  <div
    className={`p-6 rounded-2xl shadow-sm ${colorClass} text-white flex flex-col items-center justify-center text-center`}
  >
    <Icon className="h-9 w-9 mb-2 opacity-90" />
    <h3 className="text-sm font-semibold uppercase tracking-wider opacity-90">{title}</h3>
    <p className="text-3xl font-extrabold mt-1">{value}</p>
  </div>
);

export default async function AgentsPage({ params }: AgentsPageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-rose-500 font-sans">Company not found</div>;
  }
  await requireAdminPage(company, "properties-agents");

  const companyId = company.id;

  let initialAgents: AgentProfile[] = [];
  let isInitialLoadSuccessful = true;

  try {
    const [salesAgents, closedOffersByAgent, listings] = await Promise.all([
      prisma.salesAgent.findMany({
        where: { companyId },
        take: 200,
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true, bio: true, profilePicture: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.offerContract.groupBy({
        by: ["agentId"],
        where: { companyId, status: "Closed" },
        _count: { _all: true },
      }),
      prisma.marketplaceListings.findMany({
        where: { companyId },
        select: { contactName: true, email: true },
      }),
    ]);

    const closedCountMap = new Map<string, number>();
    for (const row of closedOffersByAgent) {
      if (row.agentId) {
        closedCountMap.set(row.agentId, row._count._all);
      }
    }

    initialAgents = salesAgents.map((sa) => {
      const agentEmail = sa.user?.email?.toLowerCase();
      const agentName = sa.user?.name?.toLowerCase();
      const totalListings = listings.filter(
        (l) =>
          (agentEmail && l.email?.toLowerCase() === agentEmail) ||
          (agentName && l.contactName?.toLowerCase() === agentName)
      ).length;

      return {
        id: sa.id,
        name: sa.user?.name || "",
        email: sa.user?.email || "",
        phone: sa.user?.phone || "",
        bio: sa.user?.bio || "",
        profileImageUrl: sa.user?.profilePicture || "",
        isActive: sa.isActive,
        specialties: sa.specialties,
        regions: sa.regions,
        totalListings,
        closedDeals: sa.userId ? closedCountMap.get(sa.userId) || 0 : 0,
        joinedAt: sa.createdAt?.toISOString() || new Date().toISOString(),
      };
    });
  } catch (e) {
    console.error("[AgentsPage] Failed to fetch agents:", e);
    isInitialLoadSuccessful = false;
  }

  const totalAgents = initialAgents.length;
  const activeAgents = initialAgents.filter((agent) => agent.isActive).length;
  const totalListingsOverall = initialAgents.reduce((sum, agent) => sum + agent.totalListings, 0);
  const totalClosedDealsOverall = initialAgents.reduce((sum, agent) => sum + agent.closedDeals, 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Manage Agents
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-1">
            Oversee your real estate agents, track closed deals, and manage profiles.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <AgentSummaryCard
          title="Total Agents"
          value={totalAgents}
          icon={UsersIcon}
          colorClass="bg-gradient-to-br from-sky-600 to-blue-700"
        />
        <AgentSummaryCard
          title="Active Agents"
          value={activeAgents}
          icon={CheckCircleIcon}
          colorClass="bg-gradient-to-br from-emerald-600 to-teal-700"
        />
        <AgentSummaryCard
          title="Assigned Listings"
          value={totalListingsOverall}
          icon={HomeModernIcon}
          colorClass="bg-gradient-to-br from-indigo-600 to-violet-700"
        />
        <AgentSummaryCard
          title="Closed Deals"
          value={totalClosedDealsOverall}
          icon={CurrencyDollarIcon}
          colorClass="bg-gradient-to-br from-amber-500 to-orange-600"
        />
      </div>

      <AgentsClientPage
        adminSlug={companyId}
        initialAgents={initialAgents}
        isInitialLoadSuccessful={isInitialLoadSuccessful}
      />
    </div>
  );
}
