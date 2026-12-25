"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BuildingOffice2Icon,
  HomeModernIcon,
  KeyIcon,
  WrenchScrewdriverIcon,
  CurrencyDollarIcon,
  UserGroupIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  DocumentTextIcon,
  PlusCircleIcon,
  ClipboardDocumentCheckIcon,
  ArrowPathIcon,
  ShieldCheckIcon,
  ClockIcon,
  ChartBarIcon,
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
} from "@heroicons/react/24/outline";

const Chart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
  loading: () => (
    <div className="h-[280px] w-full bg-slate-100 dark:bg-slate-800/60 animate-pulse rounded-2xl" />
  ),
});

export interface PropertyManagementDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  currency?: string;
  /** Staff who may not see rents and results get the operations only. */
  hideMoney?: boolean;
  metrics?: {
    managedProperties: number;
    totalBlocks: number;
    totalUnits: number;
    occupiedUnits: number;
    vacantUnits: number;
    occupancyRate: number;
    rentalListingsCount?: number;
    saleListingsCount?: number;
    activeTenants: number;
    activeLeasesCount?: number;
    expiringIn30Days?: number;
    expiringIn60Days?: number;
    expiringIn90Days?: number;
    expiredActiveLeases?: number;
    monthlyExpectedRent?: number;
    unitRentPotential?: number;
    invoicedThisMonth?: number;
    rentCollectedThisMonth: number;
    outstandingBalance?: number;
    overdueBalance?: number;
    overdueCount?: number;
    depositsHeld?: number;
    maintenanceExpensesThisMonth?: number;
    operatingExpensesThisMonth?: number;
    totalExpensesThisMonth?: number;
    netRentalIncomeThisMonth?: number;
    openMaintenanceRequests: number;
    urgentMaintenanceCount?: number;
    inProgressMaintenanceCount?: number;
    completedMaintenanceThisMonth?: number;
    ownersCount?: number;
    scheduledInspectionsCount?: number;
    newInquiries?: number;
    viewingsToConfirm?: number;
    openApplications?: number;
  };
  monthlySeries?: { month: string; invoiced: number; collected: number; expenses: number }[];
  blocksSummary?: {
    id: string;
    name: string;
    type: string;
    totalUnits: number;
    occupiedUnits: number;
    collectedRent?: number;
    expenses?: number;
    netYield?: number;
  }[];
  expiringLeases?: {
    id: string;
    leaseNumber: string;
    unit: string;
    tenantName: string;
    rentAmount: number;
    escalationRate?: number;
    endDate: string;
    daysLeft: number;
  }[];
  arrearsList?: {
    id: string;
    invoiceNumber: string;
    tenantName: string;
    unit: string;
    totalAmount: number;
    amountPaid: number;
    balance: number;
    dueDate: string | null;
    status: string;
  }[];
  maintenanceQueue?: {
    id: string;
    title: string;
    unit?: string;
    description: string;
    priority: string;
    status: string;
    date: string;
  }[];
  recentTenants?: {
    id: string;
    name: string;
    phone: string;
    email: string;
    status: string;
  }[];
  recentActivities?: {
    id: string;
    type: string;
    description: string;
    status: string;
    date: string;
  }[];
}

const EMPTY_METRICS = {
  managedProperties: 0,
  totalBlocks: 0,
  totalUnits: 0,
  occupiedUnits: 0,
  vacantUnits: 0,
  occupancyRate: 0,
  rentalListingsCount: 0,
  saleListingsCount: 0,
  activeTenants: 0,
  activeLeasesCount: 0,
  expiringIn30Days: 0,
  expiringIn60Days: 0,
  expiringIn90Days: 0,
  expiredActiveLeases: 0,
  monthlyExpectedRent: 0,
  unitRentPotential: 0,
  invoicedThisMonth: 0,
  rentCollectedThisMonth: 0,
  outstandingBalance: 0,
  overdueBalance: 0,
  overdueCount: 0,
  depositsHeld: 0,
  maintenanceExpensesThisMonth: 0,
  operatingExpensesThisMonth: 0,
  totalExpensesThisMonth: 0,
  netRentalIncomeThisMonth: 0,
  openMaintenanceRequests: 0,
  urgentMaintenanceCount: 0,
  inProgressMaintenanceCount: 0,
  completedMaintenanceThisMonth: 0,
  ownersCount: 0,
  scheduledInspectionsCount: 0,
  newInquiries: 0,
  viewingsToConfirm: 0,
  openApplications: 0,
};

