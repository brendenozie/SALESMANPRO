"use client";

import React, { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  CalendarDaysIcon,
  TicketIcon,
  UsersIcon,
  BanknotesIcon,
  QrCodeIcon,
  ArrowRightIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  ShieldExclamationIcon,
  BoltIcon,
  ArrowPathIcon,
  ChartBarIcon,
  CheckBadgeIcon,
  ClockIcon,
  MapPinIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import type {
  DashboardRange,
  EventDashboardData,
} from "@/lib/events/dashboardData";

const ApexCharts = dynamic(() => import("react-apexcharts"), { ssr: false });

type Props = Partial<EventDashboardData> & {
  slug?: string;
};

const RANGE_OPTIONS: { value: DashboardRange; label: string }[] = [
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
  { value: "all", label: "All Time" },
];

export default function EventDashboardClient(initialProps: Props) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const companySlug = initialProps.slug || "";
  const baseAdmin = companySlug ? `/admin/${companySlug}` : "/admin";

  const [data, setData] = useState<Partial<EventDashboardData>>(initialProps);
  const [range, setRange] = useState<DashboardRange>(initialProps.range || "30d");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRangeChange = useCallback(
    async (nextRange: DashboardRange) => {
      setRange(nextRange);
      if (!companySlug) return;
      setIsRefreshing(true);
      try {
        const res = await fetch(
          `/api/admin/dashboard/events/${encodeURIComponent(companySlug)}?range=${nextRange}`,
        );
        if (res.ok) {
          const json = await res.json();
          if (json?.data) {
            setData(json.data);
          }
        }
      } catch (e) {
        console.error("Failed to refresh event dashboard:", e);
      } finally {
        setIsRefreshing(false);
      }
    },
    [companySlug],
  );

  const currency = data.currency || "KES";
  const kpis = data.kpis || {
    totalEvents: data.totalEvents || 0,
    publishedEvents: 0,
    draftEvents: 0,
    postponedEvents: 0,
    upcomingEvents: data.upcomingEvents || 0,
    liveEvents: 0,
    completedEvents: 0,
    cancelledEvents: 0,
    totalCapacity: 0,
    totalTicketsSold: data.totalTicketsSold || 0,
    availableInventory: 0,
    totalAttendees: 0,
    checkedInCount: 0,
    pendingCheckIns: 0,
    cancelledTicketsCount: 0,
    grossTicketSales: data.totalRevenue || 0,
    refundedAmount: 0,
    refundedOrdersCount: 0,
    netTicketRevenue: data.totalRevenue || 0,
    pendingPaymentsAmount: 0,
    pendingPaymentsCount: 0,
    failedPaymentsCount: 0,
    revenueChangePct: null,
  };

  const salesTrend = Array.isArray(data.salesTrend) ? data.salesTrend : [];
  const eventPerformance = Array.isArray(data.eventPerformance) ? data.eventPerformance : [];
  const upcomingEventsList = Array.isArray(data.upcomingEventsList) ? data.upcomingEventsList : [];
  const recentActivities = Array.isArray(data.recentActivities) ? data.recentActivities : [];
  const alerts = Array.isArray(data.alerts) ? data.alerts : [];

  const formatMoney = (amount: number) =>
    `${currency} ${Number(amount || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const checkInRate =
    kpis.totalAttendees > 0
      ? Math.round((kpis.checkedInCount / kpis.totalAttendees) * 100)
      : 0;

  const inventoryRate =
    kpis.totalCapacity > 0
      ? Math.min(100, Math.round((kpis.totalTicketsSold / kpis.totalCapacity) * 100))
      : 0;

  const chartOptions: any = {
    chart: {
      type: "area",
      toolbar: { show: false },
      zoom: { enabled: false },
      background: "transparent",
      foreColor: isDark ? "#94a3b8" : "#64748b",
    },
    theme: { mode: isDark ? "dark" : "light" },
    stroke: { curve: "smooth", width: 2.5 },
    fill: {
      type: "gradient",
      gradient: {
        shadeIntensity: 1,
        opacityFrom: 0.35,
        opacityTo: 0.05,
        stops: [0, 95, 100],
      },
    },
    colors: ["#4f46e5", "#06b6d4"],
    dataLabels: { enabled: false },
    grid: {
      borderColor: isDark ? "#1e293b" : "#e2e8f0",
      strokeDashArray: 4,
    },
    xaxis: {
      categories: salesTrend.map((p) => p.label),
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: [
      {
        title: { text: `Revenue (${currency})` },
        labels: {
          formatter: (val: number) => `${Math.round(val).toLocaleString()}`,
        },
      },
      {
        opposite: true,
        title: { text: "Tickets" },
        labels: {
          formatter: (val: number) => `${Math.round(val)}`,
        },
      },
    ],
    tooltip: {
      theme: isDark ? "dark" : "light",
    },
    legend: {
      position: "top",
      horizontalAlign: "right",
    },
  };

  const chartSeries = [
    { name: `Revenue (${currency})`, data: salesTrend.map((p) => p.revenue) },
    { name: "Tickets Sold", data: salesTrend.map((p) => p.tickets) },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* HEADER & QUICK ACTIONS */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
              Event &amp; Ticketing Operations
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              Event Command Center
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Live overview of event lifecycle, ticket sales, financial health, and gate check-in.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Date Range Filter */}
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleRangeChange(opt.value)}
                  disabled={isRefreshing}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                    range === opt.value
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleRangeChange(range)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Refresh Dashboard"
            >
              <ArrowPathIcon className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>

            <Link
              href={`${baseAdmin}/manage-events`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition shadow-sm"
            >
              <PlusIcon className="w-4 h-4" />
              Manage Events
            </Link>
            <Link
              href={`${baseAdmin}/manage-check-in`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <QrCodeIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Gate Check-In
            </Link>
          </div>
        </header>

        {/* OPERATIONAL ALERTS */}
        {alerts.length > 0 && (
          <section aria-label="Operational Alerts" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {alerts.map((alert) => {
              const style =
                alert.severity === "critical"
                  ? "border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200"
                  : alert.severity === "warning"
                  ? "border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200"
                  : "border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200";
              const Icon =
                alert.severity === "critical"
                  ? ShieldExclamationIcon
                  : alert.severity === "warning"
                  ? ExclamationTriangleIcon
                  : InformationCircleIcon;

              return (
                <div
                  key={alert.id}
                  className={`rounded-xl border p-4 flex items-start justify-between gap-3 ${style}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold leading-snug">{alert.title}</p>
                      <p className="text-xs opacity-85 mt-0.5">{alert.description}</p>
                    </div>
                  </div>
                  <Link
                    href={`${baseAdmin}/${alert.actionPath}`}
                    className="flex-shrink-0 text-xs font-semibold underline underline-offset-2 hover:opacity-80 whitespace-nowrap"
                  >
                    {alert.actionLabel}
                  </Link>
                </div>
              );
            })}
          </section>
        )}

        {/* PRIMARY KPI CARDS (4 PILLARS: REVENUE, TICKETS, ATTENDEES/CHECK-IN, EVENTS) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* 1. Net Ticket Revenue */}
          <Link
            href={`${baseAdmin}/manage-event-orders`}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 dark:hover:border-indigo-500 transition shadow-sm flex flex-col justify-between group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Net Ticket Revenue ({range === "all" ? "All Time" : range})
              </span>
              <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                <BanknotesIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl sm:text-3xl font-bold tracking-tight">
                {formatMoney(kpis.netTicketRevenue)}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Gross: {formatMoney(kpis.grossTicketSales)}</span>
                {kpis.refundedAmount > 0 && (
                  <span className="text-rose-600 dark:text-rose-400">
                    Refunds: -{formatMoney(kpis.refundedAmount)}
                  </span>
                )}
                {kpis.revenueChangePct !== null && (
                  <span
                    className={
                      kpis.revenueChangePct >= 0
                        ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                        : "text-rose-600 dark:text-rose-400 font-semibold"
                    }
                  >
                    {kpis.revenueChangePct >= 0 ? "+" : ""}
                    {kpis.revenueChangePct}% vs prev
                  </span>
                )}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {kpis.pendingPaymentsCount > 0
                  ? `${kpis.pendingPaymentsCount} pending (${formatMoney(kpis.pendingPaymentsAmount)})`
                  : "All payments settled"}
              </span>
              <ArrowRightIcon className="w-4 h-4 group-hover:translate-x-0.5 transition" />
            </div>
          </Link>

          {/* 2. Ticket Sales & Inventory */}
          <Link
            href={`${baseAdmin}/manage-tickets`}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 dark:hover:border-indigo-500 transition shadow-sm flex flex-col justify-between group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tickets Sold &amp; Inventory
              </span>
              <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                <TicketIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl sm:text-3xl font-bold tracking-tight">
                {kpis.totalTicketsSold.toLocaleString()}
                <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  / {kpis.totalCapacity.toLocaleString()} cap
                </span>
              </p>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 mt-2.5 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
                  style={{ width: `${inventoryRate}%` }}
                />
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{kpis.availableInventory.toLocaleString()} remaining ({inventoryRate}% sold)</span>
              <ArrowRightIcon className="w-4 h-4 group-hover:translate-x-0.5 transition" />
            </div>
          </Link>

          {/* 3. Attendees & Live Check-in */}
          <Link
            href={`${baseAdmin}/manage-attendees`}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 dark:hover:border-indigo-500 transition shadow-sm flex flex-col justify-between group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Attendees &amp; Check-In
              </span>
              <div className="p-2 rounded-lg bg-cyan-50 dark:bg-cyan-950/50 text-cyan-600 dark:text-cyan-400">
                <UsersIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl sm:text-3xl font-bold tracking-tight">
                {kpis.checkedInCount.toLocaleString()}
                <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  / {kpis.totalAttendees.toLocaleString()} registered
                </span>
              </p>
              <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckBadgeIcon className="w-4 h-4" />
                  {checkInRate}% checked in
                </span>
                <span className="inline-flex items-center gap-1">
                  <ClockIcon className="w-4 h-4" />
                  {kpis.pendingCheckIns.toLocaleString()} pending
                </span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{kpis.cancelledTicketsCount} cancelled/refunded</span>
              <ArrowRightIcon className="w-4 h-4 group-hover:translate-x-0.5 transition" />
            </div>
          </Link>

          {/* 4. Event Lifecycle Status */}
          <Link
            href={`${baseAdmin}/manage-events`}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 dark:hover:border-indigo-500 transition shadow-sm flex flex-col justify-between group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Events Portfolio
              </span>
              <div className="p-2 rounded-lg bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400">
                <CalendarDaysIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl sm:text-3xl font-bold tracking-tight">
                {kpis.totalEvents}
                <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  total events
                </span>
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {kpis.liveEvents > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {kpis.liveEvents} Live
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                  {kpis.upcomingEvents} Upcoming
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  {kpis.draftEvents} Draft
                </span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{kpis.completedEvents} completed · {kpis.cancelledEvents} cancelled</span>
              <ArrowRightIcon className="w-4 h-4 group-hover:translate-x-0.5 transition" />
            </div>
          </Link>
        </section>

        {/* PERFORMANCE CHARTS & TOP EVENTS */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Ticket Sales & Revenue Trend */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <ChartBarIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  Ticket Sales &amp; Revenue Trend
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Confirmed paid ticket orders over the selected period
                </p>
              </div>
              <Link
                href={`${baseAdmin}/revenuereport`}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Financial Reports →
              </Link>
            </div>

            {salesTrend.length > 0 ? (
              <div className="h-72">
                <ApexCharts
                  options={chartOptions}
                  series={chartSeries}
                  type="area"
                  height="100%"
                />
              </div>
            ) : (
              <div className="h-72 flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <ChartBarIcon className="w-10 h-10 opacity-40 mb-2" />
                <p className="text-sm font-medium">No paid ticket sales in this period</p>
                <p className="text-xs mt-1">Sales and revenue trends will appear here once paid orders arrive.</p>
              </div>
            )}
          </div>

          {/* Sales Performance by Event */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold">Event Sales Performance</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Top events by revenue &amp; capacity fill
                </p>
              </div>
              <Link
                href={`${baseAdmin}/manage-tickets`}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Tiers
              </Link>
            </div>

            {eventPerformance.length > 0 ? (
              <div className="space-y-4 overflow-y-auto max-h-72 pr-1">
                {eventPerformance.map((ev) => (
                  <div key={ev.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold truncate">{ev.title}</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300 flex-shrink-0">
                        {formatMoney(ev.revenue)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          ev.utilizationPct >= 85
                            ? "bg-amber-500"
                            : ev.utilizationPct >= 40
                            ? "bg-emerald-500"
                            : "bg-indigo-500"
                        }`}
                        style={{ width: `${ev.utilizationPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {ev.ticketsSold} / {ev.totalCapacity || "∞"} sold ({ev.utilizationPct}%)
                      </span>
                      <span>{ev.checkedInCount} checked in</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 py-10">
                <TicketIcon className="w-9 h-9 opacity-40 mb-2" />
                <p className="text-sm font-medium">No active events yet</p>
              </div>
            )}
          </div>
        </section>

        {/* UPCOMING EVENTS + RECENT ACTIVITY */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Upcoming & Live Events */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <CalendarDaysIcon className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                  Upcoming &amp; Live Events
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Schedule, ticket capacity, revenue, and quick operational links
                </p>
              </div>
              <Link
                href={`${baseAdmin}/manage-events`}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                View All →
              </Link>
            </div>

            {upcomingEventsList.length > 0 ? (
              <div className="space-y-3">
                {upcomingEventsList.map((event) => {
                  const pct =
                    event.totalCapacity > 0
                      ? Math.min(100, Math.round((event.ticketsSold / event.totalCapacity) * 100))
                      : 0;
                  return (
                    <div
                      key={event.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {event.imageUrl ? (
                          <img
                            src={event.imageUrl}
                            alt={event.name}
                            className="w-14 h-14 rounded-lg object-cover flex-shrink-0 border border-slate-200 dark:border-slate-800"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center flex-shrink-0">
                            <CalendarDaysIcon className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold truncate">{event.name}</p>
                            {event.isLive && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                Live
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                                event.status === "SCHEDULED"
                                  ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              }`}
                            >
                              {event.status === "SCHEDULED" ? "Published" : event.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {event.date}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                            <MapPinIcon className="w-3.5 h-3.5 flex-shrink-0" />
                            {event.location}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col sm:items-end gap-2 flex-shrink-0">
                        <div className="flex items-center gap-4 text-xs">
                          <span>
                            <strong>{event.ticketsSold}</strong>/{event.totalCapacity || "∞"} sold ({pct}%)
                          </span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatMoney(event.revenue)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`${baseAdmin}/manage-events`}
                            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Edit
                          </Link>
                          <Link
                            href={`${baseAdmin}/manage-tickets`}
                            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Tickets
                          </Link>
                          <Link
                            href={`${baseAdmin}/manage-attendees`}
                            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Attendees ({event.attendeesCount})
                          </Link>
                          <Link
                            href={`${baseAdmin}/manage-check-in`}
                            className="px-2.5 py-1 text-xs font-medium rounded-md bg-indigo-600 text-white hover:bg-indigo-700"
                          >
                            Check-In
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12 text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <CalendarDaysIcon className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p className="text-sm font-medium">No upcoming events scheduled</p>
                <Link
                  href={`${baseAdmin}/manage-events`}
                  className="inline-flex items-center gap-1 mt-3 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                >
                  <PlusIcon className="w-4 h-4" />
                  Create Event
                </Link>
              </div>
            )}
          </div>

          {/* Recent Operational Activity */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
              <BoltIcon className="w-5 h-5 text-pink-600 dark:text-pink-400" />
              Recent Activity
            </h2>

            {recentActivities.length > 0 ? (
              <ul className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {recentActivities.map((activity) => {
                  const badgeColor =
                    activity.type === "SALE"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                      : activity.type === "CHECKIN"
                      ? "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300"
                      : activity.type === "REFUND" || activity.type === "CANCEL"
                      ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                      : "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300";

                  return (
                    <li
                      key={activity.id}
                      className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badgeColor}`}>
                          {activity.type}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {activity.time}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {activity.description}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-12 text-slate-500 dark:text-slate-400">
                <BoltIcon className="w-9 h-9 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No recent operational activity</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
