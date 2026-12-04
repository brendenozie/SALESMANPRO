"use client";

import React from "react";
import Link from "next/link";
import {
  TruckIcon,
  ClipboardDocumentCheckIcon,
  CurrencyDollarIcon,
  WrenchScrewdriverIcon,
  ChartBarIcon,
  ArrowRightIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
  PlusCircleIcon,
  DocumentTextIcon,
  SparklesIcon,
  CheckCircleIcon,
  BanknotesIcon,
} from "@heroicons/react/24/outline";

interface SalesTrendPoint {
  month: string;
  units: number;
  revenue: number;
}

interface AutomotiveDashboardData {
  companyName?: string;
  currency?: string;
  metrics?: {
    totalVehicles: number;
    availableVehicles: number;
    reservedVehicles: number;
    soldVehicles: number;
    underInspectionVehicles: number;
    unpublishedVehicles: number;
    activeListings: number;
    vehiclesSold: number;
    revenueThisMonth: number;
    pendingPaymentsCount: number;
    pendingPaymentsAmount: number;
    cancelledSalesMonth: number;
    conversionRate: number;
    inventoryRetailValue: number;
    activeEnquiries: number;
    newEnquiries: number;
    pendingFollowUps: number;
    leadsCount: number;
    scheduledTestDrives: number;
    overdueTestDrives: number;
    completedTestDrives: number;
    pendingOffers: number;
    acceptedOffers: number;
    serviceBookingsToday: number;
    activeJobCards: number;
    ageingInventoryCount: number;
    incompleteListingsCount: number;
  };
  inventoryIntelligence?: {
    topMakes: { make: string; count: number }[];
    conditionBreakdown: { condition: string; count: number }[];
    ageingVehicles: { id: string; name: string; daysInStock: number; price: number }[];
    incompleteVehicles: {
      id: string;
      name: string;
      missingImages: boolean;
      missingPrice: boolean;
      missingSpecs: boolean;
    }[];
  };
  pipeline?: {
    newEnquiries: number;
    contactedProspects: number;
    testDrivesScheduled: number;
    testDrivesCompleted: number;
    offersPending: number;
    offersAccepted: number;
    closedSalesSixMonths: number;
  };
  recentEnquiries?: {
    id: string;
    clientName: string;
    vehicleName: string;
    status: string;
    agentName: string;
    ageDays: number;
  }[];
  upcomingAppointments?: {
    id: string;
    vehicleName: string;
    clientName: string;
    agentName: string;
    dateTime: string;
    isOverdue: boolean;
  }[];
  recentTransactions?: {
    id: string;
    customerName: string;
    amount: number;
    status: string;
    paymentStatus: string;
    createdAt: string;
  }[];
  recentActivity?: {
    id: string;
    type: string;
    title: string;
    subtitle: string;
    timestamp: string;
  }[];
  tasks?: {
    id: string;
    name: string;
    dueDate: string;
    dueTime: string;
  }[];
  charts?: {
    salesTrend: SalesTrendPoint[] | number[];
    inventoryBreakdown: { type: string; count: number }[];
  };
}

type Props = AutomotiveDashboardData & {
  slug: string;
};

const formatMoney = (amount: number, currency = "KES") => {
  try {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount || 0);
  } catch {
    return `${currency} ${(amount || 0).toLocaleString()}`;
  }
};

