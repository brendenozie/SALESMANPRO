"use client";

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import dynamic from 'next/dynamic';
import {
  UsersIcon,
  CurrencyDollarIcon,
  CalendarDaysIcon,
  ClockIcon,
  ArrowRightIcon,
  BriefcaseIcon,
  ArrowPathIcon,
  ExclamationCircleIcon,
  ChartBarSquareIcon,
  BookOpenIcon,
  PuzzlePieceIcon,
  CubeIcon,
  DocumentTextIcon,
  BanknotesIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';

const Chart = dynamic(() => import('react-apexcharts'), { ssr: false });

const apiBaseUrl = "/api";

function useGlobalDarkMode(): boolean {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const checkDark = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    checkDark();
    const observer = new MutationObserver(checkDark);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

function formatMoney(amount: number, currency: string): string {
  const safeCurrency = (currency || "KES").toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: safeCurrency,
      maximumFractionDigits: 0,
    }).format(amount || 0);
  } catch {
    return `${safeCurrency} ${Number(amount || 0).toLocaleString()}`;
  }
}

// --- APEX CHART COMPONENTS ---

const QRRChart: React.FC<{
  data: { labels: string[]; values: number[] } | null;
  currency: string;
  isDark: boolean;
}> = ({ data, currency, isDark }) => {
  if (!data || !data.values?.length) {
    return (
      <div className="h-[250px] flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 p-6">
        <ChartBarSquareIcon className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No revenue transactions recorded yet</p>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
          6-month revenue trajectory will appear automatically as orders and invoices are settled.
        </p>
      </div>
    );
  }

  const series = [{ name: "Revenue", data: data.values }];
  const labelColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "#1e293b" : "#f1f5f9";

  const options: any = {
    chart: { type: 'area', toolbar: { show: false }, zoom: { enabled: false }, background: 'transparent' },
    colors: ['#4f46e5'],
    fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.05 } },
    dataLabels: { enabled: false },
    stroke: { curve: 'smooth', width: 3 },
    xaxis: {
      categories: data.labels,
      labels: { style: { colors: labelColor } },
      axisBorder: { color: gridColor },
      axisTicks: { color: gridColor },
    },
    yaxis: {
      labels: {
        style: { colors: labelColor },
        formatter: (val: number) =>
          val >= 1000 ? `${currency} ${(val / 1000).toFixed(1)}k` : `${currency} ${val}`,
      },
    },
    grid: { borderColor: gridColor },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      y: { formatter: (val: number) => formatMoney(val, currency) },
    },
  };

  return <Chart options={options} series={series} type="area" height={250} />;
};

const ConversionFunnelChart: React.FC<{
  data: { labels?: string[]; values: number[] } | null;
  isDark: boolean;
}> = ({ data, isDark }) => {
  if (!data || !data.values?.length) {
    return (
      <div className="h-[250px] flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 p-6">
        <UsersIcon className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No pipeline activity yet</p>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
          Client acquisition stages will populate as leads and consultations are logged.
        </p>
      </div>
    );
  }

  const series = [{ name: "Prospects", data: data.values }];
  const labelColor = isDark ? "#94a3b8" : "#64748b";

  const options: any = {
    chart: { type: 'bar', toolbar: { show: false }, background: 'transparent' },
    plotOptions: {
      bar: { borderRadius: 4, horizontal: true, barHeight: '70%', distributed: true },
    },
    colors: ['#818cf8', '#6366f1', '#4f46e5', '#4338ca', '#3730a3'],
    dataLabels: {
      enabled: true,
      textAnchor: 'start',
      style: { colors: ['#fff'] },
      formatter: (val: any, opt: any) => `${opt.w.globals.labels[opt.dataPointIndex]}: ${val}`,
    },
    xaxis: {
      categories: data.labels || ['Leads', 'Qualified', 'Consulted', 'Proposed', 'Won'],
      labels: { style: { colors: labelColor } },
    },
    yaxis: { labels: { show: false } },
    grid: { show: false },
    legend: { show: false },
    tooltip: { theme: isDark ? 'dark' : 'light' },
  };

  return <Chart options={options} series={series} type="bar" height={250} />;
};

// --- INTERFACES & TYPES ---
export interface CoachTask {
  id: string;
  name: string;
  status?: string;
  dueDate: string;
  dueTime: string;
  priority: 'High' | 'Medium' | 'Low';
}

