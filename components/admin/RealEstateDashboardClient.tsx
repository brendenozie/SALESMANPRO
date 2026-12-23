"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  BuildingOfficeIcon,
  UsersIcon,
  HomeModernIcon,
  CurrencyDollarIcon,
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  BriefcaseIcon,
  ArrowRightIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  BellAlertIcon,
  PlusCircleIcon,
  ChartBarIcon,
  EyeIcon,
  MapPinIcon,
  KeyIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

const Chart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
  loading: () => (
    <div className="h-[260px] w-full bg-slate-100 dark:bg-slate-800/60 animate-pulse rounded-xl" />
  ),
});

export interface Task {
  id: string;
  name: string;
  dueTime: string;
}

export interface ChartData {
  name: string;
  value: number;
}

export interface TopPropertyItem {
  id: string;
  name: string;
  views: number;
  price: number;
  status: string;
  location: string;
  type: string;
}

export interface UpcomingShowingItem {
  id: string;
  propertyName: string;
  clientName: string;
  agentName: string;
  dateTime: string;
}

export interface RecentActivityItem {
  id: string;
  type: string;
  description: string;
  status?: string;
  date: string;
}

export interface AlertItem {
  id: string;
  severity: "warning" | "info" | "urgent";
  title: string;
  detail: string;
  href: string;
}

export interface RealEstateDashboardData {
  currency?: string;
  userName?: string;
  metrics: {
    totalProperties: number;
    activeListings?: number;
    draftListings?: number;
    featuredListings?: number;
    underOfferCount?: number;
    saleListingsCount?: number;
    rentalListingsCount?: number;
    totalAgents: number;
    activeAgents?: number;
    totalClients: number;
    totalInquiries?: number;
    newInquiriesCount?: number;
    inquiriesToday?: number;
    scheduledShowingsCount?: number;
    completedShowingsCount?: number;
    appointmentsToday: number;
    pendingOffersCount?: number;
    acceptedOffersCount?: number;
    closedDealsCount?: number;
    pendingOfferValue?: number;
    closedSalesThisMonth?: number;
    totalClosedSalesVolume?: number;
    activeLeasesCount?: number;
    monthlyExpectedRent?: number;
    expiringLeasesCount?: number;
    maintenanceOpenCount?: number;
    revenueThisMonth: number;
  };
  tasks: Task[];
  salesData: ChartData[];
  acquisitionData: ChartData[];
  categoryDistribution?: ChartData[];
  locationDistribution?: ChartData[];
  topProperties?: TopPropertyItem[];
  upcomingShowings?: UpcomingShowingItem[];
  recentActivities?: RecentActivityItem[];
  alerts?: AlertItem[];
  /** Set for staff without a finance permission. The figures are not sent either. */
  financeHidden?: boolean;
}

type Props = RealEstateDashboardData & {
  slug?: string;
  companyId?: string;
  companyName?: string;
};

function formatCurrency(amount: number, currency = "KES") {
  return `${currency} ${(amount || 0).toLocaleString()}`;
}

function formatCompactMoney(val: number, currency = "KES") {
  if (val >= 1_000_000) return `${currency} ${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${currency} ${(val / 1_000).toFixed(0)}k`;
  return `${currency} ${val}`;
}

