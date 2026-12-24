import { notFound } from "next/navigation";
import { ChatBubbleLeftRightIcon } from "@heroicons/react/24/outline";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { leadPageScope } from "@/lib/properties/pageAccess";
import InquiriesClientPage, { Inquiry } from "./InquiriesClientPage";

interface InquiriesPageProps {
  params: Promise<{ slug: string }>;
}

export default async function InquiriesPage({ params }: InquiriesPageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-rose-500 font-sans">Company not found</div>;
  }
  await requireAdminPage(company, "properties-inquiries");

  const companyId = company.id;
  const scope = await leadPageScope(session?.user, companyId, "inquiry");

  let initialInquiries: Inquiry[] = [];
  let agents: { id: string; name: string }[] = [];
  let isInitialLoadSuccessful = true;
  let serverLoadError: string | null = null;

  try {
    const [inquiries, agentsRaw] = await Promise.all([
      prisma.inquiry.findMany({
        where: { companyId, ...scope.where },
        orderBy: { receivedAt: "desc" },
        take: 200,
      }),
      prisma.salesAgent.findMany({
        where: { companyId, isActive: true, userId: { not: null } },
        select: { userId: true, user: { select: { name: true, email: true } } },
        take: 200,
      }),
    ]);
    agents = agentsRaw.map((a) => ({ id: a.userId!, name: a.user?.name || a.user?.email || "Agent" }));

    initialInquiries = inquiries.map((inq) => ({
      id: inq.id,
      clientName: inq.clientName,
      clientEmail: inq.clientEmail,
      clientPhone: inq.clientPhone || undefined,
      message: inq.message,
      propertyId: inq.propertyId || undefined,
      propertyName: inq.propertyName || undefined,
      status: inq.status as Inquiry["status"],
      receivedAt: inq.receivedAt.toISOString(),
      assignedToAgentId: inq.assignedToAgentId || undefined,
      assignedToAgentName: inq.assignedToAgentName || undefined,
      activity: inq.activity as unknown as Inquiry["activity"],
    }));
  } catch (e: any) {
    console.error("[InquiriesPage] Failed to load inquiries:", e);
    isInitialLoadSuccessful = false;
    serverLoadError = e?.message || "Failed to load inquiries.";
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen font-sans text-slate-900 dark:text-slate-100">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight flex items-center">
            <ChatBubbleLeftRightIcon className="h-9 w-9 text-teal-600 dark:text-teal-400 mr-3" />
            Client Inquiries
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
            Manage and respond to incoming buyer and tenant inquiries from your storefront and listings.
          </p>
        </div>
      </div>

      <InquiriesClientPage
        slug={slug}
        companyId={companyId}
        agents={agents}
        canAssign={!scope.ownOnly}
        initialInquiries={initialInquiries}
        isInitialLoadSuccessful={isInitialLoadSuccessful}
        serverLoadError={serverLoadError}
      />
    </div>
  );
}