export interface UpcomingSessionItem {
  id: string;
  clientName: string;
  serviceName: string;
  date: string;
  time: string;
  status: string;
}

export interface CoachDashboardData {
  currency?: string;
  metrics: {
    activeClients: number;
    newClientsMonth?: number;
    sessionsThisWeek: number;
    todaySessions?: number;
    pendingRequests?: number;
    completedSessions?: number;
    cancelledSessions?: number;
    completionRate?: number | null;
    programSalesYTD: number;
    billedRevenueYTD: number;
    monthlyRevenue?: number;
    revenueChangePercent?: number | null;
    outstandingAmount?: number;
    outstandingInvoicesCount?: number;
    activeOfferings?: number;
    openLeads: number;
  };
  upcomingSessions?: UpcomingSessionItem[];
  tasks: CoachTask[];
  charts: {
    qrr: { labels: string[]; values: number[] } | null;
    funnel: { labels?: string[]; values: number[] } | null;
  };
}

// --- SUB-COMPONENTS ---
const MainMetricCard: React.FC<{
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ElementType;
  accentBg: string;
  accentText: string;
  link: string;
}> = ({ title, value, subtitle, icon: Icon, accentBg, accentText, link }) => (
  <Link href={link} className="block group">
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative p-6 rounded-3xl bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 transition-all hover:shadow-lg hover:-translate-y-0.5"
    >
      <div className="flex items-center justify-between mb-4">
        <div className={`rounded-2xl p-3 ${accentBg}`}>
          <Icon className={`w-6 h-6 ${accentText}`} />
        </div>
        <ArrowRightIcon className="w-5 h-5 text-slate-300 dark:text-slate-600 group-hover:text-indigo-500 transition-colors" />
      </div>
      <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{title}</p>
      <p className="text-3xl font-black text-slate-900 dark:text-white mt-1">
        {typeof value === "number" ? value.toLocaleString() : value}
      </p>
      {subtitle && (
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{subtitle}</p>
      )}
    </motion.div>
  </Link>
);

