"use client";

import React, { useState, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  CalendarDaysIcon,
  UsersIcon,
  ClockIcon,
  BanknotesIcon,
  WrenchScrewdriverIcon,
  StarIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ClipboardDocumentListIcon,
  ChartBarIcon,
  SparklesIcon,
  UserPlusIcon,
} from "@heroicons/react/24/outline";
import type {
  ServiceProviderDashboardData,
  ServiceProviderPeriod,
  DashboardBookingItem,
} from "@/lib/services/serviceProviderDashboard";

const PERIOD_OPTIONS: { value: ServiceProviderPeriod; label: string }[] = [
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "month", label: "This Month" },
];

type BookingTab = "today" | "pending" | "upcoming" | "unassigned" | "attention";

const EMPTY_DATA: ServiceProviderDashboardData = {
  period: "30d",
  currency: "KES",
  stats: {
    totalActiveServices: 0,
    totalBookings: 0,
    newBookings: 0,
    todayBookings: 0,
    upcomingBookingsCount: 0,
    pendingApprovals: 0,
    confirmedBookings: 0,
    inProgressJobs: 0,
    completedJobs: 0,
    completedBookings: 0,
    cancelledBookings: 0,
    activeStaff: 0,
    activeClients: 0,
    feedbackReceived: 0,
    averageRating: null,
    hoursWorked: 0,
  },
  financials: {
    recognizedRevenue: 0,
    invoicedTotal: 0,
    outstandingBalance: 0,
    depositsCollected: 0,
    refundedAmount: 0,
    pendingTransactionsCount: 0,
  },
  alerts: {
    pendingTasks: 0,
    pendingApprovals: 0,
    overdueCount: 0,
    unassignedCount: 0,
    conflictsCount: 0,
  },
  lists: {
    todaySchedule: [],
    pendingApprovals: [],
    upcomingBookings: [],
    overdueOrMissed: [],
    unassignedBookings: [],
    unassignedJobCards: [],
    schedulingConflicts: [],
    activeJobCards: [],
    recentFeedback: [],
  },
  servicePerformance: {
    topServices: [],
    lowActivityServices: [],
  },
  staffOverview: {
    staffMembers: [],
    availableStaffCount: 0,
    busyStaffCount: 0,
    unassignedBookingsCount: 0,
    unassignedJobsCount: 0,
    conflictsCount: 0,
  },
  charts: {
    serviceTrends: [],
    clientEngagement: {
      PENDING: 0,
      CONFIRMED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    },
    jobStages: {
      INTAKE: 0,
      AWAITING_APPROVAL: 0,
      IN_PROGRESS: 0,
      READY: 0,
      COMPLETED: 0,
    },
  },
};

function formatCurrency(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "KES",
      maximumFractionDigits: 0,
    }).format(amount || 0);
  } catch {
    return `${currency || "KES"} ${Math.round(amount || 0).toLocaleString()}`;
  }
}

function getStatusBadgeClasses(status: string) {
  const s = status.toUpperCase();
  if (s === "COMPLETED" || s === "DELIVERED" || s === "PAID") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60";
  }
  if (s === "CONFIRMED" || s === "READY" || s === "READY_FOR_PICKUP") {
    return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60";
  }
  if (s === "IN_PROGRESS" || s === "CHECKED_IN" || s === "DIAGNOSING" || s === "IN_REPAIR") {
    return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60";
  }
  if (s === "CANCELLED" || s === "REJECTED" || s === "NO_SHOW" || s === "EXPIRED") {
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60";
  }
  return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60";
}