export default function PropertyManagementDashboardClient({
  slug,
  companyName,
  currency = "KES",
  hideMoney = false,
  metrics: rawMetrics,
  monthlySeries = [],
  blocksSummary = [],
  expiringLeases = [],
  arrearsList = [],
  maintenanceQueue = [],
  recentTenants = [],
  recentActivities = [],
}: PropertyManagementDashboardProps) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const [refreshing, setRefreshing] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const metrics = { ...EMPTY_METRICS, ...(rawMetrics || {}) };
  const effectiveSlug = slug || "property-management";
  const baseAdmin = `/admin/${effectiveSlug}`;

  const fmt = (val: number) => `${currency} ${Math.round(val || 0).toLocaleString()}`;

  const handleRefresh = () => {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 600);
  };

  const handleSendPayLink = async (feeId: string) => {
    setBusyActionId(feeId);
    setActionToast(null);
    try {
      const res = await fetch(`/api/admin/property/fees/${encodeURIComponent(feeId)}/send-payment-link`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.data?.paymentLink && navigator?.clipboard) {
          await navigator.clipboard.writeText(json.data.paymentLink).catch(() => {});
        }
        setActionToast(json.data?.sent ? "Payment link sent to the tenant, and copied" : json.message || "Payment link copied");
      } else {
        setActionToast(json.message || "Could not send payment link");
      }
    } catch {
      setActionToast("Network error sending payment link");
    } finally {
      setBusyActionId(null);
      setTimeout(() => setActionToast(null), 4000);
    }
  };

  const handleQuickRenew = async (leaseId: string) => {
    setBusyActionId(leaseId);
    setActionToast(null);
    try {
      const res = await fetch(`/api/admin/property/leases/${encodeURIComponent(leaseId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setActionToast(`Lease renewed (${json.data?.leaseNumber || "New term active"})`);
        router.refresh();
      } else {
        setActionToast(json.message || "Failed to renew lease");
      }
    } catch {
      setActionToast("Network error renewing lease");
    } finally {
      setBusyActionId(null);
      setTimeout(() => setActionToast(null), 4000);
    }
  };

  const MONEY_PAGES = ["property-leases", "property-fee-management", "property-reports"];
  const mayOpen = (item: { href: string }) => !hideMoney || !MONEY_PAGES.some((page) => item.href.endsWith(page));

  const requests = [
    { label: "New inquiries", value: metrics.newInquiries, href: `${baseAdmin}/properties-inquiries`, icon: ChatBubbleLeftRightIcon },
    { label: "Viewings to confirm", value: metrics.viewingsToConfirm, href: `${baseAdmin}/properties-showings`, icon: CalendarDaysIcon },
    { label: "Applications to review", value: metrics.openApplications, href: `${baseAdmin}/properties-offers`, icon: ClipboardDocumentCheckIcon },
  ];

  const primaryKpis = [
    {
      title: "Managed Portfolio",
      value: `${metrics.totalBlocks} Blocks`,
      subtitle: `${metrics.managedProperties} listings (${metrics.rentalListingsCount} rent · ${metrics.saleListingsCount} sale)`,
      icon: BuildingOffice2Icon,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60",
      href: `${baseAdmin}/property-blocks`,
    },
    {
      title: "Units & Occupancy",
      value: `${metrics.occupiedUnits} / ${metrics.totalUnits}`,
      subtitle: `${metrics.occupancyRate}% occupied · ${metrics.vacantUnits} vacant`,
      icon: HomeModernIcon,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60",
      href: `${baseAdmin}/property-rooms`,
    },
    {
      title: "Expected Monthly Rent",
      value: fmt(metrics.monthlyExpectedRent),
      subtitle: `From ${metrics.activeLeasesCount} active leases`,
      icon: DocumentTextIcon,
      accent: "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60",
      href: `${baseAdmin}/property-leases`,
    },
    {
      title: "Rent Collected (MTD)",
      value: fmt(metrics.rentCollectedThisMonth),
      subtitle: `Invoiced MTD: ${fmt(metrics.invoicedThisMonth)}`,
      icon: CurrencyDollarIcon,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60",
      href: `${baseAdmin}/property-fee-management`,
    },
    {
      title: "Outstanding & Overdue",
      value: fmt(metrics.outstandingBalance),
      subtitle:
        metrics.overdueCount > 0
          ? `${metrics.overdueCount} overdue (${fmt(metrics.overdueBalance)})`
          : "All open invoices within due date",
      icon: ExclamationTriangleIcon,
      accent:
        metrics.overdueCount > 0
          ? "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60"
          : "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60",
      href: `${baseAdmin}/property-fee-management`,
    },
    {
      title: "Active Leases & Renewals",
      value: metrics.activeLeasesCount,
      subtitle: `${metrics.expiringIn30Days} expiring ≤30d · ${metrics.expiringIn60Days} in 31–60d`,
      icon: KeyIcon,
      accent: "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60",
      href: `${baseAdmin}/property-leases`,
    },
    {
      title: "Open Maintenance",
      value: metrics.openMaintenanceRequests,
      subtitle:
        metrics.urgentMaintenanceCount > 0
          ? `${metrics.urgentMaintenanceCount} urgent · ${metrics.inProgressMaintenanceCount} in progress`
          : `${metrics.completedMaintenanceThisMonth} completed this month`,
      icon: WrenchScrewdriverIcon,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60",
      href: `${baseAdmin}/property-maintenance-requests`,
    },
    {
      title: "Deposits Held (Trust)",
      value: fmt(metrics.depositsHeld),
      subtitle: "Security deposits (excluded from rent income)",
      icon: ShieldCheckIcon,
      accent: "text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60",
      href: `${baseAdmin}/property-leases`,
    },
  ].filter(mayOpen);

  const quickActions = [
    { label: "Add Property", href: `${baseAdmin}/properties`, icon: PlusCircleIcon },
    { label: "Units & Rooms", href: `${baseAdmin}/property-rooms`, icon: HomeModernIcon },
    { label: "Register Tenant", href: `${baseAdmin}/property-residents`, icon: UserGroupIcon },
    { label: "Create Lease", href: `${baseAdmin}/property-leases`, icon: KeyIcon },
    { label: "Record Rent", href: `${baseAdmin}/property-fee-management`, icon: CurrencyDollarIcon },
    { label: "Maintenance Ticket", href: `${baseAdmin}/property-maintenance-requests`, icon: WrenchScrewdriverIcon },
    { label: "Reports & Analytics", href: `${baseAdmin}/property-reports`, icon: ChartBarIcon },
  ].filter(mayOpen);

  const chartOptions: any = useMemo(
    () => ({
      chart: {
        type: "bar",
        toolbar: { show: false },
        background: "transparent",
        fontFamily: "inherit",
      },
      theme: { mode: isDark ? "dark" : "light" },
      colors: ["#6366f1", "#10b981", "#f43f5e"],
      plotOptions: {
        bar: {
          borderRadius: 6,
          columnWidth: "55%",
        },
      },
      dataLabels: { enabled: false },
      stroke: { show: true, width: 2, colors: ["transparent"] },
      xaxis: {
        categories: monthlySeries.map((m) => m.month),
        labels: { style: { colors: isDark ? "#94a3b8" : "#64748b", fontSize: "12px" } },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: {
          style: { colors: isDark ? "#94a3b8" : "#64748b", fontSize: "12px" },
          formatter: (val: number) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`),
        },
      },
      grid: {
        borderColor: isDark ? "#1e293b" : "#e2e8f0",
        strokeDashArray: 4,
      },
      legend: {
        position: "top",
        labels: { colors: isDark ? "#cbd5e1" : "#334155" },
      },
      tooltip: {
        theme: isDark ? "dark" : "light",
        y: { formatter: (val: number) => `${currency} ${val.toLocaleString()}` },
      },
    }),
    [isDark, monthlySeries, currency]
  );

  const chartSeries = useMemo(
    () => [
      { name: "Invoiced Rent", data: monthlySeries.map((m) => m.invoiced) },
      { name: "Collected Rent", data: monthlySeries.map((m) => m.collected) },
      { name: "Property Expenses", data: monthlySeries.map((m) => m.expenses) },
    ],
    [monthlySeries]
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 space-y-8 font-sans">
      {/* Header */}
      <header className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                Property Management
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {metrics.ownersCount} Owners · {metrics.scheduledInspectionsCount} Scheduled Inspections
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {companyName || "Property Operations Overview"}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Real-time portfolio occupancy, rent invoicing &amp; collections, lease expirations, trust deposits, and maintenance operations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleRefresh}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <ArrowPathIcon className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {!hideMoney && (
            <>
            <Link
              href={`${baseAdmin}/property-fee-management`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <CurrencyDollarIcon className="w-4 h-4" />
              Rent Ledger
            </Link>
            <Link
              href={`${baseAdmin}/property-leases`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <DocumentTextIcon className="w-4 h-4" />
              Leases &amp; Owners
            </Link>
            </>
            )}
          </div>
        </div>

        {/* Quick Actions Strip */}
        <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => (
              <Link
                key={action.label}
                href={action.href}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 transition-colors"
              >
                <action.icon className="w-4 h-4" />
                {action.label}
              </Link>
            ))}
          </div>
          {actionToast && (
            <span className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-800">
              {actionToast}
            </span>
          )}
        </div>
      </header>

      {/* What customers are waiting for */}
      <section aria-label="Customer requests" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {requests.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="group flex items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition"
          >
            <span className={`p-2.5 rounded-xl ${item.value > 0 ? "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60" : "text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800"}`}>
              <item.icon className="w-5 h-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-extrabold text-slate-900 dark:text-white">{item.value}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">{item.label}</span>
            </span>
            <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition" />
          </Link>
        ))}
      </section>

      {/* Primary KPI Grid (8 focused metrics) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {primaryKpis.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl ${card.accent}`}>
                <card.icon className="w-5 h-5" />
              </div>
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {card.title}
            </p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Financial Performance & Cashflow Chart */}
      {!hideMoney && (
      <>
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Income &amp; Expenditure Trend (6 Months)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Invoiced rent vs. actual rent collected vs. approved property expenses
              </p>
            </div>
            <Link
              href={`${baseAdmin}/property-reports`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Full Reports &rarr;
            </Link>
          </div>
          {monthlySeries.some((m) => m.invoiced > 0 || m.collected > 0 || m.expenses > 0) ? (
            <Chart options={chartOptions} series={chartSeries} type="bar" height={280} />
          ) : (
            <div className="h-[260px] flex flex-col items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-center p-6">
              <ChartBarIcon className="w-8 h-8 text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No financial transactions yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Generate rent invoices or record property expenses to populate cashflow trends.
              </p>
            </div>
          )}
        </div>

        {/* Financial Reconciliation Breakdown */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Financial Summary (MTD)</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Strict separation of rent, arrears, expenses, and trust deposits
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Expected Rent (Leases)</span>
              <span className="font-semibold text-slate-900 dark:text-white">{fmt(metrics.monthlyExpectedRent)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Invoiced Rent (MTD)</span>
              <span className="font-semibold text-slate-900 dark:text-white">{fmt(metrics.invoicedThisMonth)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Collected Rent (MTD)</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {fmt(metrics.rentCollectedThisMonth)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Operating Expenses</span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                -{fmt(metrics.operatingExpensesThisMonth)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Maintenance Expenses</span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                -{fmt(metrics.maintenanceExpensesThisMonth)}
              </span>
            </div>
            <div className="flex justify-between py-2 bg-slate-50 dark:bg-slate-800/60 px-3 rounded-xl">
              <span className="font-bold text-slate-800 dark:text-slate-200">Net Rental Income (MTD)</span>
              <span
                className={`font-extrabold ${
                  metrics.netRentalIncomeThisMonth >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {fmt(metrics.netRentalIncomeThisMonth)}
              </span>
            </div>
            <div className="flex justify-between pt-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Security Deposits Held (Liability)</span>
              <span className="font-semibold text-cyan-600 dark:text-cyan-400">{fmt(metrics.depositsHeld)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Rent Arrears & Lease Expirations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Rent Collection & Arrears */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Rent Arrears &amp; Open Invoices</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tenants with pending, partial, or overdue balances
              </p>
            </div>
            <Link
              href={`${baseAdmin}/property-fee-management`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Manage Ledger &rarr;
            </Link>
          </div>

          {arrearsList.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {arrearsList.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.tenantName}{" "}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        · Unit {item.unit}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.invoiceNumber} · Due{" "}
                      {item.dueDate ? new Date(item.dueDate).toLocaleDateString() : "N/A"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{fmt(item.balance)}</p>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                          item.status === "OVERDUE"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <button
                      onClick={() => handleSendPayLink(item.id)}
                      disabled={busyActionId === item.id}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold transition disabled:opacity-50"
                    >
                      {busyActionId === item.id ? "Sending..." : "Pay Link"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <CheckCircleIcon className="w-8 h-8 text-emerald-500 mx-auto mb-1.5" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No Outstanding Arrears</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">All generated rent invoices are settled.</p>
            </div>
          )}
        </div>

        {/* Lease & Tenancy Overview */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Lease &amp; Renewal Pipeline</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upcoming expirations requiring renewal or move-out notice
              </p>
            </div>
            <Link
              href={`${baseAdmin}/property-leases`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              View All Leases &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/50">
              <p className="text-lg font-extrabold text-rose-700 dark:text-rose-300">{metrics.expiringIn30Days}</p>
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">≤ 30 Days</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50">
              <p className="text-lg font-extrabold text-amber-700 dark:text-amber-300">{metrics.expiringIn60Days}</p>
              <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">31–60 Days</p>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
              <p className="text-lg font-extrabold text-blue-700 dark:text-blue-300">{metrics.expiringIn90Days}</p>
              <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">61–90 Days</p>
            </div>
          </div>

          {expiringLeases.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {expiringLeases.map((lease) => (
                <div key={lease.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {lease.leaseNumber} · Unit {lease.unit}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {lease.tenantName} · {fmt(lease.rentAmount)}/mo
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-bold ${
                        lease.daysLeft <= 30
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {lease.daysLeft}d left
                    </span>
                    <button
                      onClick={() => handleQuickRenew(lease.id)}
                      disabled={busyActionId === lease.id}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition disabled:opacity-50"
                    >
                      {busyActionId === lease.id
                        ? "..."
                        : `Renew${lease.escalationRate ? ` (+${lease.escalationRate}%)` : ""}`}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <ClockIcon className="w-7 h-7 text-slate-400 mx-auto mb-1" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                No leases expiring in the next 60 days
              </p>
            </div>
          )}
        </div>
      </section>

      </>
      )}

      {/* Maintenance Queue, Portfolio Blocks & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Maintenance Queue */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Maintenance Work Orders</h2>
            <Link
              href={`${baseAdmin}/property-maintenance-requests`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              View All &rarr;
            </Link>
          </div>
          {maintenanceQueue.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {maintenanceQueue.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          item.priority === "HIGH" || item.priority === "URGENT"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {item.priority}
                      </span>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.title} {item.unit ? `· Unit ${item.unit}` : ""}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                      {item.description}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-bold shrink-0 ${
                      item.status === "COMPLETED"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <CheckCircleIcon className="w-8 h-8 text-emerald-500 mx-auto mb-1.5" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Open Work Orders</p>
            </div>
          )}
        </div>

        {/* Portfolio Blocks & Occupancy */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Portfolio Occupancy by Block</h2>
            <Link
              href={`${baseAdmin}/property-blocks`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Blocks &rarr;
            </Link>
          </div>
          {blocksSummary.length > 0 ? (
            <div className="space-y-3">
              {blocksSummary.slice(0, 6).map((block) => {
                const pct = block.totalUnits > 0 ? Math.round((block.occupiedUnits / block.totalUnits) * 100) : 0;
                return (
                  <div key={block.id} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-800 dark:text-slate-200 truncate">
                        {block.name}{" "}
                        <span className="text-slate-400 font-normal">({block.type})</span>
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {block.occupiedUnits}/{block.totalUnits} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div className="bg-indigo-600 dark:bg-indigo-500 h-full rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    {block.netYield !== undefined && (
                      <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Collected: {fmt(block.collectedRent || 0)}</span>
                        <span className={block.netYield >= 0 ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-rose-600 dark:text-rose-400 font-semibold"}>
                          Net Yield: {fmt(block.netYield)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <BuildingOffice2Icon className="w-8 h-8 text-slate-400 mx-auto mb-1.5" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Property Blocks Configured</p>
              <Link
                href={`${baseAdmin}/property-blocks`}
                className="inline-block mt-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Create your first block &rarr;
              </Link>
            </div>
          )}
        </div>

        {/* Recent Activity & Active Tenants */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent Activity</h2>
            <Link
              href={`${baseAdmin}/property-residents`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {metrics.activeTenants} Tenants &rarr;
            </Link>
          </div>
          {recentActivities.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentActivities.map((act) => (
                <div key={act.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{act.type}</p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 truncate">{act.description}</p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{act.date}</span>
                </div>
              ))}
            </div>
          ) : recentTenants.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTenants.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{t.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {t.phone} · {t.email}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">{t.status}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <ClipboardDocumentCheckIcon className="w-8 h-8 text-slate-400 mx-auto mb-1.5" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Recent Activity</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