export default function AutomotiveDashboardClient({
  slug,
  companyName,
  currency = "KES",
  metrics,
  inventoryIntelligence,
  pipeline,
  recentEnquiries = [],
  upcomingAppointments = [],
  recentTransactions = [],
  recentActivity = [],
  tasks = [],
  charts,
}: Props) {
  const adminSlug = slug || "automotive";

  const m = {
    totalVehicles: 0,
    availableVehicles: 0,
    reservedVehicles: 0,
    soldVehicles: 0,
    underInspectionVehicles: 0,
    unpublishedVehicles: 0,
    activeListings: 0,
    vehiclesSold: 0,
    revenueThisMonth: 0,
    pendingPaymentsCount: 0,
    pendingPaymentsAmount: 0,
    cancelledSalesMonth: 0,
    conversionRate: 0,
    inventoryRetailValue: 0,
    activeEnquiries: 0,
    newEnquiries: 0,
    pendingFollowUps: 0,
    leadsCount: 0,
    scheduledTestDrives: 0,
    overdueTestDrives: 0,
    completedTestDrives: 0,
    pendingOffers: 0,
    acceptedOffers: 0,
    serviceBookingsToday: 0,
    activeJobCards: 0,
    ageingInventoryCount: 0,
    incompleteListingsCount: 0,
    ...(metrics || {}),
  };

  const rawTrend = charts?.salesTrend || [];
  const salesTrend: SalesTrendPoint[] = rawTrend.map((pt, idx) =>
    typeof pt === "number"
      ? { month: `M${idx + 1}`, units: pt, revenue: 0 }
      : pt,
  );
  const maxUnits = Math.max(...salesTrend.map((p) => p.units), 1);
  const maxRev = Math.max(...salesTrend.map((p) => p.revenue), 1);

  const inventoryBreakdown = charts?.inventoryBreakdown || [];
  const totalBreakdown = inventoryBreakdown.reduce((acc, item) => acc + item.count, 0);

  const alerts: { label: string; count: number; href: string; tone: "rose" | "amber" | "blue" }[] = [];
  if (m.overdueTestDrives > 0) {
    alerts.push({
      label: "Overdue test drives",
      count: m.overdueTestDrives,
      href: `/admin/${adminSlug}/showings`,
      tone: "rose",
    });
  }
  if (m.newEnquiries > 0) {
    alerts.push({
      label: "Unread enquiries",
      count: m.newEnquiries,
      href: `/admin/${adminSlug}/inquiries`,
      tone: "blue",
    });
  }
  if (m.pendingPaymentsCount > 0) {
    alerts.push({
      label: `Pending payments (${formatMoney(m.pendingPaymentsAmount, currency)})`,
      count: m.pendingPaymentsCount,
      href: `/admin/${adminSlug}/companyPaymentsDashboard`,
      tone: "amber",
    });
  }
  if (m.ageingInventoryCount > 0) {
    alerts.push({
      label: "Ageing stock (>30 days)",
      count: m.ageingInventoryCount,
      href: `/admin/${adminSlug}/vehicles?filter=ageing`,
      tone: "amber",
    });
  }
  if (m.incompleteListingsCount > 0) {
    alerts.push({
      label: "Incomplete listings",
      count: m.incompleteListingsCount,
      href: `/admin/${adminSlug}/vehicles?filter=incomplete`,
      tone: "rose",
    });
  }

  const kpiCards = [
    {
      title: "Available Inventory",
      value: `${m.availableVehicles} / ${m.totalVehicles}`,
      subtitle: `${m.reservedVehicles} reserved • ${m.underInspectionVehicles} inspection`,
      meta: `Stock value: ${formatMoney(m.inventoryRetailValue, currency)}`,
      icon: TruckIcon,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10",
      href: `/admin/${adminSlug}/vehicles`,
    },
    {
      title: "Revenue (MTD)",
      value: formatMoney(m.revenueThisMonth, currency),
      subtitle: `${m.vehiclesSold} units sold this month`,
      meta: m.pendingPaymentsCount > 0 ? `${m.pendingPaymentsCount} pending payment(s)` : "All payments settled",
      icon: CurrencyDollarIcon,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10",
      href: `/admin/${adminSlug}/sales`,
    },
    {
      title: "Active Enquiries",
      value: m.activeEnquiries,
      subtitle: `${m.newEnquiries} new • ${m.pendingFollowUps} follow-up`,
      meta: `${m.conversionRate}% lead-to-sale conversion`,
      icon: ChatBubbleLeftRightIcon,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10",
      href: `/admin/${adminSlug}/inquiries`,
    },
    {
      title: "Test Drives & Offers",
      value: m.scheduledTestDrives,
      subtitle: `${m.pendingOffers} pending offers • ${m.acceptedOffers} accepted`,
      meta: m.overdueTestDrives > 0 ? `${m.overdueTestDrives} overdue` : "Schedule on track",
      icon: CalendarDaysIcon,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10",
      href: `/admin/${adminSlug}/showings`,
    },
    {
      title: "Service & Job Cards",
      value: m.activeJobCards,
      subtitle: `${m.serviceBookingsToday} service booking(s) today`,
      meta: `${m.unpublishedVehicles} unpublished / draft`,
      icon: WrenchScrewdriverIcon,
      accent: "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10",
      href: `/admin/${adminSlug}/job-cards`,
    },
  ];

  const pipelineStages = [
    { label: "New Enquiries", count: pipeline?.newEnquiries ?? m.newEnquiries, href: `/admin/${adminSlug}/inquiries` },
    { label: "Contacted", count: pipeline?.contactedProspects ?? 0, href: `/admin/${adminSlug}/inquiries` },
    { label: "Test Drives", count: pipeline?.testDrivesScheduled ?? m.scheduledTestDrives, href: `/admin/${adminSlug}/showings` },
    { label: "Offers Pending", count: pipeline?.offersPending ?? m.pendingOffers, href: `/admin/${adminSlug}/offers` },
    { label: "Accepted / Closed", count: (pipeline?.offersAccepted ?? 0) + (pipeline?.closedSalesSixMonths ?? 0), href: `/admin/${adminSlug}/sales` },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 space-y-6 transition-colors duration-300">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header & Quick Actions */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 border border-orange-200 dark:border-orange-500/30">
                <SparklesIcon className="w-3.5 h-3.5" /> Automotive Operations Hub
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {companyName || "Dealership Operations"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Live inventory, enquiry pipeline, test drives, sales performance, and service bay overview.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href={`/admin/${adminSlug}/vehicles`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <PlusCircleIcon className="w-4 h-4" />
              Manage Vehicles
            </Link>
            <Link
              href={`/admin/${adminSlug}/showings`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-sm font-semibold transition-colors"
            >
              <CalendarDaysIcon className="w-4 h-4" />
              Test Drives
            </Link>
            <Link
              href={`/admin/${adminSlug}/offers`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-sm font-semibold transition-colors"
            >
              <DocumentTextIcon className="w-4 h-4" />
              Offers & Contracts
            </Link>
          </div>
        </header>

        {/* Attention Required Alerts */}
        {alerts.length > 0 && (
          <section aria-label="Attention Required" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              <ExclamationTriangleIcon className="w-4 h-4 text-amber-500" />
              Attention Required
            </div>
            <div className="flex flex-wrap gap-2.5">
              {alerts.map((alert) => {
                const toneClasses =
                  alert.tone === "rose"
                    ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30 dark:hover:bg-rose-500/20"
                    : alert.tone === "amber"
                      ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30 dark:hover:bg-amber-500/20"
                      : "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/30 dark:hover:bg-blue-500/20";
                return (
                  <Link
                    key={alert.label}
                    href={alert.href}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${toneClasses}`}
                  >
                    <span className="px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-slate-950/60 font-bold">
                      {alert.count}
                    </span>
                    <span>{alert.label}</span>
                    <ArrowRightIcon className="w-3.5 h-3.5" />
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Business Overview KPIs */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-orange-300 dark:hover:border-orange-500/40 transition-all flex flex-col justify-between"
              >
                <div className="flex items-start justify-between">
                  <div className={`p-2.5 rounded-xl ${card.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-orange-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {card.title}
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 truncate">
                    {card.value}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{card.subtitle}</p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">{card.meta}</p>
                </div>
              </Link>
            );
          })}
        </section>

        {/* Sales Performance & Inventory Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 6-Month Sales & Revenue Trend */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ChartBarIcon className="w-5 h-5 text-orange-500" />
                  6-Month Sales & Revenue Trend
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Calculated from qualifying completed/shipped orders ({m.cancelledSalesMonth} cancelled this month).
                </p>
              </div>
              <Link
                href={`/admin/${adminSlug}/sales`}
                className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
              >
                Sales Report <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>

            {salesTrend.length > 0 ? (
              <div className="grid grid-cols-6 gap-3 items-end h-48 pt-4">
                {salesTrend.map((point) => {
                  const barHeight = point.revenue > 0
                    ? Math.max(10, Math.round((point.revenue / maxRev) * 100))
                    : point.units > 0
                      ? Math.max(10, Math.round((point.units / maxUnits) * 100))
                      : 4;
                  return (
                    <div key={point.month} className="flex flex-col items-center h-full justify-end group">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 opacity-80 group-hover:opacity-100">
                        {point.units}u
                      </span>
                      <div
                        className="w-full max-w-[44px] bg-orange-500/85 dark:bg-orange-500 rounded-t-lg transition-all group-hover:bg-orange-600"
                        style={{ height: `${barHeight}%` }}
                        title={`${point.month}: ${point.units} units, ${formatMoney(point.revenue, currency)}`}
                      />
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-2">
                        {point.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No sales trend data recorded yet.
              </div>
            )}
          </div>

          {/* Inventory Intelligence */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <TruckIcon className="w-5 h-5 text-blue-500" />
                  Inventory Mix
                </h2>
                <Link
                  href={`/admin/${adminSlug}/vehicles`}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  View All
                </Link>
              </div>

              {inventoryBreakdown.length > 0 ? (
                <ul className="space-y-3">
                  {inventoryBreakdown.map((item) => {
                    const pct = totalBreakdown ? Math.round((item.count / totalBreakdown) * 100) : 0;
                    return (
                      <li key={item.type} className="space-y-1">
                        <div className="flex justify-between text-xs font-medium">
                          <span className="text-slate-700 dark:text-slate-200 truncate">{item.type}</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-4">No vehicle categories yet.</p>
              )}
            </div>

            {/* Condition & Top Makes */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              {inventoryIntelligence?.topMakes && inventoryIntelligence.topMakes.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                    Top Makes
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {inventoryIntelligence.topMakes.map((mk) => (
                      <span
                        key={mk.make}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                      >
                        {mk.make} ({mk.count})
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {inventoryIntelligence?.conditionBreakdown && inventoryIntelligence.conditionBreakdown.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                    By Condition
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {inventoryIntelligence.conditionBreakdown.map((c) => (
                      <span
                        key={c.condition}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      >
                        {c.condition}: {c.count}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Enquiry-to-Sale Pipeline */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Enquiry-to-Sale Pipeline
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {m.leadsCount} CRM Leads • {m.conversionRate}% Conversion
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {pipelineStages.map((stage, idx) => (
              <Link
                key={stage.label}
                href={stage.href}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 hover:border-orange-400 dark:hover:border-orange-500/50 transition-colors"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Step {idx + 1}
                </div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                  {stage.count}
                </div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                  {stage.label}
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Operational Queues: Enquiries, Test Drives, Transactions & Activity */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upcoming & Overdue Test Drives */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarDaysIcon className="w-5 h-5 text-amber-500" />
                Test Drives & Viewings
              </h2>
              <Link
                href={`/admin/${adminSlug}/showings`}
                className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
              >
                Manage Schedule <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            {upcomingAppointments.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingAppointments.map((apt) => (
                  <li key={apt.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {apt.vehicleName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {apt.clientName} • Agent: {apt.agentName}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          apt.isOverdue
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                        }`}
                      >
                        {apt.isOverdue ? "Overdue" : "Scheduled"}
                      </span>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                        {new Date(apt.dateTime).toLocaleDateString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No upcoming test drives scheduled.
              </p>
            )}
          </div>

          {/* Recent Enquiries */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ChatBubbleLeftRightIcon className="w-5 h-5 text-indigo-500" />
                Recent Enquiries
              </h2>
              <Link
                href={`/admin/${adminSlug}/inquiries`}
                className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
              >
                All Enquiries <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            {recentEnquiries.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentEnquiries.map((inq) => (
                  <li key={inq.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {inq.clientName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {inq.vehicleName} • {inq.agentName}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {inq.status}
                      </span>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                        {inq.ageDays === 0 ? "Today" : `${inq.ageDays}d ago`}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No enquiries received yet.
              </p>
            )}
          </div>
        </section>

        {/* Recent Transactions & Activity Feed */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Transactions */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BanknotesIcon className="w-5 h-5 text-emerald-500" />
                Recent Transactions
              </h2>
              <Link
                href={`/admin/${adminSlug}/companyPaymentsDashboard`}
                className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
              >
                Payments <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            {recentTransactions.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentTransactions.map((tx) => (
                  <li key={tx.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {tx.customerName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Order: {tx.status} • Payment: {tx.paymentStatus}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatMoney(tx.amount, currency)}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        {new Date(tx.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No transactions recorded yet.
              </p>
            )}
          </div>

          {/* Recent Activity & Tasks */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ClockIcon className="w-5 h-5 text-teal-500" />
                Recent Activity & Tasks
              </h2>
              <Link
                href={`/admin/${adminSlug}/tasks`}
                className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
              >
                View Tasks <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>

            {tasks.length > 0 && (
              <div className="mb-4 space-y-2">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20"
                  >
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2 truncate">
                      <CheckCircleIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                      {task.name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 flex-shrink-0 ml-2">
                      {task.dueDate} • {task.dueTime}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {recentActivity.length > 0 ? (
              <ul className="space-y-3">
                {recentActivity.slice(0, 5).map((ev) => (
                  <li key={ev.id} className="flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{ev.title}</p>
                      <p className="text-slate-500 dark:text-slate-400 truncate">{ev.subtitle}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 flex-shrink-0">
                      {new Date(ev.timestamp).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No recent activity recorded yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