function formatStatusLabel(status: string) {
  return String(status || "PENDING")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const ServiceTrendsChart = ({
  data,
  currency,
}: {
  data: { name: string; value: number; revenue: number }[];
  currency: string;
}) => {
  const maxValue = Math.max(...data.map((d) => d.value), 1);
  if (data.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No booking trend data available for the last 7 days.
      </div>
    );
  }
  return (
    <div className="h-48 sm:h-52 w-full flex items-end justify-between gap-2 sm:gap-3 pt-6">
      {data.map((item, idx) => {
        const pct = item.value > 0 ? Math.max(8, Math.round((item.value / maxValue) * 100)) : 3;
        return (
          <div key={`${item.name}-${idx}`} className="flex-1 flex flex-col items-center group relative h-full justify-end">
            <div className="absolute -top-2 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 dark:bg-slate-800 text-white text-[11px] py-1 px-2 rounded shadow-md pointer-events-none z-20 whitespace-nowrap">
              {item.value} booking{item.value === 1 ? "" : "s"} · {formatCurrency(item.revenue, currency)}
            </div>
            <div className="w-full h-full flex items-end">
              <div
                className={`w-full rounded-t-md transition-all duration-300 ${
                  item.value > 0
                    ? "bg-sky-500 dark:bg-sky-400 group-hover:bg-sky-600 dark:group-hover:bg-sky-300"
                    : "bg-slate-200 dark:bg-slate-800"
                }`}
                style={{ height: `${pct}%` }}
              />
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-medium">
              {item.name}
            </span>
          </div>
        );
      })}
    </div>
  );
};

