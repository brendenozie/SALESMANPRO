"use client";

import React, { useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  GlobeAltIcon,
  CalendarDaysIcon,
  CurrencyDollarIcon,
  UsersIcon,
  MapPinIcon,
  ChartBarIcon,
  TicketIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  ArrowPathIcon,
  BriefcaseIcon,
  StarIcon,
  ChatBubbleLeftRightIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  BanknotesIcon,
  ReceiptRefundIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ClipboardDocumentListIcon,
  XMarkIcon,
  ArrowDownTrayIcon,
  PrinterIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import type {
  TravelDashboardData,
  TravelDashboardRange,
} from "@/lib/multi-vertical-dashboard-service";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

type Props = Partial<TravelDashboardData> & {
  slug?: string;
  companyName?: string;
};

const RANGE_OPTIONS: { value: TravelDashboardRange; label: string }[] = [
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
  { value: "all", label: "All Time" },
];

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-500/30",
  PENDING:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-500/30",
  COMPLETED:
    "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-500/30",
  CANCELLED:
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-500/30",
  OPEN: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-500/30",
  FULL: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-500/30",
};

const PAYMENT_BADGE: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  PARTIALLY_PAID: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  UNPAID: "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300",
  REFUNDED: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
  PARTIALLY_REFUNDED: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300",
};

