import { PlansClient } from "./PlansClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { AUTHORITATIVE_PLANS } from "@/lib/subscriptions/subscription-plans";
import { PlanStatus } from "@prisma/client";

export interface PlanItem {
  id: string;
  companyId: string;
  name: string;
  description?: string | null;
  price?: number | null;
  priceMonthly?: number | null;
  priceAnnually?: number | null;
  currency: string;
  features: any;
  isPopular: boolean;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
}

interface SubscriptionItem {
  id: string;
  userId: string;
  user: { id: string; name: string; email: string };
  planId: string;
  plan: { id: string; name: string };
  startDate: string;
  endDate: string | null;
  status: "ACTIVE" | "CANCELLED" | "EXPIRED" | "TRIALING";
  billingCycle: "MONTHLY" | "ANNUALLY";
  amount: number;
  paymentMethod: string | null;
  lastPaymentDate: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PageProps {
  params: Promise<{
    slug: string;
  }>;
}

export const dynamic = "force-dynamic";

export default async function DashboardPage({ params }: PageProps) {
  const { slug } = await params;
  const subscriptionsPerPage = 10;
  const initialCurrentSubscriptionPage = 1;

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500 font-semibold">Store not found</div>;
  }
  await requireAdminPage(company, "saas-plans");

  const companyId = company.id;

  try {
    const isSuperAdmin = String((session?.user as any)?.role || "").toUpperCase() === "SUPER_ADMIN";

    // 1. Fetch Plans scoped to this company
    let dbPlans = await prisma.plan.findMany({
      where: { companyId },
      orderBy: { priceMonthly: "asc" },
    });

    if (dbPlans.length === 0 && isSuperAdmin) {
      dbPlans = AUTHORITATIVE_PLANS.map((ap) => ({
        id: ap.id,
        name: ap.name,
        description: ap.tagline,
        priceMonthly: ap.priceMonthly,
        priceAnnually: ap.priceAnnually,
        features: ap.featureGroups.map((g) => g.items).flat(),
        isPopular: ap.isPopular,
        status: PlanStatus.ACTIVE,
        currency: company.currency || "KES",
        companyId,
        createdAt: new Date(),
        updatedAt: new Date(),
      })) as any;
    }

    const plans: PlanItem[] = dbPlans.map((p: any) => ({
      id: p.id,
      companyId: p.companyId || companyId,
      name: p.name,
      description: p.description,
      price: p.price ?? p.priceMonthly ?? 0,
      priceMonthly: p.priceMonthly ?? p.price ?? 0,
      priceAnnually: p.priceAnnually ?? (p.priceMonthly ? p.priceMonthly * 10 : 0),
      currency: p.currency || company.currency || "KES",
      features: p.features || [],
      isPopular: Boolean(p.isPopular),
      status: (p.status as any) || "ACTIVE",
      createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : new Date().toISOString(),
    }));

    // 2. Fetch Subscriptions scoped to this company (either subscriber company or plan owner)
    const subWhere = {
      OR: [{ companyId }, { plan: { is: { companyId } } }],
    };

    const [totalSubscriptions, companySubs] = await Promise.all([
      prisma.subscriptionCompany.count({ where: subWhere }),
      prisma.subscriptionCompany.findMany({
        where: subWhere,
        take: subscriptionsPerPage,
        include: {
          user: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true, slug: true } },
          plan: { select: { id: true, name: true } },
          payments: { take: 1, orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const initialSubscriptions: SubscriptionItem[] = companySubs.map((s) => ({
      id: s.id,
      userId: s.userId,
      user: {
        id: s.user?.id || s.userId,
        name: s.user?.name || s.company?.name || "Subscriber",
        email: s.user?.email || "N/A",
      },
      planId: s.planId || "",
      plan: {
        id: s.plan?.id || "",
        name: s.plan?.name || "Standard Plan",
      },
      startDate: s.startedAt?.toISOString() || s.createdAt.toISOString(),
      endDate: s.renewalDate?.toISOString() || s.endedAt?.toISOString() || null,
      status: (s.status as any) || "ACTIVE",
      billingCycle: (s.billingCycle as any) || "MONTHLY",
      amount: s.amountPaid || 0,
      paymentMethod: s.gateway || "M-Pesa / Paystack",
      lastPaymentDate: s.payments?.[0]?.createdAt?.toISOString() || s.updatedAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));

    const totalPages = Math.ceil(totalSubscriptions / subscriptionsPerPage) || 1;

    return (
      <PlansClient
        companyId={companyId}
        plans={plans}
        initialSubscriptions={initialSubscriptions}
        initialTotalSubscriptionItems={totalSubscriptions}
        initialTotalSubscriptionPages={totalPages}
        initialCurrentSubscriptionPage={initialCurrentSubscriptionPage}
        subscriptionsPerPage={subscriptionsPerPage}
      />
    );
  } catch (error: any) {
    console.error("Failed to fetch saas plans data:", error);
    return (
      <div className="text-center p-10 text-red-500 font-semibold">
        Failed to load subscription plans. Error: {error.message}
      </div>
    );
  }
}