const BookingStatusBreakdown = ({
  data,
}: {
  data: ServiceProviderDashboardData["charts"]["clientEngagement"];
}) => {
  const items = [
    { name: "Completed", value: data.COMPLETED, bar: "bg-emerald-500" },
    { name: "Confirmed", value: data.CONFIRMED, bar: "bg-sky-500" },
    { name: "In Progress", value: data.IN_PROGRESS, bar: "bg-indigo-500" },
    { name: "Pending", value: data.PENDING, bar: "bg-amber-500" },
    { name: "Cancelled", value: data.CANCELLED, bar: "bg-rose-500" },
  ];
  const total = items.reduce((s, i) => s + i.value, 0);

  if (total === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 text-center px-4">
        No bookings recorded in this reporting period yet.
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-2">
      {items.map((item) => {
        const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
        return (
          <div key={item.name} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">{item.name}</span>
              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                {item.value} ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className={`h-full rounded-full ${item.bar}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

type Props = Partial<ServiceProviderDashboardData> & {
  slug?: string;
  companyId?: string;
  companyName?: string;
};

export default function ServiceProviderDashboard(props: Props) {
  const slug = props.slug || "default-service-provider";
  const initialData: ServiceProviderDashboardData = {
    ...EMPTY_DATA,
    ...props,
    stats: { ...EMPTY_DATA.stats, ...(props.stats || {}) },
    financials: { ...EMPTY_DATA.financials, ...(props.financials || {}) },
    alerts: { ...EMPTY_DATA.alerts, ...(props.alerts || {}) },
    lists: { ...EMPTY_DATA.lists, ...(props.lists || {}) },
    servicePerformance: { ...EMPTY_DATA.servicePerformance, ...(props.servicePerformance || {}) },
    staffOverview: { ...EMPTY_DATA.staffOverview, ...(props.staffOverview || {}) },
    charts: {
      serviceTrends: props.charts?.serviceTrends || EMPTY_DATA.charts.serviceTrends,
      clientEngagement: { ...EMPTY_DATA.charts.clientEngagement, ...(props.charts?.clientEngagement || {}) },
      jobStages: { ...EMPTY_DATA.charts.jobStages, ...(props.charts?.jobStages || {}) },
    },
  };

  const [data, setData] = useState<ServiceProviderDashboardData>(initialData);
  const [period, setPeriod] = useState<ServiceProviderPeriod>(initialData.period || "30d");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<BookingTab>(() =>
    initialData.lists.pendingApprovals.length > 0 && initialData.lists.todaySchedule.length === 0
      ? "pending"
      : "today",
  );
  const [searchQuery, setSearchQuery] = useState("");

  const fetchDashboard = useCallback(
    async (targetPeriod: ServiceProviderPeriod, bypassCache = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/admin/dashboard/serviceprovider/${encodeURIComponent(slug)}?period=${targetPeriod}${
            bypassCache ? "&refresh=1" : ""
          }`,
          { cache: "no-store" },
        );
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || json?.message || "Failed to refresh dashboard data");
        }
        setData(json.data);
        setPeriod(targetPeriod);
      } catch (err: any) {
        setError(err?.message || "Unable to load service dashboard data");
      } finally {
        setLoading(false);
      }
    },
    [slug],
  );

  const handleBookingUpdate = async (
    booking: DashboardBookingItem,
    updates: { status?: string; assignedStaffId?: string },
  ) => {
    setBusyBookingId(booking.id);
    setActionMsg(null);
    try {
      const targetStatus = updates.status || booking.status;
      const res = await fetch("/api/services/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          status: targetStatus,
          assignedStaffId: updates.assignedStaffId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to update booking");
      }
      setActionMsg({
        type: "success",
        text: `Updated "${booking.title}" (${booking.clientName}).`,
      });
      await fetchDashboard(period, true);
    } catch (err: any) {
      setActionMsg({
        type: "error",
        text: err?.message || "Could not update booking.",
      });
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleCreateJobCard = async (booking: DashboardBookingItem) => {
    setBusyBookingId(booking.id);
    setActionMsg(null);
    try {
      const res = await fetch("/api/services/jobcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          customerName: booking.clientName,
          customerPhone: booking.clientPhone || "N/A",
          assignedStaffId: booking.assignedStaffId || undefined,
          marketplaceListingId: booking.marketplaceListingId || undefined,
          finalAmount: booking.totalAmount || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to create job card");
      }
      setActionMsg({
        type: "success",
        text: `Job Card ${json?.data?.jobNumber || ""} created for ${booking.clientName}.`,
      });
      await fetchDashboard(period, true);
    } catch (err: any) {
      setActionMsg({
        type: "error",
        text: err?.message || "Could not create job card.",
      });
    } finally {
      setBusyBookingId(null);
    }
  };

  const periodLabel = PERIOD_OPTIONS.find((p) => p.value === period)?.label || "Last 30 Days";

  const activeTabBookings = useMemo(() => {
    let source: DashboardBookingItem[] = [];
    if (activeTab === "today") source = data.lists.todaySchedule;
    else if (activeTab === "pending") source = data.lists.pendingApprovals;
    else if (activeTab === "upcoming") source = data.lists.upcomingBookings;
    else if (activeTab === "unassigned") source = data.lists.unassignedBookings;
    else source = data.lists.overdueOrMissed;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (b) =>
        b.clientName.toLowerCase().includes(q) ||
        b.title.toLowerCase().includes(q) ||
        (b.bookingReference || "").toLowerCase().includes(q) ||
        (b.clientPhone || "").toLowerCase().includes(q),
    );
  }, [activeTab, data.lists, searchQuery]);

  const totalAttention =
    data.alerts.pendingApprovals +
    data.alerts.overdueCount +
    data.alerts.unassignedCount +
    data.alerts.conflictsCount +
    data.alerts.pendingTasks;

  return (
    <div className="w-full min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <div className="max-w-7xl mx-auto p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
        {/* Header & Quick Controls */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {props.companyName ? `${props.companyName} — Service Command Centre` : "Service Operations Command Centre"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Live bookings, job cards, staff allocation, and recognized service revenue ({periodLabel}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Filter */}
            <select
              aria-label="Reporting period"
              value={period}
              onChange={(e) => fetchDashboard(e.target.value as ServiceProviderPeriod)}
              disabled={loading}
              className="px-3 py-2 text-xs sm:text-sm font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => fetchDashboard(period, true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
            >
              <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            <Link
              href={`/admin/${slug}/calendar`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition shadow-sm"
            >
              <PlusIcon className="w-4 h-4" />
              <span>New Booking</span>
            </Link>

            <Link
              href={`/admin/${slug}/job-cards`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white transition"
            >
              <ClipboardDocumentListIcon className="w-4 h-4" />
              <span>Job Cards</span>
            </Link>

            <Link
              href={`/admin/${slug}/service-pos`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition"
            >
              <BanknotesIcon className="w-4 h-4" />
              <span>Service POS</span>
            </Link>
          </div>
        </header>

        {/* Error State */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              <ExclamationTriangleIcon className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchDashboard(period, true)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Action Feedback */}
        {actionMsg && (
          <div
            className={`p-3 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 ${
              actionMsg.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {actionMsg.type === "success" ? (
                <CheckCircleIcon className="w-4 h-4 shrink-0" />
              ) : (
                <ExclamationTriangleIcon className="w-4 h-4 shrink-0" />
              )}
              <span>{actionMsg.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionMsg(null)}
              className="text-xs font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Operational Attention Strip */}
        {totalAttention > 0 && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-medium">
              <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Needs attention:</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {data.alerts.pendingApprovals > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("pending")}
                  className="px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:underline"
                >
                  {data.alerts.pendingApprovals} Pending Approval{data.alerts.pendingApprovals === 1 ? "" : "s"}
                </button>
              )}
              {data.alerts.unassignedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("unassigned")}
                  className="px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold hover:underline"
                >
                  {data.alerts.unassignedCount} Unassigned
                </button>
              )}
              {data.alerts.overdueCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("attention")}
                  className="px-2.5 py-1 rounded-md bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200 font-semibold hover:underline"
                >
                  {data.alerts.overdueCount} Overdue
                </button>
              )}
              {data.alerts.conflictsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("attention")}
                  className="px-2.5 py-1 rounded-md bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200 font-semibold hover:underline"
                >
                  {data.alerts.conflictsCount} Staff Conflict{data.alerts.conflictsCount === 1 ? "" : "s"}
                </button>
              )}
              {data.alerts.pendingTasks > 0 && (
                <Link
                  href={`/admin/${slug}/tasks`}
                  className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold hover:underline"
                >
                  {data.alerts.pendingTasks} Task{data.alerts.pendingTasks === 1 ? "" : "s"} →
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Primary KPI Grid */}
        <section aria-label="Key business metrics" className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
          <Link
            href={`/admin/${slug}/appointments`}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 transition"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Today&apos;s Bookings</span>
              <CalendarDaysIcon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">{data.stats.todayBookings}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {data.stats.upcomingBookingsCount} active upcoming
            </p>
          </Link>

          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-600 transition"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Pending Approvals</span>
              <ClockIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">{data.stats.pendingApprovals}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {data.stats.confirmedBookings} confirmed ({periodLabel})
            </p>
          </button>

          <Link
            href={`/admin/${slug}/job-cards`}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 transition"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Active Job Cards</span>
              <WrenchScrewdriverIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">{data.stats.inProgressJobs}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {data.stats.completedJobs} completed ({periodLabel})
            </p>
          </Link>

          <Link
            href={`/admin/${slug}/revenuereport`}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 transition"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Paid Revenue</span>
              <BanknotesIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="text-xl sm:text-2xl font-bold mt-2 text-emerald-600 dark:text-emerald-400 truncate">
              {formatCurrency(data.financials.recognizedRevenue, data.currency)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
              {formatCurrency(data.financials.outstandingBalance, data.currency)} outstanding
            </p>
          </Link>

          <Link
            href={`/admin/${slug}/staff-members`}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-400 dark:hover:border-cyan-600 transition"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Team & Clients</span>
              <UsersIcon className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
              {data.stats.activeStaff} <span className="text-sm font-normal text-slate-500 dark:text-slate-400">staff</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {data.stats.activeClients} clients · {data.stats.totalActiveServices} services
            </p>
          </Link>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Rating & Hours</span>
              <StarIcon className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-2xl font-bold mt-2 text-slate-900 dark:text-white">
              {data.stats.averageRating !== null ? `${data.stats.averageRating} ★` : "—"}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {data.stats.feedbackReceived} review{data.stats.feedbackReceived === 1 ? "" : "s"} · {data.stats.hoursWorked}h delivered
            </p>
          </div>
        </section>

        {/* Main Operational Grid: Bookings Command (2 cols) + Job Cards & Staff (1 col) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Left 2 Columns: Actionable Bookings & Schedule */}
          <section className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Booking & Appointment Queue
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Confirm requests, assign staff, update progress, or open a job card directly.
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search client, service, ref..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {/* Queue Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-3 border-b border-slate-100 dark:border-slate-800/80">
              {[
                { key: "today" as BookingTab, label: `Today (${data.lists.todaySchedule.length})` },
                { key: "pending" as BookingTab, label: `Pending (${data.lists.pendingApprovals.length})` },
                { key: "upcoming" as BookingTab, label: `Upcoming (${data.lists.upcomingBookings.length})` },
                { key: "unassigned" as BookingTab, label: `Unassigned (${data.lists.unassignedBookings.length})` },
                {
                  key: "attention" as BookingTab,
                  label: `Overdue / Conflicts (${data.lists.overdueOrMissed.length + data.lists.schedulingConflicts.length})`,
                },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    activeTab === t.key
                      ? "bg-sky-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Conflicts Callout when on Attention tab */}
            {activeTab === "attention" && data.lists.schedulingConflicts.length > 0 && (
              <div className="mt-3 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 space-y-1.5">
                <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
                  Staff Scheduling Conflicts Detected
                </p>
                {data.lists.schedulingConflicts.map((c, i) => (
                  <p key={i} className="text-xs text-rose-700 dark:text-rose-300">
                    {c.staffName} on {c.date}: &ldquo;{c.bookingA.title}&rdquo; ({c.bookingA.startTime}-{c.bookingA.endTime}) overlaps with &ldquo;{c.bookingB.title}&rdquo; ({c.bookingB.startTime}-{c.bookingB.endTime}).
                  </p>
                ))}
              </div>
            )}

            {/* Booking Rows */}
            <div className="mt-3 space-y-2.5 flex-1">
              {activeTabBookings.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl px-4">
                  <CalendarDaysIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No bookings in this view
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Create a booking from the calendar or share your booking storefront to receive requests.
                  </p>
                  <div className="mt-4 flex justify-center gap-2">
                    <Link
                      href={`/admin/${slug}/calendar`}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700"
                    >
                      Open Calendar
                    </Link>
                    <Link
                      href={`/admin/${slug}/appointments`}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      All Appointments
                    </Link>
                  </div>
                </div>
              ) : (
                activeTabBookings.map((b) => {
                  const isBusy = busyBookingId === b.id;
                  const canConfirm = ["PENDING", "REQUESTED", "PENDING_APPROVAL", "RESCHEDULE_REQUESTED"].includes(b.status);
                  const canCheckIn = b.status === "CONFIRMED";
                  const canComplete = b.status === "CHECKED_IN" || b.status === "IN_PROGRESS" || b.status === "CONFIRMED";

                  return (
                    <div
                      key={b.id}
                      className="p-3 sm:p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {b.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${getStatusBadgeClasses(
                              b.status,
                            )}`}
                          >
                            {formatStatusLabel(b.status)}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${getStatusBadgeClasses(
                              b.paymentStatus,
                            )}`}
                          >
                            {formatStatusLabel(b.paymentStatus)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {b.clientName}
                          {b.clientPhone ? ` · ${b.clientPhone}` : ""} ·{" "}
                          <span className="font-medium">
                            {b.bookingDate.slice(0, 10)} {b.startTime}–{b.endTime}
                          </span>
                          {b.totalAmount > 0 ? ` · ${formatCurrency(b.totalAmount, data.currency)}` : ""}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {b.assignedStaffName ? (
                            <span>Staff: {b.assignedStaffName}</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-medium">Unassigned</span>
                          )}
                          {b.jobNumber && (
                            <Link
                              href={`/admin/${slug}/job-cards`}
                              className="text-sky-600 dark:text-sky-400 font-semibold hover:underline"
                            >
                              Job #{b.jobNumber} ({formatStatusLabel(b.jobStage || "")})
                            </Link>
                          )}
                        </div>
                      </div>

                      {/* Inline Operational Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {data.staffOverview.staffMembers.length > 0 && (
                          <select
                            aria-label={`Assign staff to ${b.clientName}`}
                            value={b.assignedStaffId || ""}
                            disabled={isBusy}
                            onChange={(e) => {
                              if (e.target.value) {
                                handleBookingUpdate(b, { assignedStaffId: e.target.value });
                              }
                            }}
                            className="px-2 py-1 text-[11px] rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                          >
                            <option value="">{b.assignedStaffName ? "Reassign..." : "Assign staff..."}</option>
                            {data.staffOverview.staffMembers.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {canConfirm && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleBookingUpdate(b, { status: "CONFIRMED" })}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50"
                          >
                            Confirm
                          </button>
                        )}
                        {canCheckIn && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleBookingUpdate(b, { status: "CHECKED_IN" })}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
                          >
                            Check In
                          </button>
                        )}
                        {canComplete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleBookingUpdate(b, { status: "COMPLETED" })}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                          >
                            Complete
                          </button>
                        )}
                        {!b.jobCardId && !["CANCELLED", "REJECTED", "NO_SHOW"].includes(b.status) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCreateJobCard(b)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 disabled:opacity-50"
                          >
                            + Job Card
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <Link href={`/admin/${slug}/appointments`} className="font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                Manage All Appointments →
              </Link>
              <Link href={`/admin/${slug}/calendar`} className="font-medium text-slate-500 dark:text-slate-400 hover:underline">
                Full Calendar View
              </Link>
            </div>
          </section>

          {/* Right Column: Active Job Cards + Staff Coordination */}
          <div className="space-y-5 sm:space-y-6">
            {/* Active Job Cards */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Active Job Cards</h2>
                <Link href={`/admin/${slug}/job-cards`} className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                  View All
                </Link>
              </div>
              {data.lists.activeJobCards.length === 0 ? (
                <div className="py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg px-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No active job cards. Create one from a booking or walk-in intake.
                  </p>
                  <Link
                    href={`/admin/${slug}/job-cards`}
                    className="inline-block mt-2 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Open Job Cards →
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {data.lists.activeJobCards.slice(0, 5).map((jc) => (
                    <Link
                      key={jc.id}
                      href={`/admin/${slug}/job-cards`}
                      className="block p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 transition"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{jc.jobNumber}</span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${getStatusBadgeClasses(
                            jc.stage,
                          )}`}
                        >
                          {formatStatusLabel(jc.stage)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate">
                        {jc.customerName} · {jc.assignedStaffName || "Unassigned"}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Staff Workload & Availability */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Staff & Workload</h2>
                <Link href={`/admin/${slug}/staff-schedules`} className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                  Schedules
                </Link>
              </div>
              <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    {data.staffOverview.availableStaffCount}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Available</p>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-sm font-bold text-sky-600 dark:text-sky-400">
                    {data.staffOverview.busyStaffCount}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Assigned</p>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-sm font-bold text-amber-600 dark:text-amber-400">
                    {data.staffOverview.unassignedBookingsCount + data.staffOverview.unassignedJobsCount}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Unassigned</p>
                </div>
              </div>

              {data.staffOverview.staffMembers.length === 0 ? (
                <div className="py-5 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg px-3">
                  <UserPlusIcon className="w-6 h-6 text-slate-400 mx-auto mb-1" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No active staff profiles yet.
                  </p>
                  <Link
                    href={`/admin/${slug}/staff-members`}
                    className="inline-block mt-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Add Staff Members →
                  </Link>
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {data.staffOverview.staffMembers.map((st) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">{st.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {st.jobTitle} · {st.isScheduledToday ? "On Shift" : "Off Shift / Unset"}
                        </p>
                      </div>
                      <div className="text-right shrink-0 pl-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {st.bookingsToday} appt · {st.activeJobs} job{st.activeJobs === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Financial Overview + Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Financial Breakdown */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Financial Summary</h2>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{periodLabel}</span>
            </div>
            <div className="space-y-2.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Recognized Revenue (Paid)</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(data.financials.recognizedRevenue, data.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Total Billed / Invoiced</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatCurrency(data.financials.invoicedTotal, data.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Outstanding Balance</span>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  {formatCurrency(data.financials.outstandingBalance, data.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Deposits Collected</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatCurrency(data.financials.depositsCollected, data.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-600 dark:text-slate-400">
                  Pending Payments ({data.financials.pendingTransactionsCount}) / Refunds
                </span>
                <span className="font-semibold text-rose-600 dark:text-rose-400">
                  {formatCurrency(data.financials.refundedAmount, data.currency)}
                </span>
              </div>
            </div>
            <div className="pt-2 flex flex-wrap gap-3 text-xs">
              <Link href={`/admin/${slug}/invoices`} className="font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                Invoices →
              </Link>
              <Link href={`/admin/${slug}/quotations`} className="font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                Quotations →
              </Link>
              <Link
                href={`/admin/${slug}/companyPaymentsDashboard`}
                className="font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Payments →
              </Link>
            </div>
          </section>

          {/* 7-Day Booking & Revenue Trend */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ChartBarIcon className="w-4 h-4 text-sky-500" />
                <span>7-Day Booking Trend</span>
              </h2>
            </div>
            <ServiceTrendsChart data={data.charts.serviceTrends} currency={data.currency} />
          </section>

          {/* Booking Status Breakdown */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <SparklesIcon className="w-4 h-4 text-indigo-500" />
                <span>Booking Status ({periodLabel})</span>
              </h2>
            </div>
            <BookingStatusBreakdown data={data.charts.clientEngagement} />
          </section>
        </div>

        {/* Service Performance & Recent Feedback */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Service Performance Table */}
          <section className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Service Performance ({periodLabel})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Top booked services, cancellation rate, and recognized revenue.
                </p>
              </div>
              <Link href={`/admin/${slug}/services`} className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                Manage Catalogue →
              </Link>
            </div>

            {data.servicePerformance.topServices.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No service bookings recorded in this period yet.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Service</th>
                      <th className="py-2 px-3 font-semibold text-right">Bookings</th>
                      <th className="py-2 px-3 font-semibold text-right">Completed</th>
                      <th className="py-2 px-3 font-semibold text-right">Cancel Rate</th>
                      <th className="py-2 pl-3 font-semibold text-right">Paid Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.servicePerformance.topServices.map((svc) => (
                      <tr key={svc.id}>
                        <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">{svc.name}</td>
                        <td className="py-2.5 px-3 text-right">{svc.bookingsCount}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400 font-medium">
                          {svc.completedCount}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span
                            className={
                              svc.cancellationRate >= 25
                                ? "text-rose-600 dark:text-rose-400 font-semibold"
                                : "text-slate-600 dark:text-slate-300"
                            }
                          >
                            {svc.cancellationRate}%
                          </span>
                        </td>
                        <td className="py-2.5 pl-3 text-right font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(svc.recognizedRevenue, data.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {data.servicePerformance.lowActivityServices.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  Low-Activity Active Services
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.servicePerformance.lowActivityServices.map((s) => (
                    <span
                      key={s.id}
                      className="px-2.5 py-1 rounded-md text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      {s.name} ({s.bookingsCount} booking{s.bookingsCount === 1 ? "" : "s"})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Recent Customer Feedback */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Customer Feedback</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {data.stats.feedbackReceived} total
              </span>
            </div>
            {data.lists.recentFeedback.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg px-3">
                <StarIcon className="w-7 h-7 text-slate-400 mx-auto mb-1.5" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No customer reviews yet. Completed service bookings can collect ratings via your tracking link.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.lists.recentFeedback.map((fb) => (
                  <div
                    key={fb.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
                  >
                    {fb.rating !== null && (
                      <div className="flex items-center gap-0.5 mb-1">
                        {[...Array(5)].map((_, i) => (
                          <StarIcon
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < (fb.rating || 0)
                                ? "text-amber-400 fill-amber-400"
                                : "text-slate-300 dark:text-slate-600"
                            }`}
                          />
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-slate-700 dark:text-slate-300 italic">&ldquo;{fb.quote}&rdquo;</p>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1.5 text-right">
                      — {fb.authorName || "Verified Client"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