export default function CoachDashboardClient({
  metrics: initialMetrics,
  tasks: initialTasks,
  charts: initialCharts,
  upcomingSessions: initialUpcomingSessions,
  currency: initialCurrency,
  companyName,
  slug,
}: {
  metrics?: CoachDashboardData["metrics"];
  tasks?: CoachTask[];
  charts?: CoachDashboardData["charts"];
  upcomingSessions?: UpcomingSessionItem[];
  currency?: string;
  companyName?: string;
  slug?: string;
}) {
  const isDark = useGlobalDarkMode();
  const effectiveSlug = slug || "";

  const [data, setData] = useState<CoachDashboardData | null>(() => {
    if (initialMetrics) {
      return {
        currency: initialCurrency || "KES",
        metrics: initialMetrics,
        upcomingSessions: initialUpcomingSessions || [],
        tasks: initialTasks || [],
        charts: initialCharts || { qrr: null, funnel: null },
      };
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(!initialMetrics);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!effectiveSlug) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/dashboard/coach/${encodeURIComponent(effectiveSlug)}`);
      if (!res.ok) throw new Error(`Failed to load coach data (HTTP ${res.status})`);
      const json = await res.json();
      if (json.data) {
        setData(json.data);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to sync practice data.");
    } finally {
      setIsLoading(false);
    }
  }, [effectiveSlug]);

  useEffect(() => {
    if (initialMetrics) {
      setData({
        currency: initialCurrency || "KES",
        metrics: initialMetrics,
        upcomingSessions: initialUpcomingSessions || [],
        tasks: initialTasks || [],
        charts: initialCharts || { qrr: null, funnel: null },
      });
      setIsLoading(false);
      return;
    }
    fetchData();
  }, [initialMetrics, initialTasks, initialCharts, initialUpcomingSessions, initialCurrency, fetchData]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center text-indigo-600 dark:text-indigo-400">
        <ArrowPathIcon className="w-10 h-10 animate-spin mb-3" />
        <p className="text-sm font-bold uppercase tracking-widest">Loading Practice Overview...</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <ExclamationCircleIcon className="w-12 h-12 text-rose-500 mb-3" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Unable to load dashboard</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-4">{error}</p>
        <button
          onClick={fetchData}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition"
        >
          Retry
        </button>
      </div>
    );
  }

  const currency = data?.currency || initialCurrency || "KES";
  const m = data?.metrics || {
    activeClients: 0,
    sessionsThisWeek: 0,
    programSalesYTD: 0,
    billedRevenueYTD: 0,
    openLeads: 0,
  };

  const metricCards = [
    {
      title: 'Clients',
      value: m.activeClients,
      subtitle: `${m.newClientsMonth ?? 0} new this month`,
      icon: UsersIcon,
      accentBg: 'bg-indigo-50 dark:bg-indigo-950/60',
      accentText: 'text-indigo-600 dark:text-indigo-400',
      link: `/admin/${effectiveSlug}/consumers`,
    },
    {
      title: 'Sessions This Week',
      value: m.sessionsThisWeek,
      subtitle: `${m.todaySessions ?? 0} today · ${m.pendingRequests ?? 0} pending`,
      icon: CalendarDaysIcon,
      accentBg: 'bg-purple-50 dark:bg-purple-950/60',
      accentText: 'text-purple-600 dark:text-purple-400',
      link: `/admin/${effectiveSlug}/appointments`,
    },
    {
      title: 'Programs & Orders YTD',
      value: m.programSalesYTD,
      subtitle: `${m.activeOfferings ?? 0} active services & packages`,
      icon: BookOpenIcon,
      accentBg: 'bg-amber-50 dark:bg-amber-950/60',
      accentText: 'text-amber-600 dark:text-amber-400',
      link: `/admin/${effectiveSlug}/programs`,
    },
    {
      title: 'Outstanding Invoices',
      value: formatMoney(m.outstandingAmount ?? 0, currency),
      subtitle: `${m.outstandingInvoicesCount ?? 0} unpaid invoice(s)`,
      icon: DocumentTextIcon,
      accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
      accentText: 'text-emerald-600 dark:text-emerald-400',
      link: `/admin/${effectiveSlug}/invoices`,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
              {companyName ? `${companyName} · ` : ''}
              <span className="text-indigo-600 dark:text-indigo-400">Practice Command</span>
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm font-medium">
              Clients, consultations, programs, and revenue overview
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/appointments`}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-2.5 rounded-2xl text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Manage Sessions
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/consumers`}
              className="bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 rounded-2xl text-sm font-bold text-white shadow-sm transition"
            >
              + New Client
            </Link>
          </div>
        </header>

        {/* Financial & Pipeline Highlight Row */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-indigo-600 dark:bg-indigo-700 rounded-3xl p-8 text-white flex flex-col justify-between relative overflow-hidden shadow-lg">
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <p className="text-indigo-100 font-bold uppercase tracking-widest text-xs mb-2">
                  Billed Revenue YTD
                </p>
                <h2 className="text-4xl sm:text-5xl font-black">
                  {formatMoney(m.billedRevenueYTD, currency)}
                </h2>
                <p className="text-indigo-100/90 text-sm mt-2">
                  This month: <span className="font-bold text-white">{formatMoney(m.monthlyRevenue ?? 0, currency)}</span>
                </p>
              </div>
              <Link
                href={`/admin/${effectiveSlug}/finance`}
                className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 px-4 py-2 rounded-xl text-xs font-bold transition self-start"
              >
                <BanknotesIcon className="w-4 h-4" />
                Financial Hub
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 relative z-10">
              {m.revenueChangePercent !== null && m.revenueChangePercent !== undefined ? (
                <div className="bg-white/15 backdrop-blur-md px-3.5 py-1.5 rounded-xl text-xs font-bold border border-white/15">
                  {m.revenueChangePercent >= 0 ? `↑ ${m.revenueChangePercent}%` : `↓ ${Math.abs(m.revenueChangePercent)}%`} vs last month
                </div>
              ) : (
                <div className="bg-white/10 px-3.5 py-1.5 rounded-xl text-xs font-medium border border-white/10">
                  Live order &amp; payment ledger
                </div>
              )}
              {m.completionRate !== null && m.completionRate !== undefined && (
                <div className="bg-white/15 backdrop-blur-md px-3.5 py-1.5 rounded-xl text-xs font-bold border border-white/15 flex items-center gap-1.5">
                  <CheckCircleIcon className="w-4 h-4" />
                  {m.completionRate}% session completion
                </div>
              )}
            </div>
            <div className="absolute -right-10 -bottom-10 w-56 h-56 bg-white/10 rounded-full blur-3xl pointer-events-none" />
          </div>

          <div className="bg-amber-400 dark:bg-amber-500 rounded-3xl p-8 text-amber-950 flex flex-col justify-between shadow-lg">
            <div>
              <BriefcaseIcon className="w-9 h-9 mb-3 opacity-80" />
              <p className="font-bold uppercase tracking-widest text-xs mb-1">Open Pipeline Leads</p>
              <h2 className="text-5xl font-black">{m.openLeads.toLocaleString()}</h2>
              <p className="text-xs font-semibold text-amber-900/80 mt-2">
                Active prospects awaiting follow-up or conversion
              </p>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/salesleads`}
              className="w-full text-center bg-amber-950 text-white py-3.5 rounded-2xl text-sm font-bold mt-6 hover:bg-slate-900 transition"
            >
              Open Leads Workspace
            </Link>
          </div>
        </section>

        {/* Core KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {metricCards.map((card) => (
            <MainMetricCard key={card.title} {...card} />
          ))}
        </section>

        {/* Quick Shortcuts */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link
            href={`/admin/${effectiveSlug}/services`}
            className="flex items-center gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 transition text-sm font-bold text-slate-800 dark:text-slate-100"
          >
            <CurrencyDollarIcon className="w-5 h-5 text-indigo-500 shrink-0" />
            <span>Consultation Services</span>
          </Link>
          <Link
            href={`/admin/${effectiveSlug}/packages`}
            className="flex items-center gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 transition text-sm font-bold text-slate-800 dark:text-slate-100"
          >
            <CubeIcon className="w-5 h-5 text-purple-500 shrink-0" />
            <span>Packages &amp; Bundles</span>
          </Link>
          <Link
            href={`/admin/${effectiveSlug}/analytics`}
            className="flex items-center gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 transition text-sm font-bold text-slate-800 dark:text-slate-100"
          >
            <ChartBarSquareIcon className="w-5 h-5 text-emerald-500 shrink-0" />
            <span>Reports &amp; Analytics</span>
          </Link>
          <Link
            href={`/admin/${effectiveSlug}/companyPaymentsDashboard`}
            className="flex items-center gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 transition text-sm font-bold text-slate-800 dark:text-slate-100"
          >
            <BanknotesIcon className="w-5 h-5 text-amber-500 shrink-0" />
            <span>Payments &amp; Payouts</span>
          </Link>
        </section>

        {/* Charts + Sessions & Action Items */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ChartBarSquareIcon className="w-5 h-5 text-indigo-500" />
                  Revenue Trajectory (6 Months)
                </h3>
                <Link
                  href={`/admin/${effectiveSlug}/analytics`}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Full Report →
                </Link>
              </div>
              <QRRChart data={data?.charts.qrr ?? null} currency={currency} isDark={isDark} />
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <UsersIcon className="w-5 h-5 text-purple-500" />
                  Client Acquisition Funnel
                </h3>
                <Link
                  href={`/admin/${effectiveSlug}/analytics?tab=funnel`}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Funnel Telemetry →
                </Link>
              </div>
              <ConversionFunnelChart data={data?.charts.funnel ?? null} isDark={isDark} />
            </div>
          </div>

          <div className="space-y-6">
            {/* Upcoming Sessions */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarDaysIcon className="w-5 h-5 text-indigo-500" />
                  Upcoming Sessions
                </h3>
                <Link
                  href={`/admin/${effectiveSlug}/appointments`}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  View All
                </Link>
              </div>
              {data?.upcomingSessions && data.upcomingSessions.length > 0 ? (
                <div className="space-y-3">
                  {data.upcomingSessions.map((session) => (
                    <div
                      key={session.id}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {session.clientName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {session.serviceName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{session.date}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{session.time || session.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                  No upcoming consultations scheduled.
                </div>
              )}
            </div>

            {/* Action Items */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <PuzzlePieceIcon className="w-5 h-5 text-amber-500" />
                  Action Items
                </h3>
                <Link
                  href={`/admin/${effectiveSlug}/tasks`}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Tasks
                </Link>
              </div>
              {data?.tasks && data.tasks.length > 0 ? (
                <div className="space-y-3">
                  {data.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-600 transition group"
                    >
                      <div className="flex justify-between items-start mb-1.5">
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${
                            task.priority === 'High'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {task.priority}
                        </span>
                        <div className="flex items-center text-slate-400 dark:text-slate-500">
                          <ClockIcon className="w-3.5 h-3.5 mr-1" />
                          <span className="text-xs font-semibold">{task.dueTime}</span>
                        </div>
                      </div>
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-100 leading-snug">{task.name}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                  No open action items.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
