import prisma from "@/server/db/prismadb";

export type SaaSPeriod = "7d" | "30d" | "90d" | "12m";

export interface SaaSDashboardMetrics {
  // Products / Applications
  totalProducts: number;
  activeApplications: number;
  publishedApplications: number;
  draftApplications: number;
  // Plans & Subscribers
  totalPlans: number;
  activePlans: number;
  totalCustomers: number;
  totalSubscribers: number;
  activeSubscriptions: number;
  trialSubscriptions: number;
  expiredSubscriptions: number;
  cancelledSubscriptions: number;
  pastDueSubscriptions: number;
  monthlySubscriptions: number;
  annualSubscriptions: number;
  // Financial Metrics (strictly separated)
  mrr: number;
  arr: number;
  collectedRevenue: number;
  monthlyRevenue: number;
  pendingPaymentsCount: number;
  pendingPaymentsAmount: number;
  failedPaymentsCount: number;
  failedPaymentsAmount: number;
  // Rates & Unit Economics
  arpu: number;
  churnRate: number;
  renewalSuccessRate: number | null;
  failedPaymentRate: number | null;
  trialToPaidRate: number | null;
  // Operations Counts
  upcomingRenewalsCount: number;
  expiringTrialsCount: number;
  overdueInvoicesCount: number;
  supportTicketsOpenCount: number;
  // Compatibility aliases
  activeUsers: number;
  newSignupsToday: number;
  mrrGrowth: number;
}

export interface SaaSRevenuePoint {
  label: string;
  collected: number;
  pending: number;
  failed: number;
}

export interface SaaSPlanBreakdownItem {
  planId: string;
  planName: string;
  subscribers: number;
  activeCount: number;
  mrr: number;
}

export interface SaaSAppPerformanceItem {
  id: string;
  name: string;
  status: string;
  isAvailable: boolean;
  price: number;
  subscribersOrOrders: number;
  revenue: number;
  category: string | null;
}

export interface SaaSMrrWaterfall {
  newMrr: number;
  expansionMrr: number;
  contractionMrr: number;
  churnedMrr: number;
  netNewMrr: number;
  nrr: number; // Net Revenue Retention %
  logoChurnRate: number;
  revenueChurnRate: number;
}

export interface SaaSCohortRow {
  cohortLabel: string;
  cohortSize: number;
  retentionByMonth: (number | null)[]; // M0..M5 percentages
}

export interface SaaSAnomalyAlert {
  id: string;
  severity: "critical" | "warning" | "info";
  title: string;
  description: string;
  href: string;
  actionLabel: string;
}

export interface SaaSOperationalItem {
  id: string;
  subscriptionId?: string;
  type: "RENEWAL" | "TRIAL_EXPIRING" | "FAILED_PAYMENT" | "CANCELLED" | "OVERDUE_INVOICE";
  title: string;
  subtitle: string;
  amount: number;
  date: string;
  status: string;
  href: string;
}

export interface SaaSActivityItem {
  id: string;
  type: string;
  description: string;
  timestamp: string;
  link?: string;
}

export interface SaaSReviewItem {
  id: string;
  user: string;
  productName: string;
  rating: number;
  comment: string;
  timestamp: string;
}

export interface SaaSTaskItem {
  id: string;
  name: string;
  dueDate: string;
  dueTime: string;
  status?: string;
}

export interface SaaSDashboardData {
  companyId: string;
  companyName: string;
  currency: string;
  period: SaaSPeriod;
  metrics: SaaSDashboardMetrics;
  mrrWaterfall: SaaSMrrWaterfall;
  cohortRetention: SaaSCohortRow[];
  anomalyAlerts: SaaSAnomalyAlert[];
  revenueTrend: SaaSRevenuePoint[];
  planBreakdown: SaaSPlanBreakdownItem[];
  applicationPerformance: {
    topByRevenue: SaaSAppPerformanceItem[];
    topByOrders: SaaSAppPerformanceItem[];
    noSubscribersCount: number;
    zeroSubscriberApps: SaaSAppPerformanceItem[];
  };
  operationalPriorities: SaaSOperationalItem[];
  recentActivities: SaaSActivityItem[];
  latestReviews: SaaSReviewItem[];
  tasks: SaaSTaskItem[];
}