export default function RealEstateDashboardClient({
  currency = "KES",
  userName = "",
  companyName,
  metrics = {
    totalProperties: 0,
    totalAgents: 0,
    totalClients: 0,
    revenueThisMonth: 0,
    appointmentsToday: 0,
  },
  tasks = [],
  salesData = [],
  acquisitionData = [],
  categoryDistribution = [],
  locationDistribution = [],
  topProperties = [],
  upcomingShowings = [],
  recentActivities = [],
  alerts = [],
  financeHidden = false,
  slug,
}: Props) {
  const { resolvedTheme } = useTheme();
  const [domDark, setDomDark] = useState(false);

  // Sync with global AdminLayout dark class & next-themes without adding any local toggle
  useEffect(() => {
    const syncDomDark = () => {
      if (typeof document !== "undefined") {
        setDomDark(document.documentElement.classList.contains("dark"));
      }
    };
    syncDomDark();
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(syncDomDark);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const isDark = resolvedTheme === "dark" || domDark;
  const baseAdmin = slug ? `/admin/${slug}` : "/admin";

  const firstName = userName ? userName.split(" ")[0] : "Admin";
  const axisLabelColor = isDark ? "#94a3b8" : "#64748b";
  const gridBorderColor = isDark ? "#1e293b" : "#e2e8f0";

  // 1. 6-Month Closed Sales Volume (Area Chart)
  const hasSalesTrend = salesData.some((d) => d.value > 0);
  const salesChartConfig = useMemo(
    () => ({
      series: [
        {
          name: "Closed Sales Volume",
          data: salesData.map((d) => d.value),
        },
      ],
      options: {
        chart: {
          type: "area",
          toolbar: { show: false },
          zoom: { enabled: false },
          background: "transparent",
          foreColor: axisLabelColor,
        },
        theme: { mode: isDark ? "dark" : "light" },
        colors: ["#0d9488"],
        dataLabels: { enabled: false },
        stroke: { curve: "smooth", width: 3 },
        fill: {
          type: "gradient",
          gradient: {
            shadeIntensity: 1,
            opacityFrom: 0.4,
            opacityTo: 0.05,
            stops: [15, 100],
          },
        },
        xaxis: {
          categories: salesData.map((d) => d.name),
          axisBorder: { show: false },
          axisTicks: { show: false },
          labels: { style: { colors: axisLabelColor } },
        },
        yaxis: {
          labels: {
            style: { colors: axisLabelColor },
            formatter: (val: number) => formatCompactMoney(val, currency),
          },
        },
        grid: { borderColor: gridBorderColor, strokeDashArray: 4 },
        tooltip: {
          theme: isDark ? "dark" : "light",
          y: { formatter: (val: number) => formatCurrency(val, currency) },
        },
      } as any,
    }),
    [salesData, isDark, axisLabelColor, gridBorderColor, currency]
  );

  // 2. Lead-to-Close Conversion Funnel (Horizontal Bar)
  const hasFunnelData = acquisitionData.some((d) => d.value > 0);
  const funnelChartConfig = useMemo(
    () => ({
      series: [
        {
          name: "Count",
          data: acquisitionData.map((d) => d.value),
        },
      ],
      options: {
        chart: {
          type: "bar",
          toolbar: { show: false },
          background: "transparent",
          foreColor: axisLabelColor,
        },
        theme: { mode: isDark ? "dark" : "light" },
        plotOptions: {
          bar: {
            borderRadius: 6,
            horizontal: true,
            distributed: true,
            barHeight: "58%",
          },
        },
        colors: ["#0284c7", "#0d9488", "#f59e0b", "#10b981"],
        dataLabels: {
          enabled: true,
          formatter: (val: number) => val.toLocaleString(),
        },
        xaxis: {
          categories: acquisitionData.map((d) => d.name),
          labels: { style: { colors: axisLabelColor } },
        },
        yaxis: {
          labels: { style: { colors: axisLabelColor } },
        },
        legend: { show: false },
        grid: { borderColor: gridBorderColor, strokeDashArray: 4 },
        tooltip: { theme: isDark ? "dark" : "light" },
      } as any,
    }),
    [acquisitionData, isDark, axisLabelColor, gridBorderColor]
  );

  // 3. Category Distribution Donut
  const hasCategoryData = categoryDistribution.some((d) => d.value > 0);
  const categoryChartConfig = useMemo(
    () => ({
      series: categoryDistribution.map((d) => d.value),
      options: {
        chart: {
          type: "donut",
          background: "transparent",
          foreColor: axisLabelColor,
        },
        theme: { mode: isDark ? "dark" : "light" },
        labels: categoryDistribution.map((d) => d.name),
        colors: ["#0d9488", "#0284c7", "#6366f1", "#f59e0b", "#ec4899", "#64748b"],
        legend: {
          position: "bottom",
          labels: { colors: axisLabelColor },
        },
        stroke: { colors: [isDark ? "#0f172a" : "#ffffff"] },
        dataLabels: { enabled: true },
        tooltip: { theme: isDark ? "dark" : "light" },
      } as any,
    }),
    [categoryDistribution, isDark, axisLabelColor]
  );

  const kpiCards = [
    {
      title: "Active Listings",
      value: metrics.activeListings ?? metrics.totalProperties,
      subtitle: `${metrics.totalProperties} total (${metrics.draftListings ?? 0} unpublished)`,
      icon: BuildingOfficeIcon,
      iconClasses: "bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400",
      href: `${baseAdmin}/properties`,
    },
    {
      title: "New Inquiries",
      value: metrics.newInquiriesCount ?? 0,
      subtitle: `${metrics.totalInquiries ?? 0} total • ${metrics.inquiriesToday ?? 0} today`,
      icon: ChatBubbleLeftRightIcon,
      iconClasses: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
      href: `${baseAdmin}/properties-inquiries`,
    },
    {
      title: "Scheduled Showings",
      value: metrics.scheduledShowingsCount ?? metrics.appointmentsToday,
      subtitle: `${metrics.appointmentsToday} today • ${metrics.completedShowingsCount ?? 0} completed`,
      icon: CalendarDaysIcon,
      iconClasses: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
      href: `${baseAdmin}/properties-showings`,
    },
    {
      title: "Pending Offers",
      value: metrics.pendingOffersCount ?? 0,
      subtitle: `${metrics.underOfferCount ?? 0} properties under offer`,
      icon: DocumentTextIcon,
      iconClasses: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
      href: `${baseAdmin}/properties-offers`,
    },
    {
      title: "Active Agents",
      value: metrics.activeAgents ?? metrics.totalAgents,
      subtitle: `${metrics.totalAgents} registered agents`,
      icon: UsersIcon,
      iconClasses: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
      href: `${baseAdmin}/properties-agents`,
    },
    {
      title: "Clients & Leads",
      value: metrics.totalClients,
      subtitle: "Registered buyers & prospects",
      icon: HomeModernIcon,
      iconClasses: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400",
      href: `${baseAdmin}/consumers`,
    },
  ];

  const quickActions = [
    { label: "Manage Properties", href: `${baseAdmin}/properties`, icon: PlusCircleIcon, primary: true },
    { label: "View Inquiries", href: `${baseAdmin}/properties-inquiries`, icon: ChatBubbleLeftRightIcon, primary: false },
    { label: "Schedule Showing", href: `${baseAdmin}/properties-showings`, icon: CalendarDaysIcon, primary: false },
    { label: "Offers & Contracts", href: `${baseAdmin}/properties-offers`, icon: DocumentTextIcon, primary: false },
    { label: "Agents", href: `${baseAdmin}/properties-agents`, icon: UsersIcon, primary: false },
    { label: "Reports", href: `${baseAdmin}/properties-reports`, icon: ChartBarIcon, primary: false },
  ];

  const inquiryToShowingRate =
    (metrics.totalInquiries ?? 0) > 0
      ? Math.round(((metrics.scheduledShowingsCount ?? 0) + (metrics.completedShowingsCount ?? 0)) / (metrics.totalInquiries ?? 1) * 100)
      : 0;

  const showingToDealRate =
    ((metrics.scheduledShowingsCount ?? 0) + (metrics.completedShowingsCount ?? 0)) > 0
      ? Math.round(
          ((metrics.closedDealsCount ?? 0) /
            ((metrics.scheduledShowingsCount ?? 0) + (metrics.completedShowingsCount ?? 0))) *
            100
        )
      : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header & Quick Actions */}
        <header className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                {companyName || "Real Estate Operations"}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1">
                Welcome back, {firstName}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Portfolio inventory, buyer pipeline, scheduled showings, and separated sales vs rental financials.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {quickActions.map((action) => (
                <Link
                  key={action.label}
                  href={action.href}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    action.primary
                      ? "bg-teal-600 hover:bg-teal-700 text-white shadow-sm"
                      : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <action.icon className="w-4 h-4" />
                  {action.label}
                </Link>
              ))}
            </div>
          </div>
        </header>

        {/* Financial Overview (Separated Sales vs Recurring Rental vs Invoiced vs Pipeline) */}
        {!financeHidden && <section aria-label="Financial Overview" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Link
            href={`${baseAdmin}/properties-offers`}
            className="group p-5 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-sm hover:shadow-md transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-100">
                Closed Sales (MTD)
              </span>
              <CurrencyDollarIcon className="w-5 h-5 text-teal-100" />
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold mt-2">
              {formatCurrency(metrics.closedSalesThisMonth ?? 0, currency)}
            </p>
            <p className="text-xs text-teal-100 mt-2 flex items-center justify-between">
              <span>{metrics.closedDealsCount ?? 0} closed contracts all-time</span>
              <ArrowRightIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </p>
          </Link>

          <Link
            href={`${baseAdmin}/companyPaymentsDashboard`}
            className="group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-teal-500/50 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Paid Invoices (MTD)
              </span>
              <CheckCircleIcon className="w-5 h-5 text-emerald-500" />
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
              {formatCurrency(metrics.revenueThisMonth ?? 0, currency)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 flex items-center justify-between">
              <span>Settled payments this month</span>
              <ArrowRightIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </p>
          </Link>

          <Link
            href={`${baseAdmin}/property-leases`}
            className="group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-sky-500/50 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Rent Roll
              </span>
              <KeyIcon className="w-5 h-5 text-sky-500" />
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
              {formatCurrency(metrics.monthlyExpectedRent ?? 0, currency)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 flex items-center justify-between">
              <span>{metrics.activeLeasesCount ?? 0} active leases (expected/mo)</span>
              <ArrowRightIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </p>
          </Link>

          <Link
            href={`${baseAdmin}/properties-offers`}
            className="group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-amber-500/50 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pending Offer Pipeline
              </span>
              <DocumentTextIcon className="w-5 h-5 text-amber-500" />
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
              {formatCurrency(metrics.pendingOfferValue ?? 0, currency)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 flex items-center justify-between">
              <span>{metrics.pendingOffersCount ?? 0} pending • {metrics.acceptedOffersCount ?? 0} accepted</span>
              <ArrowRightIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </p>
          </Link>
        </section>}

        {/* Operational KPI Grid */}
        <section aria-label="Operational KPIs" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {kpiCards.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm hover:border-teal-500/50 transition-all flex items-start justify-between gap-4"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {card.title}
                </p>
                <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1.5">
                  {card.value.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{card.subtitle}</p>
              </div>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconClasses}`}>
                <card.icon className="w-6 h-6" />
              </div>
            </Link>
          ))}
        </section>

        {/* Actionable Alerts */}
        {alerts.length > 0 && (
          <section
            aria-label="Actionable Alerts"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                <BellAlertIcon className="w-4 h-4 text-amber-500" /> Attention Required
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">{alerts.length} items</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {alerts.map((alert) => {
                const badgeStyle =
                  alert.severity === "urgent"
                    ? "border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30"
                    : alert.severity === "warning"
                      ? "border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30"
                      : "border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30";
                const IconComp =
                  alert.severity === "info" ? InformationCircleIcon : ExclamationTriangleIcon;
                const iconColor =
                  alert.severity === "urgent"
                    ? "text-rose-600 dark:text-rose-400"
                    : alert.severity === "warning"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-sky-600 dark:text-sky-400";

                return (
                  <Link
                    key={alert.id}
                    href={`${baseAdmin}${alert.href}`}
                    className={`p-3.5 rounded-xl border ${badgeStyle} hover:opacity-90 transition-opacity flex items-start gap-3`}
                  >
                    <IconComp className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{alert.title}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">{alert.detail}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Charts & Pipeline */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white">Closed Sales Volume (6 Months)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Monthly closed offer contracts ({formatCurrency(metrics.totalClosedSalesVolume ?? 0, currency)} total)
                </p>
              </div>
              <Link
                href={`${baseAdmin}/properties-reports`}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                Full Report →
              </Link>
            </div>
            {hasSalesTrend ? (
              <Chart options={salesChartConfig.options} series={salesChartConfig.series} type="area" height={270} />
            ) : (
              <div className="h-[270px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <ChartBarIcon className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No closed sales recorded yet</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                  Closed offers from Offers & Contracts will appear here automatically.
                </p>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-slate-900 dark:text-white">Lead-to-Close Funnel</h3>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {inquiryToShowingRate}% → showing
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Showing to closed deal conversion: {showingToDealRate}%
            </p>
            {hasFunnelData ? (
              <Chart options={funnelChartConfig.options} series={funnelChartConfig.series} type="bar" height={240} />
            ) : (
              <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <UsersIcon className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No pipeline activity yet</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                  Inquiries, showings, and offers will populate your conversion funnel.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Inventory Mix, Locations, & Top Viewed Properties */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Category & Sale vs Rent Breakdown */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white">Portfolio Mix</h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {metrics.saleListingsCount ?? 0} Sale • {metrics.rentalListingsCount ?? 0} Rental
              </span>
            </div>
            {hasCategoryData ? (
              <Chart options={categoryChartConfig.options} series={categoryChartConfig.series} type="donut" height={250} />
            ) : (
              <div className="h-[250px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <BuildingOfficeIcon className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No properties listed</p>
                <Link
                  href={`${baseAdmin}/properties`}
                  className="mt-2 text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                >
                  Add your first property →
                </Link>
              </div>
            )}
          </div>

          {/* Properties by Location */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPinIcon className="w-4 h-4 text-teal-500" /> Top Locations
              </h3>
              <Link
                href={`${baseAdmin}/locations`}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                Manage
              </Link>
            </div>
            {locationDistribution.length > 0 ? (
              <div className="space-y-3">
                {locationDistribution.map((loc) => {
                  const pct =
                    metrics.totalProperties > 0
                      ? Math.round((loc.value / metrics.totalProperties) * 100)
                      : 0;
                  return (
                    <div key={loc.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{loc.name}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {loc.value} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-teal-500 rounded-full" style={{ width: `${Math.max(pct, 4)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No location data available yet.
              </p>
            )}
          </div>

          {/* Most Viewed Properties */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <EyeIcon className="w-4 h-4 text-sky-500" /> Most Viewed Properties
              </h3>
              <Link
                href={`${baseAdmin}/properties`}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                View All
              </Link>
            </div>
            {topProperties.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {topProperties.map((prop) => (
                  <div key={prop.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{prop.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {prop.location} • {formatCurrency(prop.price, currency)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {prop.views.toLocaleString()} views
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No property views tracked yet.
              </p>
            )}
          </div>
        </div>

        {/* Upcoming Showings, Recent Activity, & Today's Tasks */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Upcoming Showings */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarDaysIcon className="w-4 h-4 text-amber-500" /> Upcoming Showings
              </h3>
              <Link
                href={`${baseAdmin}/properties-showings`}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                Manage
              </Link>
            </div>
            {upcomingShowings.length > 0 ? (
              <div className="space-y-3">
                {upcomingShowings.map((showing) => (
                  <div
                    key={showing.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                  >
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {showing.propertyName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {showing.clientName} • Agent: {showing.agentName}
                    </p>
                    <p className="text-[11px] font-medium text-teal-600 dark:text-teal-400 mt-1">
                      {new Date(showing.dateTime).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No upcoming showings in the next 7 days.
              </p>
            )}
          </div>

          {/* Recent Activity */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white">Recent Activity</h3>
              <Link
                href={`${baseAdmin}/properties-inquiries`}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                Inquiries
              </Link>
            </div>
            {recentActivities.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentActivities.slice(0, 5).map((act) => (
                  <div key={act.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-teal-600 dark:text-teal-400">{act.type}</p>
                      <p className="text-sm text-slate-700 dark:text-slate-200 truncate">{act.description}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                      {new Date(act.date).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No recent activity recorded yet.
              </p>
            )}
          </div>

          {/* Focus Today (Tasks) */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BriefcaseIcon className="w-4 h-4 text-orange-500" /> Focus Today
              </h3>
              <span className="text-xs font-bold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-500/15 px-2.5 py-0.5 rounded-full">
                {tasks.length} Pending
              </span>
            </div>
            {tasks.length > 0 ? (
              <div className="space-y-2.5">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border-l-4 border-orange-400 flex justify-between items-center gap-2"
                  >
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{task.name}</span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-400 font-bold uppercase shrink-0">
                      {task.dueTime}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No pending tasks assigned for today.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