export default function TravelDashboardClient(initialProps: Props) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const companySlug = initialProps.slug || "";
  const baseAdmin = companySlug ? `/admin/${companySlug}` : "/admin";

  const [data, setData] = useState<Partial<TravelDashboardData>>(initialProps);
  const [range, setRange] = useState<TravelDashboardRange>(initialProps.range || "30d");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string>("ALL");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Inline Payment Modal state
  const [paymentBooking, setPaymentBooking] = useState<NonNullable<TravelDashboardData["recentBookings"]>[number] | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("MPESA");
  const [paymentReference, setPaymentReference] = useState<string>("");
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Passenger Manifest Drawer state
  const [manifestOpen, setManifestOpen] = useState(false);
  const [manifestLoading, setManifestLoading] = useState(false);
  const [manifestData, setManifestData] = useState<{ departure: any; bookings: any[] } | null>(null);

  const handleRangeChange = useCallback(
    async (nextRange: TravelDashboardRange) => {
      setRange(nextRange);
      if (!companySlug) return;
      setIsRefreshing(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/admin/dashboard/travel/${encodeURIComponent(companySlug)}?range=${nextRange}`,
          { credentials: "include" },
        );
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.message || "Failed to refresh travel dashboard");
        }
        if (json?.data) {
          setData(json.data);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || "Could not refresh dashboard metrics.");
      } finally {
        setIsRefreshing(false);
      }
    },
    [companySlug],
  );

  const handleQuickBookingStatus = useCallback(
    async (bookingId: string, nextStatus: "CONFIRMED" | "CANCELLED") => {
      if (!companySlug) return;
      if (nextStatus === "CANCELLED" && !window.confirm("Cancel this booking and release departure seats?")) {
        return;
      }
      setActionLoadingId(bookingId);
      try {
        const res = await fetch(
          `/api/admin/travel-bookings/${encodeURIComponent(bookingId)}?companyId=${encodeURIComponent(companySlug)}`,
          {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: nextStatus }),
          },
        );
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.message || "Failed to update booking");
        }
        toast.success(`Booking ${nextStatus === "CONFIRMED" ? "confirmed" : "cancelled"}`);
        await handleRangeChange(range);
      } catch (err: any) {
        toast.error(err?.message || "Could not update booking");
      } finally {
        setActionLoadingId(null);
      }
    },
    [companySlug, handleRangeChange, range],
  );

  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentBooking || !companySlug || submittingPayment) return;
    const amt = parseFloat(paymentAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error("Enter a valid positive payment amount.");
      return;
    }
    setSubmittingPayment(true);
    try {
      const res = await fetch(
        `/api/admin/travel-bookings/${encodeURIComponent(paymentBooking.id)}?companyId=${encodeURIComponent(companySlug)}`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recordPaymentAmount: amt,
            paymentMethod,
            paymentReference: paymentReference || undefined,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to record payment");
      }
      toast.success("Payment recorded & dashboard updated");
      setPaymentBooking(null);
      setPaymentAmount("");
      setPaymentReference("");
      await handleRangeChange(range);
    } catch (err: any) {
      toast.error(err?.message || "Failed to record payment");
    } finally {
      setSubmittingPayment(false);
    }
  };

  const openManifest = useCallback(
    async (departureId: string) => {
      if (!companySlug) return;
      setManifestOpen(true);
      setManifestLoading(true);
      setManifestData(null);
      try {
        const res = await fetch(
          `/api/admin/travel-departures/${encodeURIComponent(departureId)}/manifest?companyId=${encodeURIComponent(companySlug)}`,
          { credentials: "include" },
        );
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.message || "Failed to load manifest");
        }
        setManifestData(json.data);
      } catch (err: any) {
        toast.error(err?.message || "Could not load passenger manifest");
        setManifestOpen(false);
      } finally {
        setManifestLoading(false);
      }
    },
    [companySlug],
  );

  const exportManifestCsv = () => {
    if (!manifestData) return;
    const rows = [
      ["Booking Ref", "Traveler Name", "Type", "Email", "Phone", "Dietary/Accessibility", "Payment Status", "Balance Due"],
    ];
    for (const b of manifestData.bookings) {
      for (const t of b.travelers) {
        rows.push([
          b.bookingRef,
          t.fullName,
          t.type,
          t.email,
          t.phone,
          (t.dietaryOrAccessibility || "").replace(/[\r\n,]+/g, " "),
          b.paymentStatus,
          String(b.balanceDue),
        ]);
      }
    }
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `manifest-${manifestData.departure.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stats = data.stats || {
    currency: "KES",
    totalDestinations: 0,
    publishedDestinations: 0,
    totalPackages: 0,
    activePackages: 0,
    draftPackages: 0,
    totalBookings: 0,
    confirmedBookings: 0,
    pendingBookings: 0,
    cancelledBookings: 0,
    completedBookings: 0,
    grossBookingValue: 0,
    amountCollected: 0,
    monthlyRevenue: 0,
    outstandingBalance: 0,
    pendingPaymentsCount: 0,
    totalRefunds: 0,
    refundedCount: 0,
    averageBookingValue: 0,
    activeTourGuides: 0,
    upcomingTours: 0,
    upcomingDeparturesCount: 0,
    openInquiriesCount: 0,
    activePromotionsCount: 0,
    averageRating: 0,
    totalReviews: 0,
    repeatCustomersCount: 0,
  };

  const currency = stats.currency || "KES";
  const formatMoney = (val: number) =>
    `${currency} ${Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;

  const bookingTrend = data.bookingTrend || { labels: [], bookings: [], revenue: [] };
  const revenueByDestination = data.revenueByDestination || { labels: [], values: [] };
  const paymentMethods = Array.isArray(data.paymentMethods) ? data.paymentMethods : [];
  const upcomingDepartures = Array.isArray(data.upcomingDepartures) ? data.upcomingDepartures : [];
  const recentBookings = Array.isArray(data.recentBookings) ? data.recentBookings : [];
  const popularPackages = Array.isArray(data.popularPackages) ? data.popularPackages : [];
  const recentReviews = Array.isArray(data.recentReviews) ? data.recentReviews : [];
  const recentInquiries = Array.isArray(data.recentInquiries) ? data.recentInquiries : [];
  const alerts = Array.isArray(data.alerts) ? data.alerts : [];
  const funnel = data.funnel || {
    packageViews: 0,
    bookingsStarted: stats.totalBookings,
    paidBookings: 0,
    conversionRate: 0,
    totalInquiries: 0,
    inquiryToBookingRate: 0,
  };
  const margin = data.margin || {
    totalSupplierCost: 0,
    netAgencyMargin: stats.grossBookingValue,
    marginPercent: stats.grossBookingValue > 0 ? 100 : 0,
  };

  const filteredBookings = useMemo(() => {
    return recentBookings.filter((b) => {
      const matchesStatus = bookingStatusFilter === "ALL" || b.status === bookingStatusFilter;
      const q = bookingSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        b.bookingRef.toLowerCase().includes(q) ||
        b.title.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.tourPackageName.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [recentBookings, bookingStatusFilter, bookingSearch]);

  const trendOptions: any = useMemo(
    () => ({
      chart: {
        type: "area",
        toolbar: { show: false },
        background: "transparent",
        fontFamily: "inherit",
      },
      theme: { mode: isDark ? "dark" : "light" },
      stroke: { curve: "smooth", width: [3, 2] },
      fill: {
        type: ["gradient", "solid"],
        gradient: { opacityFrom: 0.35, opacityTo: 0.05 },
      },
      colors: ["#0ea5e9", "#10b981"],
      xaxis: {
        categories: bookingTrend.labels,
        labels: { style: { colors: isDark ? "#94a3b8" : "#64748b", fontSize: "11px" } },
      },
      yaxis: [
        {
          title: { text: "Bookings", style: { color: isDark ? "#94a3b8" : "#64748b" } },
          labels: {
            style: { colors: isDark ? "#94a3b8" : "#64748b" },
            formatter: (v: number) => Math.round(v).toString(),
          },
        },
        {
          opposite: true,
          title: { text: `Collected (${currency})`, style: { color: isDark ? "#94a3b8" : "#64748b" } },
          labels: {
            style: { colors: isDark ? "#94a3b8" : "#64748b" },
            formatter: (v: number) => Number(v || 0).toLocaleString(),
          },
        },
      ],
      grid: { borderColor: isDark ? "#27272a" : "#e2e8f0", strokeDashArray: 4 },
      dataLabels: { enabled: false },
      legend: { position: "top", labels: { colors: isDark ? "#e4e4e7" : "#334155" } },
      tooltip: { theme: isDark ? "dark" : "light" },
    }),
    [bookingTrend.labels, currency, isDark],
  );

  const destinationChartOptions: any = useMemo(
    () => ({
      chart: {
        type: "bar",
        toolbar: { show: false },
        background: "transparent",
        fontFamily: "inherit",
      },
      theme: { mode: isDark ? "dark" : "light" },
      plotOptions: { bar: { horizontal: true, borderRadius: 6, barHeight: "55%" } },
      colors: ["#0284c7"],
      dataLabels: { enabled: false },
      xaxis: {
        categories: revenueByDestination.labels,
        labels: {
          style: { colors: isDark ? "#94a3b8" : "#64748b", fontSize: "11px" },
          formatter: (val: number) => `${currency} ${Number(val || 0).toLocaleString()}`,
        },
      },
      yaxis: {
        labels: { style: { colors: isDark ? "#e4e4e7" : "#334155", fontSize: "12px" } },
      },
      grid: { borderColor: isDark ? "#27272a" : "#e2e8f0", strokeDashArray: 4 },
      tooltip: { theme: isDark ? "dark" : "light" },
    }),
    [revenueByDestination.labels, currency, isDark],
  );

  const collectionRate =
    stats.grossBookingValue > 0
      ? Math.min(100, Math.round((stats.amountCollected / stats.grossBookingValue) * 100))
      : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 py-6 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* HEADER */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              <GlobeAltIcon className="w-4 h-4" />
              <span>Travel &amp; Tourism Operations</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1">
              {initialProps.companyName ? `${initialProps.companyName} — Travel Hub` : "Travel & Tourism Hub"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
              Monitor bookings, collected revenue, departures, capacity, and traveler experience.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Date range filter */}
            <div className="inline-flex rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-1 shadow-sm">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleRangeChange(opt.value)}
                  disabled={isRefreshing}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    range === opt.value
                      ? "bg-sky-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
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
              title="Refresh dashboard"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            >
              <ArrowPathIcon className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <Link
              href={`${baseAdmin}/travel-bookings`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Manage Bookings</span>
            </Link>
          </div>
        </header>

        {/* ERROR BANNER */}
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-center justify-between gap-3 text-sm text-rose-700 dark:text-rose-300">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => handleRangeChange(range)}
              className="font-semibold underline hover:no-underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* OPERATIONAL ALERTS */}
        {alerts.length > 0 && (
          <section aria-label="Operational Alerts" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {alerts.map((alert) => {
              const isWarning = alert.severity === "warning" || alert.severity === "critical";
              return (
                <Link
                  key={alert.id}
                  href={`${baseAdmin}/${alert.href}`}
                  className={`group flex items-start gap-3 p-4 rounded-2xl border transition-all ${
                    isWarning
                      ? "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-800/50 hover:border-amber-300 dark:hover:border-amber-700"
                      : "bg-white dark:bg-zinc-900 border-slate-200/80 dark:border-zinc-800 hover:border-sky-300 dark:hover:border-sky-700"
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl shrink-0 ${
                      isWarning
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300"
                        : "bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400"
                    }`}
                  >
                    {isWarning ? (
                      <ExclamationTriangleIcon className="w-5 h-5" />
                    ) : (
                      <InformationCircleIcon className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-zinc-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                      {alert.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 line-clamp-2">
                      {alert.description}
                    </p>
                  </div>
                  <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0 mt-1" />
                </Link>
              );
            })}
          </section>
        )}

        {/* PRIMARY KPI CARDS (Business & Financial Overview) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Collected Revenue */}
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Collected Revenue
              </span>
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                <BanknotesIcon className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
              {formatMoney(stats.amountCollected)}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-xs text-slate-500 dark:text-zinc-400">
              <span>Booking value: {formatMoney(stats.grossBookingValue)}</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {collectionRate}% collected
              </span>
            </div>
          </div>

          {/* Outstanding & Refunds */}
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Outstanding Balances
              </span>
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <CurrencyDollarIcon className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
              {formatMoney(stats.outstandingBalance)}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-xs text-slate-500 dark:text-zinc-400">
              <span>{stats.pendingPaymentsCount} unpaid/partial</span>
              <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                <ReceiptRefundIcon className="w-3.5 h-3.5" />
                Refunds: {formatMoney(stats.totalRefunds)}
              </span>
            </div>
          </div>

          {/* Bookings Breakdown */}
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Bookings ({range.toUpperCase()})
              </span>
              <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400">
                <TicketIcon className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
              {stats.totalBookings.toLocaleString()}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {stats.confirmedBookings} Confirmed
              </span>
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                {stats.pendingBookings} Pending
              </span>
              <span className="text-slate-500 dark:text-zinc-400">
                {stats.completedBookings} Done
              </span>
              <span className="text-rose-500 dark:text-rose-400">
                {stats.cancelledBookings} Cancelled
              </span>
            </div>
          </div>

          {/* Inventory & Departures */}
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Products &amp; Departures
              </span>
              <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                <BriefcaseIcon className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
              {stats.activePackages} <span className="text-sm font-semibold text-slate-400">Active Pkgs</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
              <span>{stats.publishedDestinations}/{stats.totalDestinations} Destinations</span>
              <span>{stats.upcomingDeparturesCount} Departures</span>
              <span>{stats.activeTourGuides} Guides</span>
            </div>
          </div>
        </section>

        {/* SECONDARY METRICS STRIP */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-zinc-900 px-4 py-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400 dark:text-zinc-500">Avg Booking Value</p>
              <p className="text-base font-bold text-slate-900 dark:text-white">{formatMoney(stats.averageBookingValue)}</p>
            </div>
            <ChartBarIcon className="w-5 h-5 text-slate-400" />
          </div>
          <div className="bg-white dark:bg-zinc-900 px-4 py-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400 dark:text-zinc-500">This Month Collected</p>
              <p className="text-base font-bold text-slate-900 dark:text-white">{formatMoney(stats.monthlyRevenue)}</p>
            </div>
            <CalendarDaysIcon className="w-5 h-5 text-slate-400" />
          </div>
          <div className="bg-white dark:bg-zinc-900 px-4 py-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400 dark:text-zinc-500">Customer Rating</p>
              <p className="text-base font-bold text-slate-900 dark:text-white">
                {stats.averageRating ? stats.averageRating.toFixed(1) : "—"} / 5{" "}
                <span className="text-xs font-normal text-slate-400">({stats.totalReviews})</span>
              </p>
            </div>
            <StarIcon className="w-5 h-5 text-amber-500" />
          </div>
          <div className="bg-white dark:bg-zinc-900 px-4 py-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400 dark:text-zinc-500">Repeat Travelers</p>
              <p className="text-base font-bold text-slate-900 dark:text-white">{stats.repeatCustomersCount}</p>
            </div>
            <UsersIcon className="w-5 h-5 text-slate-400" />
          </div>
        </section>

        {/* CONVERSION FUNNEL & SUPPLIER MARGIN */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              Booking Conversion Funnel
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mb-4">
              Storefront package views → bookings started → paid bookings
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-800">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Pkg Views</p>
                <p className="text-lg font-black text-slate-900 dark:text-white">{funnel.packageViews.toLocaleString()}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-800">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Started</p>
                <p className="text-lg font-black text-slate-900 dark:text-white">{funnel.bookingsStarted.toLocaleString()}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-800">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Paid</p>
                <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">{funnel.paidBookings.toLocaleString()}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-800">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">View→Paid</p>
                <p className="text-lg font-black text-sky-600 dark:text-sky-400">{funnel.conversionRate}%</p>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-3">
              Inquiry-to-Booking ratio: <strong className="text-slate-800 dark:text-zinc-200">{funnel.inquiryToBookingRate}%</strong> ({funnel.totalInquiries} total inquiries)
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              Supplier Costs &amp; Agency Margin
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mb-4">
              Gross booking value vs partner/supplier cost and net agency margin
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-800">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Supplier Cost</p>
                <p className="text-base font-black text-slate-900 dark:text-white">{formatMoney(margin.totalSupplierCost)}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-800">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Net Margin</p>
                <p className="text-base font-black text-emerald-600 dark:text-emerald-400">{formatMoney(margin.netAgencyMargin)}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-800">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Margin %</p>
                <p className="text-base font-black text-sky-600 dark:text-sky-400">{margin.marginPercent}%</p>
              </div>
            </div>
          </div>
        </section>

        {/* CHARTS ROW */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ChartBarIcon className="w-5 h-5 text-sky-500" />
                  Booking &amp; Collection Velocity
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Bookings volume vs collected payments over time
                </p>
              </div>
            </div>
            {bookingTrend.labels.length > 0 ? (
              <Chart
                options={trendOptions}
                series={[
                  { name: "Bookings", type: "area", data: bookingTrend.bookings },
                  { name: "Collected", type: "line", data: bookingTrend.revenue },
                ]}
                type="line"
                height={260}
              />
            ) : (
              <div className="h-[260px] flex items-center justify-center text-sm text-slate-400 dark:text-zinc-500">
                No booking trend data for this period.
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MapPinIcon className="w-5 h-5 text-sky-500" />
                  Revenue by Destination
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Top destinations by collected &amp; booked value
                </p>
              </div>
              <Link
                href={`${baseAdmin}/travel-destinations`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Destinations →
              </Link>
            </div>
            {revenueByDestination.values.length > 0 ? (
              <Chart
                options={destinationChartOptions}
                series={[{ name: "Revenue", data: revenueByDestination.values }]}
                type="bar"
                height={260}
              />
            ) : (
              <div className="h-[260px] flex flex-col items-center justify-center text-center text-sm text-slate-400 dark:text-zinc-500">
                <p>No destination revenue data yet.</p>
                <Link
                  href={`${baseAdmin}/travel-destinations`}
                  className="mt-2 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Publish destinations &amp; link packages →
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* UPCOMING DEPARTURES & POPULAR PACKAGES */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Upcoming Departures & Capacity (2 cols) */}
          <div className="lg:col-span-2 bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarDaysIcon className="w-5 h-5 text-indigo-500" />
                  Upcoming Departures &amp; Capacity
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Live seat allocation and remaining slots for scheduled departures
                </p>
              </div>
              <Link
                href={`${baseAdmin}/travel-packages`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Manage Departures →
              </Link>
            </div>

            {upcomingDepartures.length > 0 ? (
              <div className="space-y-3">
                {upcomingDepartures.map((dep) => {
                  const pct =
                    dep.totalCapacity > 0
                      ? Math.min(100, Math.round((dep.bookedSeats / dep.totalCapacity) * 100))
                      : 0;
                  return (
                    <div
                      key={dep.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/60 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                            {dep.packageName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ring-1 ring-inset ${
                              STATUS_BADGE[dep.status] || STATUS_BADGE.OPEN
                            }`}
                          >
                            {dep.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                          Departs:{" "}
                          <strong className="text-slate-700 dark:text-zinc-200">
                            {new Date(dep.departureDate).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </strong>
                          {dep.guideName ? ` · Guide: ${dep.guideName}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 sm:w-64 shrink-0">
                        <div className="flex-1">
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-600 dark:text-zinc-300 font-medium">
                              {dep.bookedSeats}/{dep.totalCapacity} seats
                            </span>
                            <span
                              className={`font-bold ${
                                dep.remainingSeats <= 3
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {dep.remainingSeats} left
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-zinc-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct >= 90 ? "bg-amber-500" : "bg-sky-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openManifest(dep.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-400 transition-colors shrink-0"
                        >
                          <ClipboardDocumentListIcon className="w-3.5 h-3.5" />
                          Manifest
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center text-sm text-slate-400 dark:text-zinc-500">
                No upcoming scheduled departures. Add departure dates inside{" "}
                <Link href={`${baseAdmin}/travel-packages`} className="text-sky-600 dark:text-sky-400 underline">
                  Packages &amp; Tours
                </Link>
                .
              </div>
            )}
          </div>

          {/* Popular Packages & Payment Breakdown (1 col) */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Top Packages
                </h2>
                <Link
                  href={`${baseAdmin}/travel-packages`}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  View All
                </Link>
              </div>
              {popularPackages.length > 0 ? (
                <div className="space-y-3">
                  {popularPackages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-zinc-800 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {pkg.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400">
                          {pkg.bookingsCount} booking{pkg.bookingsCount === 1 ? "" : "s"}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatMoney(pkg.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 dark:text-zinc-500">
                  No package bookings recorded in this period.
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">
                Payment Methods
              </h2>
              {paymentMethods.length > 0 ? (
                <div className="space-y-2.5">
                  {paymentMethods.map((pm) => (
                    <div key={pm.method} className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-zinc-300">
                        {pm.method} ({pm.count})
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatMoney(pm.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 dark:text-zinc-500">
                  No collected payments recorded yet.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* RECENT BOOKINGS TABLE */}
        <section className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Recent Bookings
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Latest reservations, payment status, and balances
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  placeholder="Search ref, traveler, package..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <select
                value={bookingStatusFilter}
                onChange={(e) => setBookingStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
              <Link
                href={`${baseAdmin}/travel-bookings`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline px-2"
              >
                Full Bookings →
              </Link>
            </div>
          </div>

          {filteredBookings.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 uppercase">
                    <th className="py-2.5 pr-4 font-semibold">Ref / Trip</th>
                    <th className="py-2.5 pr-4 font-semibold">Traveler</th>
                    <th className="py-2.5 pr-4 font-semibold">Start Date</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 pr-4 font-semibold">Payment</th>
                    <th className="py-2.5 pr-4 text-right font-semibold">Total / Balance</th>
                    <th className="py-2.5 text-right font-semibold">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="py-3 pr-4">
                        <p className="font-bold text-slate-900 dark:text-white">{b.title}</p>
                        <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                          {b.bookingRef} · {b.tourPackageName}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-800 dark:text-zinc-200">{b.customerName}</p>
                        <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                          {b.adultsCount + b.childrenCount} traveler{b.adultsCount + b.childrenCount === 1 ? "" : "s"}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-zinc-300">{b.startDate}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ring-1 ring-inset ${
                            STATUS_BADGE[b.status] || STATUS_BADGE.PENDING
                          }`}
                        >
                          {b.status === "CONFIRMED" || b.status === "COMPLETED" ? (
                            <CheckCircleIcon className="w-3 h-3" />
                          ) : (
                            <ClockIcon className="w-3 h-3" />
                          )}
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            PAYMENT_BADGE[b.paymentStatus] || PAYMENT_BADGE.UNPAID
                          }`}
                        >
                          {b.paymentStatus.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <p className="font-bold text-slate-900 dark:text-white">{formatMoney(b.totalPrice)}</p>
                        {b.balanceDue > 0 && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400">
                            Due: {formatMoney(b.balanceDue)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {b.status === "PENDING" && (
                            <button
                              type="button"
                              disabled={actionLoadingId === b.id}
                              onClick={() => handleQuickBookingStatus(b.id, "CONFIRMED")}
                              className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50 text-[11px] font-semibold disabled:opacity-50"
                            >
                              Confirm
                            </button>
                          )}
                          {b.balanceDue > 0 && b.status !== "CANCELLED" && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentBooking(b);
                                setPaymentAmount(String(b.balanceDue));
                              }}
                              className="px-2 py-1 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/50 text-[11px] font-semibold"
                            >
                              Pay
                            </button>
                          )}
                          {b.status !== "CANCELLED" && b.status !== "COMPLETED" && (
                            <button
                              type="button"
                              disabled={actionLoadingId === b.id}
                              onClick={() => handleQuickBookingStatus(b.id, "CANCELLED")}
                              className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/50 text-[11px] font-semibold disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-slate-400 dark:text-zinc-500">
              No matching bookings found.
            </div>
          )}
        </section>

        {/* CUSTOMER EXPERIENCE: REVIEWS & INQUIRIES */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <StarIcon className="w-5 h-5 text-amber-500" />
                Recent Traveler Reviews
              </h2>
              <Link
                href={`${baseAdmin}/travel-testimonials`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Testimonials →
              </Link>
            </div>
            {recentReviews.length > 0 ? (
              <div className="space-y-3">
                {recentReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/60 dark:border-zinc-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{rev.authorName}</span>
                      <span className="text-xs font-bold text-amber-500">★ {rev.rating}/5</span>
                    </div>
                    <p className="text-[11px] text-sky-600 dark:text-sky-400 font-medium mt-0.5">
                      {rev.packageName}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-zinc-300 mt-1 line-clamp-2">{rev.body}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 dark:text-zinc-500">No published tour reviews yet.</p>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ChatBubbleLeftRightIcon className="w-5 h-5 text-sky-500" />
                Open Customer Inquiries ({stats.openInquiriesCount})
              </h2>
              <Link
                href={`${baseAdmin}/inquiries`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                All Inquiries →
              </Link>
            </div>
            {recentInquiries.length > 0 ? (
              <div className="space-y-3">
                {recentInquiries.map((inq) => (
                  <div
                    key={inq.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/60 dark:border-zinc-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{inq.clientName}</span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                        {inq.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 dark:text-zinc-500">{inq.clientEmail}</p>
                    <p className="text-xs text-slate-600 dark:text-zinc-300 mt-1 line-clamp-2">{inq.message}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 dark:text-zinc-500">All customer inquiries are resolved.</p>
            )}
          </div>
        </section>
      </div>

      {/* INLINE PAYMENT MODAL */}
      {paymentBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Record Booking Payment</h3>
              <button
                type="button"
                onClick={() => setPaymentBooking(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mb-4">
              {paymentBooking.bookingRef} · {paymentBooking.customerName} (Balance: {formatMoney(paymentBooking.balanceDue)})
            </p>
            <form onSubmit={handleRecordPaymentSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1">
                  Amount ({currency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="MPESA">M-Pesa</option>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CASH">Cash</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1">
                  Reference / Receipt #
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g., QWE123XYZ"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentBooking(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submittingPayment ? "Saving..." : "Record Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PASSENGER MANIFEST DRAWER */}
      {manifestOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white dark:bg-zinc-900 border-l border-slate-200 dark:border-zinc-800 w-full max-w-2xl h-full overflow-y-auto p-6 shadow-2xl flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 pb-4 mb-5">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Departure Passenger Manifest
                </h3>
                {manifestData?.departure && (
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    {manifestData.departure.packageName} ·{" "}
                    {new Date(manifestData.departure.departureDate).toLocaleDateString()}
                    {manifestData.departure.guideName ? ` · Guide: ${manifestData.departure.guideName}` : ""}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {manifestData && (
                  <>
                    <button
                      type="button"
                      onClick={exportManifestCsv}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800"
                    >
                      <ArrowDownTrayIcon className="w-4 h-4" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800"
                    >
                      <PrinterIcon className="w-4 h-4" />
                      Print
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setManifestOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>
            </div>

            {manifestLoading ? (
              <div className="py-16 text-center text-sm text-slate-500 dark:text-zinc-400">
                Loading passenger manifest...
              </div>
            ) : manifestData ? (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/70 dark:border-zinc-800">
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 uppercase font-semibold">Booked Seats</p>
                    <p className="text-lg font-black text-slate-900 dark:text-white">
                      {manifestData.departure.bookedSeats} / {manifestData.departure.totalCapacity}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/70 dark:border-zinc-800">
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 uppercase font-semibold">Bookings</p>
                    <p className="text-lg font-black text-slate-900 dark:text-white">
                      {manifestData.bookings.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/70 dark:border-zinc-800">
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 uppercase font-semibold">Status</p>
                    <p className="text-lg font-black text-sky-600 dark:text-sky-400">
                      {manifestData.departure.status}
                    </p>
                  </div>
                </div>

                {manifestData.bookings.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400 dark:text-zinc-500">
                    No active bookings on this departure yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {manifestData.bookings.map((b) => (
                      <div
                        key={b.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div>
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{b.bookingRef}</span>
                            <span className="text-xs text-slate-500 dark:text-zinc-400 ml-2">
                              Lead: {b.leadName} ({b.leadPhone})
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              PAYMENT_BADGE[b.paymentStatus] || PAYMENT_BADGE.UNPAID
                            }`}
                          >
                            {b.paymentStatus.replace(/_/g, " ")}
                            {b.balanceDue > 0 ? ` · Due ${formatMoney(b.balanceDue)}` : ""}
                          </span>
                        </div>
                        <div className="space-y-1.5 mt-2">
                          {b.travelers.map((t: any, idx: number) => (
                            <div
                              key={idx}
                              className="flex flex-wrap items-center justify-between text-xs bg-white dark:bg-zinc-900 px-3 py-2 rounded-lg border border-slate-200/60 dark:border-zinc-800"
                            >
                              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                {t.fullName} <span className="text-[10px] text-slate-400">({t.type})</span>
                              </span>
                              <span className="text-slate-500 dark:text-zinc-400">
                                {t.dietaryOrAccessibility || "No special notes"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