function getPeriodStart(period: SaaSPeriod, now: Date): Date {
  const start = new Date(now);
  switch (period) {
    case "7d":
      start.setDate(start.getDate() - 7);
      break;
    case "90d":
      start.setDate(start.getDate() - 90);
      break;
    case "12m":
      start.setMonth(start.getMonth() - 12);
      break;
    case "30d":
    default:
      start.setDate(start.getDate() - 30);
      break;
  }
  return start;
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

export async function getSaaSDashboardData(
  companyId: string,
  period: SaaSPeriod = "30d",
): Promise<SaaSDashboardData> {
  const now = new Date();
  const periodStart = getPeriodStart(period, now);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true, slug: true, currency: true },
  });

  const currency = company?.currency || "KES";
  const companySlug = company?.slug || companyId;
  const companyName = company?.name || "SaaS Workspace";

  const [
    listings,
    plans,
    companySubs,
    legacySubs,
    clientsCount,
    usersCount,
    newUsersToday,
    billingTxns,
    orders,
    payments,
    invoices,
    reviews,
    ticketsOpenCount,
    recentTasks,
  ] = await Promise.all([
    prisma.marketplaceListings
      .findMany({
        where: { companyId },
        select: {
          id: true,
          name: true,
          status: true,
          isAvailable: true,
          finalPrice: true,
          sellingPrice: true,
          category: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      })
      .catch(() => []),

    prisma.plan
      .findMany({
        where: { companyId },
        select: {
          id: true,
          name: true,
          status: true,
          priceMonthly: true,
          priceAnnually: true,
          price: true,
          currency: true,
        },
        orderBy: { priceMonthly: "asc" },
      })
      .catch(() => []),

    // Subscriptions where either the subscriber company is this company OR the plan belongs to this company
    prisma.subscriptionCompany
      .findMany({
        where: {
          OR: [{ companyId }, { plan: { is: { companyId } } }],
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true, slug: true } },
          plan: { select: { id: true, name: true, priceMonthly: true, priceAnnually: true, companyId: true } },
          payments: { orderBy: { createdAt: "desc" }, take: 5 },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      })
      .catch(() => []),

    prisma.subscription
      .findMany({
        where: {
          OR: [{ companyId }, { plan: { is: { companyId } } }],
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
          plan: { select: { id: true, name: true, priceMonthly: true, priceAnnually: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      })
      .catch(() => []),

    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.user.count({ where: { companyId } }).catch(() => 0),
    prisma.user
      .count({ where: { companyId, createdAt: { gte: todayStart } } })
      .catch(() => 0),

    prisma.billingTransaction
      .findMany({
        where: { companyId },
        include: { user: { select: { name: true, email: true } } },
        orderBy: { transactionDate: "desc" },
        take: 500,
      })
      .catch(() => []),

    prisma.customerOrder
      .findMany({
        where: { companyId },
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          paymentStatus: true,
          totalFinalPrice: true,
          totalPrice: true,
          createdAt: true,
          items: {
            select: {
              marketplaceListingId: true,
              quantity: true,
              price: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      })
      .catch(() => []),

    prisma.payment
      .findMany({
        where: { companyId },
        select: {
          id: true,
          amount: true,
          status: true,
          paidAt: true,
          createdAt: true,
          orderId: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      })
      .catch(() => []),

    prisma.invoice
      .findMany({
        where: { companyId },
        select: {
          id: true,
          invoiceNumber: true,
          customerName: true,
          amount: true,
          amountDue: true,
          amountPaid: true,
          status: true,
          dueDate: true,
          issueDate: true,
        },
        orderBy: { issueDate: "desc" },
        take: 300,
      })
      .catch(() => []),

    prisma.productReview
      .findMany({
        where: { product: { companyId } },
        include: {
          user: { select: { name: true } },
          product: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      })
      .catch(() => []),

    prisma.supportTicket
      .count({
        where: { companyId, status: { in: ["OPEN", "IN_PROGRESS", "PENDING"] as any } },
      })
      .catch(() => 0),

    prisma.task
      .findMany({
        where: { companyId },
        take: 5,
        orderBy: { createdAt: "desc" },
        select: { id: true, taskName: true, status: true, createdAt: true },
      })
      .catch(() => []),
  ]);

  // --- 1. Products / Applications Metrics ---
  const totalProducts = listings.length;
  const activeApplications = listings.filter(
    (l) => l.status === "ACTIVE" || l.status === "Available",
  ).length;
  const publishedApplications = listings.filter(
    (l) => (l.status === "ACTIVE" || l.status === "Available") && l.isAvailable,
  ).length;
  const draftApplications = listings.filter(
    (l) => l.status === "DRAFT" || l.status === "Draft" || l.status === "INACTIVE",
  ).length;

  // --- 2. Unified Subscription View (deduplicated across SubscriptionCompany & legacy Subscription) ---
  type UnifiedSub = {
    id: string;
    userId: string;
    userName: string;
    userEmail: string;
    planId: string;
    planName: string;
    status: string;
    billingCycle: string;
    amount: number;
    startedAt: Date;
    renewalDate: Date | null;
    trialEndsAt: Date | null;
    source: "company" | "legacy";
  };

  const unifiedSubs: UnifiedSub[] = [];
  const seenSubIds = new Set<string>();

  for (const s of companySubs) {
    seenSubIds.add(s.id);
    const planMonthly = s.plan?.priceMonthly ?? 0;
    const planAnnual = s.plan?.priceAnnually ?? planMonthly * 12;
    const inferredAmount =
      s.amountPaid && s.amountPaid > 0
        ? s.amountPaid
        : s.billingCycle === "ANNUALLY"
        ? planAnnual
        : planMonthly;

    unifiedSubs.push({
      id: s.id,
      userId: s.userId,
      userName: s.user?.name || s.company?.name || "Subscriber",
      userEmail: s.user?.email || "N/A",
      planId: s.planId || "unassigned",
      planName: s.plan?.name || "Custom Plan",
      status: String(s.status || "ACTIVE").toUpperCase(),
      billingCycle: String(s.billingCycle || "MONTHLY").toUpperCase(),
      amount: Number(inferredAmount || 0),
      startedAt: s.startedAt || s.createdAt,
      renewalDate: s.renewalDate || s.endedAt || null,
      trialEndsAt: s.trialEndsAt || null,
      source: "company",
    });
  }

  for (const s of legacySubs) {
    if (seenSubIds.has(s.id)) continue;
    unifiedSubs.push({
      id: s.id,
      userId: s.userId || s.companyId || s.id,
      userName: s.user?.name || "Subscriber",
      userEmail: s.user?.email || "N/A",
      planId: s.planId || "unassigned",
      planName: s.plan?.name || "Custom Plan",
      status: String(s.status || "ACTIVE").toUpperCase(),
      billingCycle: String(s.billingCycle || "MONTHLY").toUpperCase(),
      amount: Number(s.amount || 0),
      startedAt: s.startDate || s.createdAt,
      renewalDate: s.endDate || null,
      trialEndsAt: null,
      source: "legacy",
    });
  }

  const distinctSubscribers = new Set(unifiedSubs.map((s) => s.userId));
  const activeSubs = unifiedSubs.filter((s) => s.status === "ACTIVE");
  const trialSubs = unifiedSubs.filter((s) => s.status === "TRIALING");
  const expiredSubs = unifiedSubs.filter((s) => s.status === "EXPIRED");
  const cancelledSubs = unifiedSubs.filter((s) => s.status === "CANCELLED");
  const pastDueSubs = unifiedSubs.filter(
    (s) => s.status === "PAST_DUE" || s.status === "AWAITING_CONFIRMATION" || s.status === "PENDING",
  );

  const monthlySubscriptions = activeSubs.filter((s) => s.billingCycle !== "ANNUALLY").length;
  const annualSubscriptions = activeSubs.filter((s) => s.billingCycle === "ANNUALLY").length;

  // MRR: normalized monthly recurring revenue from ACTIVE subscriptions only
  const mrr = activeSubs.reduce((sum, s) => {
    const monthlyVal = s.billingCycle === "ANNUALLY" ? s.amount / 12 : s.amount;
    return sum + monthlyVal;
  }, 0);

  const prevMonthActiveMrr = unifiedSubs
    .filter((s) => s.status === "ACTIVE" && s.startedAt < monthStart)
    .reduce((sum, s) => sum + (s.billingCycle === "ANNUALLY" ? s.amount / 12 : s.amount), 0);

  const mrrGrowth =
    prevMonthActiveMrr > 0
      ? Number((((mrr - prevMonthActiveMrr) / prevMonthActiveMrr) * 100).toFixed(1))
      : mrr > 0
      ? 100
      : 0;

  const arr = mrr * 12;
  const arpu = activeSubs.length > 0 ? mrr / activeSubs.length : 0;

  const totalSubBase = unifiedSubs.length;
  const churnRate =
    totalSubBase > 0
      ? Number((((cancelledSubs.length + expiredSubs.length) / totalSubBase) * 100).toFixed(1))
      : 0;

  // --- 3. Payments & Revenue (Collected vs Pending vs Failed) ---
  const subPayments = companySubs.flatMap((s) => s.payments || []);

  // Collected Revenue = verified COMPLETED/SUCCESS payments across SubscriptionPayment, BillingTransaction, Payment
  const collectedSubPayments = subPayments.filter((p) => p.status === "SUCCESS");
  const collectedBillingTxns = billingTxns.filter((t) => t.status === "SUCCESS");
  const collectedOrderPayments = payments.filter((p) => p.status === "COMPLETED");

  // If orders are marked COMPLETED without a corresponding Payment row, include them without double counting
  const orderIdsWithPayment = new Set(payments.map((p) => p.orderId));
  const paidOrdersWithoutPayment = orders.filter(
    (o) => o.paymentStatus === "COMPLETED" && !orderIdsWithPayment.has(o.id),
  );

  const collectedRevenue =
    collectedSubPayments.reduce((sum, p) => sum + (p.amount || 0), 0) +
    collectedBillingTxns.reduce((sum, t) => sum + (t.amount || 0), 0) +
    collectedOrderPayments.reduce((sum, p) => sum + (p.amount || 0), 0) +
    paidOrdersWithoutPayment.reduce(
      (sum, o) => sum + (o.totalFinalPrice ?? o.totalPrice ?? 0),
      0,
    );

  const monthlyRevenue =
    collectedSubPayments
      .filter((p) => (p.paidAt || p.createdAt) >= monthStart)
      .reduce((sum, p) => sum + (p.amount || 0), 0) +
    collectedBillingTxns
      .filter((t) => t.transactionDate >= monthStart)
      .reduce((sum, t) => sum + (t.amount || 0), 0) +
    collectedOrderPayments
      .filter((p) => (p.paidAt || p.createdAt || now) >= monthStart)
      .reduce((sum, p) => sum + (p.amount || 0), 0) +
    paidOrdersWithoutPayment
      .filter((o) => o.createdAt >= monthStart)
      .reduce((sum, o) => sum + (o.totalFinalPrice ?? o.totalPrice ?? 0), 0);

  const pendingSubPayments = subPayments.filter((p) => p.status === "PENDING");
  const pendingBillingTxns = billingTxns.filter((t) => t.status === "PENDING");
  const pendingInvoices = invoices.filter(
    (inv) =>
      inv.status === "PENDING" ||
      inv.status === "OVERDUE" ||
      inv.status === "PARTIALLY_PAID" ||
      inv.status === "SENT",
  );

  const pendingPaymentsCount =
    pendingSubPayments.length + pendingBillingTxns.length + pendingInvoices.length;
  const pendingPaymentsAmount =
    pendingSubPayments.reduce((sum, p) => sum + (p.amount || 0), 0) +
    pendingBillingTxns.reduce((sum, t) => sum + (t.amount || 0), 0) +
    pendingInvoices.reduce((sum, inv) => sum + (inv.amountDue ?? inv.amount ?? 0), 0);

  const failedSubPayments = subPayments.filter((p) => p.status === "FAILED");
  const failedBillingTxns = billingTxns.filter((t) => t.status === "FAILED");
  const failedOrderPayments = payments.filter((p) => p.status === "FAILED");

  const failedPaymentsCount =
    failedSubPayments.length + failedBillingTxns.length + failedOrderPayments.length;
  const failedPaymentsAmount =
    failedSubPayments.reduce((sum, p) => sum + (p.amount || 0), 0) +
    failedBillingTxns.reduce((sum, t) => sum + (t.amount || 0), 0) +
    failedOrderPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

  const totalPaymentAttempts =
    collectedSubPayments.length +
    collectedBillingTxns.length +
    collectedOrderPayments.length +
    failedPaymentsCount;

  const failedPaymentRate =
    totalPaymentAttempts > 0
      ? Number(((failedPaymentsCount / totalPaymentAttempts) * 100).toFixed(1))
      : null;

  const renewalPayments = subPayments.filter((p) => p.type === "RENEWAL");
  const successfulRenewals = renewalPayments.filter((p) => p.status === "SUCCESS").length;
  const renewalSuccessRate =
    renewalPayments.length > 0
      ? Number(((successfulRenewals / renewalPayments.length) * 100).toFixed(1))
      : null;

  const trialConversionCandidates = trialSubs.length + activeSubs.filter((s) => s.trialEndsAt !== null).length;
  const trialToPaidRate =
    trialConversionCandidates > 0
      ? Number(
          (
            (activeSubs.filter((s) => s.trialEndsAt !== null).length /
              trialConversionCandidates) *
            100
          ).toFixed(1),
        )
      : null;

  // --- 4. Revenue Trend (Last 6 or 12 months) ---
  const numMonths = period === "12m" ? 12 : 6;
  const monthBuckets = new Map<string, SaaSRevenuePoint>();
  for (let i = numMonths - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthBuckets.set(monthKey(d), {
      label: monthLabel(d),
      collected: 0,
      pending: 0,
      failed: 0,
    });
  }

  const addToBucket = (date: Date | null | undefined, field: "collected" | "pending" | "failed", amount: number) => {
    if (!date) return;
    const bucket = monthBuckets.get(monthKey(new Date(date)));
    if (bucket) {
      bucket[field] = Math.round((bucket[field] + amount) * 100) / 100;
    }
  };

  for (const p of subPayments) {
    if (p.status === "SUCCESS") addToBucket(p.paidAt || p.createdAt, "collected", p.amount || 0);
    else if (p.status === "PENDING") addToBucket(p.createdAt, "pending", p.amount || 0);
    else if (p.status === "FAILED") addToBucket(p.createdAt, "failed", p.amount || 0);
  }
  for (const t of billingTxns) {
    if (t.status === "SUCCESS") addToBucket(t.transactionDate, "collected", t.amount || 0);
    else if (t.status === "PENDING") addToBucket(t.transactionDate, "pending", t.amount || 0);
    else if (t.status === "FAILED") addToBucket(t.transactionDate, "failed", t.amount || 0);
  }
  for (const p of payments) {
    if (p.status === "COMPLETED") addToBucket(p.paidAt || p.createdAt, "collected", p.amount || 0);
    else if (p.status === "FAILED") addToBucket(p.createdAt, "failed", p.amount || 0);
  }
  for (const o of paidOrdersWithoutPayment) {
    addToBucket(o.createdAt, "collected", o.totalFinalPrice ?? o.totalPrice ?? 0);
  }

  const revenueTrend = Array.from(monthBuckets.values());

  // --- 5. Plan Breakdown ---
  const planMap = new Map<string, SaaSPlanBreakdownItem>();
  for (const p of plans) {
    planMap.set(p.id, {
      planId: p.id,
      planName: p.name,
      subscribers: 0,
      activeCount: 0,
      mrr: 0,
    });
  }
  for (const s of unifiedSubs) {
    const existing = planMap.get(s.planId) || {
      planId: s.planId,
      planName: s.planName,
      subscribers: 0,
      activeCount: 0,
      mrr: 0,
    };
    existing.subscribers += 1;
    if (s.status === "ACTIVE") {
      existing.activeCount += 1;
      existing.mrr += s.billingCycle === "ANNUALLY" ? s.amount / 12 : s.amount;
    }
    planMap.set(s.planId, existing);
  }
  const planBreakdown = Array.from(planMap.values()).sort((a, b) => b.mrr - a.mrr);

  // --- 6. Application Performance (SaaS products in marketplaceListings) ---
  const appStatsMap = new Map<string, { orders: number; revenue: number }>();
  for (const order of orders) {
    if (order.status === "CANCELLED") continue;
    const isPaid = order.paymentStatus === "COMPLETED";
    for (const item of order.items || []) {
      if (!item.marketplaceListingId) continue;
      const cur = appStatsMap.get(item.marketplaceListingId) || { orders: 0, revenue: 0 };
      cur.orders += item.quantity || 1;
      if (isPaid) {
        cur.revenue += (item.price ?? 0) * (item.quantity || 1);
      }
      appStatsMap.set(item.marketplaceListingId, cur);
    }
  }

  const appPerformanceList: SaaSAppPerformanceItem[] = listings.map((l) => {
    const st = appStatsMap.get(l.id) || { orders: 0, revenue: 0 };
    return {
      id: l.id,
      name: l.name,
      status: String(l.status || "ACTIVE"),
      isAvailable: Boolean(l.isAvailable),
      price: Number(l.finalPrice ?? l.sellingPrice ?? 0),
      subscribersOrOrders: st.orders,
      revenue: Math.round(st.revenue * 100) / 100,
      category: l.category || null,
    };
  });

  const topByRevenue = [...appPerformanceList]
    .sort((a, b) => b.revenue - a.revenue || b.subscribersOrOrders - a.subscribersOrOrders)
    .slice(0, 5);
  const topByOrders = [...appPerformanceList]
    .sort((a, b) => b.subscribersOrOrders - a.subscribersOrOrders)
    .slice(0, 5);
  const zeroSubscriberApps = appPerformanceList.filter((a) => a.subscribersOrOrders === 0);

  // --- 7. Operational Priorities ---
  const upcomingRenewals = activeSubs.filter(
    (s) => s.renewalDate && s.renewalDate >= now && s.renewalDate <= in30Days,
  );
  const expiringTrials = trialSubs.filter(
    (s) =>
      (s.trialEndsAt && s.trialEndsAt >= now && s.trialEndsAt <= in14Days) ||
      (s.renewalDate && s.renewalDate >= now && s.renewalDate <= in14Days),
  );
  const overdueInvoices = invoices.filter(
    (inv) =>
      inv.status === "OVERDUE" ||
      (inv.status !== "PAID" && inv.status !== "CANCELLED" && inv.status !== "CANCELED" && inv.dueDate < now),
  );

  const operationalPriorities: SaaSOperationalItem[] = [
    ...failedSubPayments.slice(0, 3).map((p) => ({
      id: `fp-${p.id}`,
      subscriptionId: p.subscriptionId,
      type: "FAILED_PAYMENT" as const,
      title: `Failed ${p.type.toLowerCase()} payment`,
      subtitle: p.gatewayMessage || `${p.gateway || "Gateway"} payment failed`,
      amount: p.amount,
      date: p.createdAt.toISOString(),
      status: p.status,
      href: `/admin/${companySlug}/subscriptionpayments`,
    })),
    ...overdueInvoices.slice(0, 3).map((inv) => ({
      id: `inv-${inv.id}`,
      type: "OVERDUE_INVOICE" as const,
      title: `Overdue Invoice ${inv.invoiceNumber}`,
      subtitle: inv.customerName || "Customer account",
      amount: inv.amountDue ?? inv.amount,
      date: inv.dueDate.toISOString(),
      status: "OVERDUE",
      href: `/admin/${companySlug}/saas-billing`,
    })),
    ...expiringTrials.slice(0, 3).map((s) => ({
      id: `tr-${s.id}`,
      subscriptionId: s.source === "company" ? s.id : undefined,
      type: "TRIAL_EXPIRING" as const,
      title: `Trial expiring: ${s.userName}`,
      subtitle: `${s.planName} (${s.userEmail})`,
      amount: s.amount,
      date: (s.trialEndsAt || s.renewalDate || now).toISOString(),
      status: "TRIALING",
      href: `/admin/${companySlug}/saas-plans`,
    })),
    ...upcomingRenewals.slice(0, 3).map((s) => ({
      id: `rn-${s.id}`,
      subscriptionId: s.source === "company" ? s.id : undefined,
      type: "RENEWAL" as const,
      title: `Upcoming renewal: ${s.userName}`,
      subtitle: `${s.planName} (${s.billingCycle})`,
      amount: s.amount,
      date: (s.renewalDate || now).toISOString(),
      status: s.status,
      href: `/admin/${companySlug}/saas-plans`,
    })),
    ...cancelledSubs.slice(0, 2).map((s) => ({
      id: `cn-${s.id}`,
      subscriptionId: s.source === "company" ? s.id : undefined,
      type: "CANCELLED" as const,
      title: `Cancelled: ${s.userName}`,
      subtitle: `${s.planName}`,
      amount: s.amount,
      date: s.startedAt.toISOString(),
      status: "CANCELLED",
      href: `/admin/${companySlug}/saas-plans`,
    })),
  ].slice(0, 10);

  // --- 7b. MRR Waterfall & Net Revenue Retention (NRR) ---
  const newMrr = unifiedSubs
    .filter((s) => s.status === "ACTIVE" && s.startedAt >= monthStart)
    .reduce((sum, s) => sum + (s.billingCycle === "ANNUALLY" ? s.amount / 12 : s.amount), 0);

  const expansionMrr = subPayments
    .filter((p) => p.type === "UPGRADE" && p.status === "SUCCESS" && (p.paidAt || p.createdAt) >= monthStart)
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  const contractionMrr = subPayments
    .filter((p) => p.type === "DOWNGRADE" && p.status === "SUCCESS" && (p.paidAt || p.createdAt) >= monthStart)
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  const churnedMrr = unifiedSubs
    .filter(
      (s) =>
        (s.status === "CANCELLED" || s.status === "EXPIRED") &&
        (s.renewalDate ? s.renewalDate >= monthStart : s.startedAt >= prevMonthStart),
    )
    .reduce((sum, s) => sum + (s.billingCycle === "ANNUALLY" ? s.amount / 12 : s.amount), 0);

  const netNewMrr = newMrr + expansionMrr - contractionMrr - churnedMrr;
  const startingMrr = prevMonthActiveMrr > 0 ? prevMonthActiveMrr : mrr;
  const nrr =
    startingMrr > 0
      ? Number((((startingMrr + expansionMrr - contractionMrr - churnedMrr) / startingMrr) * 100).toFixed(1))
      : 100;
  const revenueChurnRate =
    startingMrr > 0 ? Number(((churnedMrr / startingMrr) * 100).toFixed(1)) : 0;

  const mrrWaterfall: SaaSMrrWaterfall = {
    newMrr: Math.round(newMrr * 100) / 100,
    expansionMrr: Math.round(expansionMrr * 100) / 100,
    contractionMrr: Math.round(contractionMrr * 100) / 100,
    churnedMrr: Math.round(churnedMrr * 100) / 100,
    netNewMrr: Math.round(netNewMrr * 100) / 100,
    nrr,
    logoChurnRate: churnRate,
    revenueChurnRate,
  };

  // --- 7c. Cohort Retention Matrix (Last 6 Months) ---
  const cohortRetention: SaaSCohortRow[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const cohortStart = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const cohortEnd = new Date(now.getFullYear(), now.getMonth() - offset + 1, 1);
    const cohortSubs = unifiedSubs.filter(
      (s) => s.startedAt >= cohortStart && s.startedAt < cohortEnd,
    );
    const retentionByMonth: (number | null)[] = [];
    for (let mIdx = 0; mIdx < 6; mIdx++) {
      if (mIdx > offset) {
        retentionByMonth.push(null);
      } else if (cohortSubs.length === 0) {
        retentionByMonth.push(null);
      } else {
        const checkDate = new Date(now.getFullYear(), now.getMonth() - offset + mIdx + 1, 0);
        const retained = cohortSubs.filter((s) => {
          if (s.status === "ACTIVE" || s.status === "TRIALING") return true;
          if (s.renewalDate && s.renewalDate > checkDate) return true;
          return false;
        }).length;
        retentionByMonth.push(Math.round((retained / cohortSubs.length) * 100));
      }
    }
    cohortRetention.push({
      cohortLabel: monthLabel(cohortStart),
      cohortSize: cohortSubs.length,
      retentionByMonth,
    });
  }

  // --- 7d. Proactive Anomaly Alerts ---
  const anomalyAlerts: SaaSAnomalyAlert[] = [];
  if (failedPaymentRate !== null && failedPaymentRate > 5) {
    anomalyAlerts.push({
      id: "alert-failed-rate",
      severity: "critical",
      title: `Elevated payment failure rate (${failedPaymentRate}%)`,
      description: `${failedPaymentsCount} failed payment(s) totaling ${currency} ${Math.round(failedPaymentsAmount).toLocaleString()} require dunning recovery.`,
      href: `/admin/${companySlug}/subscriptionpayments`,
      actionLabel: "Recover Payments",
    });
  }
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const urgentRenewals = activeSubs.filter(
    (s) => s.renewalDate && s.renewalDate >= now && s.renewalDate <= in48Hours,
  );
  if (urgentRenewals.length > 0) {
    anomalyAlerts.push({
      id: "alert-urgent-renewals",
      severity: "warning",
      title: `${urgentRenewals.length} subscription renewal(s) due within 48 hours`,
      description: `Total renewal value: ${currency} ${Math.round(urgentRenewals.reduce((sum, s) => sum + s.amount, 0)).toLocaleString()}.`,
      href: `/admin/${companySlug}/saas-plans`,
      actionLabel: "Review Renewals",
    });
  }
  if (churnRate > 8) {
    anomalyAlerts.push({
      id: "alert-churn-spike",
      severity: "critical",
      title: `Churn rate above threshold (${churnRate}%)`,
      description: `${cancelledSubs.length} cancelled and ${expiredSubs.length} expired subscriptions detected.`,
      href: `/admin/${companySlug}/saas-plans`,
      actionLabel: "Inspect Churn",
    });
  }
  if (overdueInvoices.length > 0) {
    anomalyAlerts.push({
      id: "alert-overdue-invoices",
      severity: "warning",
      title: `${overdueInvoices.length} overdue invoice(s)`,
      description: `Follow up on unpaid invoices to protect collected revenue.`,
      href: `/admin/${companySlug}/saas-billing`,
      actionLabel: "View Invoices",
    });
  }

  // --- 8. Recent Activities ---
  const recentActivities: SaaSActivityItem[] = [
    ...unifiedSubs.slice(0, 4).map((s) => ({
      id: `sub-${s.id}`,
      type: "Subscription",
      description: `${s.userName} is ${s.status.toLowerCase()} on ${s.planName}`,
      timestamp: s.startedAt.toISOString(),
      link: `/admin/${companySlug}/saas-plans`,
    })),
    ...billingTxns.slice(0, 3).map((t) => ({
      id: `txn-${t.id}`,
      type: "Invoice Paid",
      description: `${t.user?.name || "Customer"}: ${currency} ${t.amount.toLocaleString()} (${t.status})`,
      timestamp: t.transactionDate.toISOString(),
      link: `/admin/${companySlug}/saas-billing`,
    })),
    ...orders.slice(0, 3).map((o) => ({
      id: `ord-${o.id}`,
      type: "Order",
      description: `Order by ${o.name || o.email || "Customer"} — ${currency} ${(o.totalFinalPrice ?? o.totalPrice ?? 0).toLocaleString()}`,
      timestamp: o.createdAt.toISOString(),
      link: `/admin/${companySlug}/customerorders`,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 8);

  const latestReviews: SaaSReviewItem[] = reviews.map((r: any) => ({
    id: r.id,
    user: r.user?.name || "Customer",
    productName: r.product?.name || "Application",
    rating: r.rating || 5,
    comment: r.comment || "",
    timestamp: (r.createdAt || now).toISOString(),
  }));

  const tasks: SaaSTaskItem[] = recentTasks.map((t) => ({
    id: t.id,
    name: t.taskName,
    status: t.status,
    dueDate: (t.createdAt || now).toISOString().split("T")[0],
    dueTime: (t.createdAt || now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  }));

  return {
    companyId,
    companyName,
    currency,
    period,
    metrics: {
      totalProducts,
      activeApplications,
      publishedApplications,
      draftApplications,
      totalPlans: plans.length,
      activePlans: plans.filter((p) => p.status === "ACTIVE").length,
      totalCustomers: Math.max(clientsCount, usersCount),
      totalSubscribers: distinctSubscribers.size,
      activeSubscriptions: activeSubs.length,
      trialSubscriptions: trialSubs.length,
      expiredSubscriptions: expiredSubs.length,
      cancelledSubscriptions: cancelledSubs.length,
      pastDueSubscriptions: pastDueSubs.length,
      monthlySubscriptions,
      annualSubscriptions,
      mrr: Math.round(mrr * 100) / 100,
      arr: Math.round(arr * 100) / 100,
      collectedRevenue: Math.round(collectedRevenue * 100) / 100,
      monthlyRevenue: Math.round(monthlyRevenue * 100) / 100,
      pendingPaymentsCount,
      pendingPaymentsAmount: Math.round(pendingPaymentsAmount * 100) / 100,
      failedPaymentsCount,
      failedPaymentsAmount: Math.round(failedPaymentsAmount * 100) / 100,
      arpu: Math.round(arpu * 100) / 100,
      churnRate,
      renewalSuccessRate,
      failedPaymentRate,
      trialToPaidRate,
      upcomingRenewalsCount: upcomingRenewals.length,
      expiringTrialsCount: expiringTrials.length,
      overdueInvoicesCount: overdueInvoices.length,
      supportTicketsOpenCount: ticketsOpenCount,
      activeUsers: Math.max(distinctSubscribers.size, clientsCount, usersCount),
      newSignupsToday: newUsersToday,
      mrrGrowth,
    },
    mrrWaterfall,
    cohortRetention,
    anomalyAlerts,
    revenueTrend,
    planBreakdown,
    applicationPerformance: {
      topByRevenue,
      topByOrders,
      noSubscribersCount: zeroSubscriberApps.length,
      zeroSubscriberApps: zeroSubscriberApps.slice(0, 5),
    },
    operationalPriorities,
    recentActivities,
    latestReviews,
    tasks,
  };
}
