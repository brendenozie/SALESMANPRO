"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import type { ApexOptions } from "apexcharts";
import {
  UserGroupIcon,
  CurrencyDollarIcon,
  ChartBarSquareIcon,
  CubeTransparentIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  SparklesIcon,
  CreditCardIcon,
  DocumentTextIcon,
  WrenchIcon,
  ArrowRightIcon,
  ArrowPathIcon,
  ArrowDownTrayIcon,
  PrinterIcon,
} from "@heroicons/react/24/outline";
import Subscriber360Drawer from "@/components/admin/Subscriber360Drawer";
import type {
  SaaSDashboardData,
  SaaSPeriod,
} from "@/lib/saas/saasDashboardService";

const ApexCharts = dynamic(() => import("react-apexcharts"), { ssr: false });

interface SaaSDashboardProps extends Partial<SaaSDashboardData> {
  slug?: string;
}

function formatMoney(amount: number, currency = "KES"): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return `${currency} ${safeAmount.toLocaleString()}`;
  }
}

function useGlobalDarkMode(): boolean {
  const { resolvedTheme } = useTheme();
  const [domDark, setDomDark] = useState(false);

  useEffect(() => {
    const check = () => {
      setDomDark(document.documentElement.classList.contains("dark"));
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return domDark || resolvedTheme === "dark";
}

export default function SaasDashboardClient(props: SaaSDashboardProps) {
  const { slug, companyId } = props;
  const isDark = useGlobalDarkMode();
  const baseAdmin = slug ? `/admin/${slug}` : "/admin";

  const [period, setPeriod] = useState<SaaSPeriod>(props.period || "30d");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<Partial<SaaSDashboardProps>>(props);
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);

  const handleExportCsv = () => {
    const mData = dashboard.metrics;
    const wf = dashboard.mrrWaterfall;
    const rows = [
      ["Metric", "Value"],
      ["Company", dashboard.companyName || "SaaS Workspace"],
      ["Currency", dashboard.currency || "KES"],
      ["Period", period.toUpperCase()],
      ["MRR", String(mData?.mrr ?? 0)],
      ["ARR", String(mData?.arr ?? 0)],
      ["Collected Revenue", String(mData?.collectedRevenue ?? 0)],
      ["Pending Payments", String(mData?.pendingPaymentsAmount ?? 0)],
      ["Failed Payments", String(mData?.failedPaymentsAmount ?? 0)],
      ["Active Subscriptions", String(mData?.activeSubscriptions ?? 0)],
      ["Trial Subscriptions", String(mData?.trialSubscriptions ?? 0)],
      ["Churn Rate (%)", String(mData?.churnRate ?? 0)],
      ["New MRR", String(wf?.newMrr ?? 0)],
      ["Expansion MRR", String(wf?.expansionMrr ?? 0)],
      ["Contraction MRR", String(wf?.contractionMrr ?? 0)],
      ["Churned MRR", String(wf?.churnedMrr ?? 0)],
      ["Net New MRR", String(wf?.netNewMrr ?? 0)],
      ["NRR (%)", String(wf?.nrr ?? 100)],
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `saas-board-pack-${slug || "workspace"}-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    setDashboard(props);
  }, [props]);

  const handlePeriodChange = async (nextPeriod: SaaSPeriod) => {
    setPeriod(nextPeriod);
    const identifier = slug || companyId;
    if (!identifier) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/dashboard/saas/${encodeURIComponent(identifier)}?period=${nextPeriod}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Failed to refresh SaaS metrics");
      }
      setDashboard(json.data);
    } catch (err: any) {
      setError(err?.message || "Could not refresh dashboard data");
    } finally {
      setLoading(false);
    }
  };

  const currency = dashboard.currency || "KES";
  const m = dashboard.metrics;
  const mrrWaterfall = dashboard.mrrWaterfall;
  const cohortRetention = dashboard.cohortRetention || [];
  const anomalyAlerts = dashboard.anomalyAlerts || [];
  const revenueTrend = dashboard.revenueTrend || [];
  const planBreakdown = dashboard.planBreakdown || [];
  const appPerformance = dashboard.applicationPerformance;
  const operationalPriorities = dashboard.operationalPriorities || [];
  const recentActivities = dashboard.recentActivities || [];
  const tasks = dashboard.tasks || [];

  const revenueChartOptions: ApexOptions = useMemo(
    () => ({
      chart: {
        type: "bar",
        stacked: false,
        toolbar: { show: false },
        background: "transparent",
        fontFamily: "inherit",
      },
      theme: { mode: isDark ? "dark" : "light" },
      colors: ["#10B981", "#F59E0B", "#EF4444"],
      plotOptions: {
        bar: {
          borderRadius: 6,
          columnWidth: "48%",
        },
      },
      dataLabels: { enabled: false },
      xaxis: {
        categories: revenueTrend.map((p) => p.label),
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: isDark ? "#94A3B8" : "#64748B", fontSize: "12px" } },
      },
      yaxis: {
        labels: {
          style: { colors: isDark ? "#94A3B8" : "#64748B", fontSize: "12px" },
          formatter: (val: number) => formatMoney(val, currency),
        },
      },
      grid: {
        borderColor: isDark ? "#1E293B" : "#E2E8F0",
        strokeDashArray: 4,
      },
      legend: {
        position: "top",
        horizontalAlign: "right",
        labels: { colors: isDark ? "#CBD5E1" : "#334155" },
      },
      tooltip: {
        theme: isDark ? "dark" : "light",
        y: {
          formatter: (val: number) => formatMoney(val, currency),
        },
      },
    }),
    [revenueTrend, isDark, currency],
  );

  const revenueSeries = useMemo(
    () => [
      { name: "Collected", data: revenueTrend.map((p) => p.collected) },
      { name: "Pending", data: revenueTrend.map((p) => p.pending) },
      { name: "Failed", data: revenueTrend.map((p) => p.failed) },
    ],
    [revenueTrend],
  );

  const hasRevenueData = revenueTrend.some(
    (p) => p.collected > 0 || p.pending > 0 || p.failed > 0,
  );

  const activePlanSlices = planBreakdown.filter((p) => p.subscribers > 0);
  const planChartOptions: ApexOptions = useMemo(
    () => ({
      chart: {
        type: "donut",
        background: "transparent",
        fontFamily: "inherit",
      },
      theme: { mode: isDark ? "dark" : "light" },
      colors: ["#6366F1", "#10B981", "#0EA5E9", "#F59E0B", "#EC4899"],
      labels: activePlanSlices.map((p) => p.planName),
      legend: {
        position: "bottom",
        labels: { colors: isDark ? "#CBD5E1" : "#334155" },
      },
      dataLabels: { enabled: false },
      plotOptions: {
        pie: {
          donut: {
            size: "68%",
            labels: {
              show: true,
              name: { color: isDark ? "#CBD5E1" : "#475569" },
              value: {
                color: isDark ? "#F8FAFC" : "#0F172A",
                formatter: (val) => `${val} subs`,
              },
            },
          },
        },
      },
      tooltip: { theme: isDark ? "dark" : "light" },
    }),
    [activePlanSlices, isDark],
  );

  const kpiCards = [
    {
      title: "Monthly Recurring Revenue (MRR)",
      value: formatMoney(m?.mrr ?? 0, currency),
      sub: `ARR: ${formatMoney(m?.arr ?? 0, currency)}`,
      badge:
        m && m.mrrGrowth !== 0
          ? `${m.mrrGrowth > 0 ? "+" : ""}${m.mrrGrowth}% vs prev`
          : "Projected recurring",
      positive: (m?.mrrGrowth ?? 0) >= 0,
      icon: ArrowTrendingUpIcon,
      accent: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-400",
      href: `${baseAdmin}/saas-plans`,
    },
    {
      title: "Collected Revenue",
      value: formatMoney(m?.collectedRevenue ?? 0, currency),
      sub: `This month: ${formatMoney(m?.monthlyRevenue ?? 0, currency)}`,
      badge: `ARPU: ${formatMoney(m?.arpu ?? 0, currency)}`,
      positive: true,
      icon: CurrencyDollarIcon,
      accent: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
      href: `${baseAdmin}/saas-billing`,
    },
    {
      title: "Active Subscriptions",
      value: String(m?.activeSubscriptions ?? 0),
      sub: `${m?.trialSubscriptions ?? 0} trialing · ${m?.cancelledSubscriptions ?? 0} cancelled · ${m?.expiredSubscriptions ?? 0} expired`,
      badge: `${m?.totalSubscribers ?? 0} total subscribers`,
      positive: true,
      icon: UserGroupIcon,
      accent: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400",
      href: `${baseAdmin}/saas-plans`,
    },
    {
      title: "SaaS Products & Apps",
      value: String(m?.totalProducts ?? 0),
      sub: `${m?.publishedApplications ?? 0} published · ${m?.draftApplications ?? 0} draft`,
      badge: `${m?.activePlans ?? 0} active plans`,
      positive: true,
      icon: CubeTransparentIcon,
      accent: "bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-400",
      href: `${baseAdmin}/listings`,
    },
  ];

  const billingHealthCards = [
    {
      label: "Pending Payments",
      value: formatMoney(m?.pendingPaymentsAmount ?? 0, currency),
      count: `${m?.pendingPaymentsCount ?? 0} pending items`,
      href: `${baseAdmin}/subscriptionpayments`,
      tone: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20",
    },
    {
      label: "Failed Payments",
      value: formatMoney(m?.failedPaymentsAmount ?? 0, currency),
      count: `${m?.failedPaymentsCount ?? 0} failed${
        m?.failedPaymentRate !== null && m?.failedPaymentRate !== undefined
          ? ` (${m.failedPaymentRate}%)`
          : ""
      }`,
      href: `${baseAdmin}/subscriptionpayments`,
      tone: "text-rose-600 dark:text-rose-400",
      bg: "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20",
    },
    {
      label: "Upcoming Renewals (30d)",
      value: String(m?.upcomingRenewalsCount ?? 0),
      count: `${m?.expiringTrialsCount ?? 0} trials expiring in 14d`,
      href: `${baseAdmin}/saas-plans`,
      tone: "text-sky-600 dark:text-sky-400",
      bg: "bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/20",
    },
    {
      label: "Churn & Retention",
      value: `${m?.churnRate ?? 0}%`,
      count:
        m?.renewalSuccessRate !== null && m?.renewalSuccessRate !== undefined
          ? `Renewal success: ${m.renewalSuccessRate}%`
          : `${m?.monthlySubscriptions ?? 0} monthly · ${m?.annualSubscriptions ?? 0} annual`,
      href: `${baseAdmin}/saas-plans`,
      tone: "text-slate-700 dark:text-slate-200",
      bg: "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700",
    },
  ];

  return (
    <div className="max-w-screen-2xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8 text-slate-900 dark:text-slate-100">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {dashboard.companyName || "SaaS & Web Apps"} Control Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time SaaS revenue, subscription lifecycle, application catalog, and billing operations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 shadow-sm">
            {(["7d", "30d", "90d", "12m"] as SaaSPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePeriodChange(p)}
                disabled={loading}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  period === p
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handlePeriodChange(period)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            title="Export Board Pack CSV"
          >
            <ArrowDownTrayIcon className="w-4 h-4" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            title="Print / Save PDF Board Report"
          >
            <PrinterIcon className="w-4 h-4" />
            PDF
          </button>

          <Link
            href={`${baseAdmin}/listings`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
          >
            Manage Products
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => handlePeriodChange(period)}
            className="underline font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {/* Proactive Anomaly Alerts */}
      {anomalyAlerts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {anomalyAlerts.map((alert) => (
            <div
              key={alert.id}
              className={`p-4 rounded-xl border flex items-start justify-between gap-3 ${
                alert.severity === "critical"
                  ? "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200"
                  : "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <ExclamationTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">{alert.title}</p>
                  <p className="text-xs opacity-90 mt-0.5">{alert.description}</p>
                </div>
              </div>
              <Link
                href={alert.href}
                className="shrink-0 text-xs font-semibold underline hover:opacity-80"
              >
                {alert.actionLabel}
              </Link>
            </div>
          ))}
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {kpiCards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 shadow-sm hover:shadow-md transition-all"
          >
            <div className="flex items-start justify-between gap-3">
              <div className={`rounded-xl p-2.5 ${card.accent}`}>
                <card.icon className="w-5 h-5" />
              </div>
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {card.badge}
              </span>
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-4">
              {card.title}
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {card.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 truncate">
              {card.sub}
            </p>
          </Link>
        ))}
      </div>

      {/* Billing & Operational Health Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {billingHealthCards.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={`p-4 rounded-xl border transition-all hover:shadow-sm ${item.bg}`}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {item.label}
            </p>
            <p className={`text-xl font-bold mt-1 ${item.tone}`}>{item.value}</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{item.count}</p>
          </Link>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Revenue & Collections Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Collected payments vs pending receivables vs failed attempts ({currency})
              </p>
            </div>
            <Link
              href={`${baseAdmin}/saas-billing`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              View Ledger →
            </Link>
          </div>
          {hasRevenueData ? (
            <ApexCharts
              options={revenueChartOptions}
              series={revenueSeries}
              type="bar"
              height={300}
            />
          ) : (
            <div className="h-[300px] flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <CreditCardIcon className="w-10 h-10 mb-2 opacity-50" />
              <p className="text-sm font-medium">No payment transactions recorded in this window</p>
              <p className="text-xs mt-1">
                Completed, pending, and failed subscription payments will appear here automatically.
              </p>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Subscriptions by Plan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Active & historical plan distribution
              </p>
            </div>
            <Link
              href={`${baseAdmin}/saas-plans`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Plans →
            </Link>
          </div>
          {activePlanSlices.length > 0 ? (
            <ApexCharts
              options={planChartOptions}
              series={activePlanSlices.map((p) => p.subscribers)}
              type="donut"
              height={300}
            />
          ) : (
            <div className="h-[300px] flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <ChartBarSquareIcon className="w-10 h-10 mb-2 opacity-50" />
              <p className="text-sm font-medium">No plan subscriptions yet</p>
              <Link
                href={`${baseAdmin}/saas-plans`}
                className="mt-3 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Create or manage plans →
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* MRR Waterfall & Cohort Retention Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                MRR Waterfall & Net Retention
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Monthly recurring revenue movements & retention economics
              </p>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              NRR: {mrrWaterfall?.nrr ?? 100}%
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: "New MRR", val: mrrWaterfall?.newMrr ?? 0, tone: "text-emerald-600 dark:text-emerald-400" },
              { label: "Expansion MRR", val: mrrWaterfall?.expansionMrr ?? 0, tone: "text-sky-600 dark:text-sky-400" },
              { label: "Contraction", val: -(mrrWaterfall?.contractionMrr ?? 0), tone: "text-amber-600 dark:text-amber-400" },
              { label: "Churned MRR", val: -(mrrWaterfall?.churnedMrr ?? 0), tone: "text-rose-600 dark:text-rose-400" },
              { label: "Net New MRR", val: mrrWaterfall?.netNewMrr ?? 0, tone: "text-indigo-600 dark:text-indigo-400" },
              { label: "Rev Churn", val: null, text: `${mrrWaterfall?.revenueChurnRate ?? 0}%`, tone: "text-slate-700 dark:text-slate-200" },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70"
              >
                <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                  {item.label}
                </p>
                <p className={`text-base font-bold mt-1 ${item.tone}`}>
                  {item.text ?? formatMoney(item.val ?? 0, currency)}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Cohort Retention Matrix (6M)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Subscriber retention percentage by signup month (M0–M5)
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 text-left font-semibold">Cohort</th>
                  <th className="py-2 text-right font-semibold">Size</th>
                  {["M0", "M1", "M2", "M3", "M4", "M5"].map((h) => (
                    <th key={h} className="py-2 text-center font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cohortRetention.map((row) => (
                  <tr key={row.cohortLabel}>
                    <td className="py-2 font-semibold text-slate-800 dark:text-slate-200">
                      {row.cohortLabel}
                    </td>
                    <td className="py-2 text-right text-slate-500 dark:text-slate-400">
                      {row.cohortSize}
                    </td>
                    {row.retentionByMonth.map((pct, idx) => (
                      <td key={idx} className="py-1.5 px-1 text-center">
                        {pct === null ? (
                          <span className="text-slate-400 dark:text-slate-600">—</span>
                        ) : (
                          <span
                            className={`inline-block w-11 py-0.5 rounded font-semibold ${
                              pct >= 80
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                                : pct >= 50
                                ? "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                            }`}
                          >
                            {pct}%
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Operational Priorities & Application Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Operational Priorities */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Subscription Operations Queue
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Failed payments, overdue invoices, expiring trials, and renewals
              </p>
            </div>
            <Link
              href={`${baseAdmin}/subscriptionpayments`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              All Payments →
            </Link>
          </div>
          {operationalPriorities.length === 0 ? (
            <div className="py-10 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <CheckCircleIcon className="w-9 h-9 mx-auto mb-2 text-emerald-500 opacity-80" />
              <p className="text-sm font-medium">No urgent billing or renewal issues</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {operationalPriorities.map((item) => (
                <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    {item.subscriptionId ? (
                      <button
                        type="button"
                        onClick={() => setSelectedSubId(item.subscriptionId!)}
                        className="text-left text-sm font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 truncate block w-full"
                      >
                        {item.title}
                      </button>
                    ) : (
                      <Link
                        href={item.href}
                        className="text-sm font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 truncate block"
                      >
                        {item.title}
                      </Link>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.subtitle}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {formatMoney(item.amount, currency)}
                    </p>
                    <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {item.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Application Performance */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Application Catalog Performance
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Top SaaS products by revenue & orders ({appPerformance?.noSubscribersCount ?? 0} with 0 orders)
              </p>
            </div>
            <Link
              href={`${baseAdmin}/listings`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Manage Apps →
            </Link>
          </div>
          {!appPerformance || appPerformance.topByRevenue.length === 0 ? (
            <div className="py-10 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <CubeTransparentIcon className="w-9 h-9 mx-auto mb-2 opacity-50" />
              <p className="text-sm font-medium">No SaaS products published yet</p>
              <Link
                href={`${baseAdmin}/listings`}
                className="mt-2 inline-block text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Create your first SaaS product →
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500 dark:text-slate-400">
                    <th className="pb-2 font-semibold">Application</th>
                    <th className="pb-2 font-semibold">Status</th>
                    <th className="pb-2 font-semibold text-right">Orders</th>
                    <th className="pb-2 font-semibold text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {appPerformance.topByRevenue.map((app) => (
                    <tr key={app.id}>
                      <td className="py-2.5 font-medium text-slate-800 dark:text-slate-100 truncate max-w-[180px]">
                        {app.name}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            app.status === "ACTIVE" && app.isAvailable
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {app.status === "ACTIVE" && app.isAvailable ? "Published" : app.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-slate-600 dark:text-slate-300">
                        {app.subscribersOrOrders}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-slate-900 dark:text-white">
                        {formatMoney(app.revenue, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity & Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Recent Activity</h2>
            <Link
              href={`${baseAdmin}/saas-users`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Users →
            </Link>
          </div>
          {recentActivities.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              No recent activity recorded for this workspace.
            </p>
          ) : (
            <ul className="space-y-3">
              {recentActivities.map((act) => (
                <li
                  key={act.id}
                  className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                >
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      {act.type}
                    </span>
                    <p className="text-sm text-slate-800 dark:text-slate-100 truncate">
                      {act.description}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {new Date(act.timestamp).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Workspace Tasks</h2>
            <Link
              href={`${baseAdmin}/notifications`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Notifications →
            </Link>
          </div>
          {tasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              No pending tasks for this workspace.
            </p>
          ) : (
            <ul className="space-y-3">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex justify-between items-center p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl"
                >
                  <div className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                    <WrenchIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>{task.name}</span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {task.dueDate} · {task.dueTime}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Subscriber360Drawer
        subscriptionId={selectedSubId}
        onClose={() => setSelectedSubId(null)}
        onActionSuccess={() => handlePeriodChange(period)}
      />
    </div>
  );
}
