"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ChartBarIcon, ArrowPathIcon, BanknotesIcon,
  ShoppingBagIcon, TagIcon, ClockIcon,
  ArrowTrendingUpIcon, ArrowTrendingDownIcon, SparklesIcon,
  SunIcon, MoonIcon
} from "@heroicons/react/24/outline";

// Lightweight SVG chart components (no external lib needed)
function LineChart({ data, color = "#8b5cf6" }: { data: number[]; color?: string }) {
  if (!data.length) return null;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const W = 100, H = 40;
  const pts = data.map((v, i) => `${(i / (data.length - 1 || 1)) * W},${H - ((v - min) / range) * H}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-16" preserveAspectRatio="none">
      <polyline fill="none" stroke={color} strokeWidth="2.5" points={pts} strokeLinecap="round" strokeLinejoin="round" />
      <defs>
        <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon fill="url(#grad)" points={`0,${H} ${pts} ${W},${H}`} />
    </svg>
  );
}

function BarChart({ data, labels, color = "#06b6d4" }: { data: number[]; labels: string[]; color?: string }) {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end gap-1.5 h-28 w-full pt-4">
      {data.map((v, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1 group h-full justify-end">
          <div className="w-full rounded-t-lg transition-all duration-300 hover:opacity-80 relative shadow-sm"
            style={{ height: `${Math.max((v / max) * 100, 4)}%`, background: color }}>
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-900 dark:bg-slate-800 text-white text-[10px] font-mono px-2 py-0.5 rounded-lg shadow-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 pointer-events-none">
              {v}
            </div>
          </div>
          {labels[i] && <span className="text-slate-400 dark:text-slate-500 text-[9px] truncate max-w-full">{labels[i]}</span>}
        </div>
      ))}
    </div>
  );
}

function DonutChart({ segments }: { segments: { label: string; value: number; color: string }[] }) {
  const total = segments.reduce((s, seg) => s + seg.value, 0) || 1;
  let cumulative = 0;
  const R = 40, cx = 50, cy = 50;
  const paths = segments.map(seg => {
    const pct = seg.value / total;
    const start = cumulative;
    cumulative += pct;
    const startAngle = start * Math.PI * 2 - Math.PI / 2;
    const endAngle = cumulative * Math.PI * 2 - Math.PI / 2;
    const x1 = cx + R * Math.cos(startAngle), y1 = cy + R * Math.sin(startAngle);
    const x2 = cx + R * Math.cos(endAngle), y2 = cy + R * Math.sin(endAngle);
    const large = pct > 0.5 ? 1 : 0;
    return (
      <path key={seg.label}
        d={`M ${cx} ${cy} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} Z`}
        fill={seg.color} className="hover:opacity-80 transition-opacity cursor-pointer" />
    );
  });
  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 justify-center py-2">
      <svg viewBox="0 0 100 100" className="w-32 h-32 flex-shrink-0 drop-shadow-sm">
        <circle cx={cx} cy={cy} r={R} fill="currentColor" className="text-slate-100 dark:text-slate-800/50" />
        {paths}
        <circle cx={cx} cy={cy} r={24} className="fill-white dark:fill-slate-900" />
      </svg>
      <div className="space-y-2 w-full max-w-[180px]">
        {segments.map(seg => (
          <div key={seg.label} className="flex items-center gap-2 text-xs">
            <div className="w-3 h-3 rounded-md flex-shrink-0 shadow-sm" style={{ background: seg.color }} />
            <span className="text-slate-600 dark:text-slate-400 truncate">{seg.label}</span>
            <span className="font-bold text-slate-900 dark:text-white ml-auto">{((seg.value / total) * 100).toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const PERIODS = [{ label: "7 Days", value: 7 }, { label: "30 Days", value: 30 }, { label: "90 Days", value: 90 }, { label: "1 Year", value: 365 }];
const PM_COLORS: Record<string, string> = {
  CASH: "#10b981", MPESA: "#8b5cf6", CARD: "#06b6d4", LOYALTY: "#f59e0b",
  CREDIT: "#ef4444", SPLIT: "#6366f1", UNKNOWN: "#94a3b8",
};

export interface AnalyticsDashboardClientProps {
  companyId: string;
  slug: string;
  currency?: string;
  storeName?: string;
}

export default function AnalyticsDashboardClient({
  companyId,
  slug,
  currency = "KES",
  storeName,
}: AnalyticsDashboardClientProps) {
  const [period, setPeriod] = useState(30);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/analytics/revenue?companyId=${companyId}&period=${period}`);
      const d = await r.json();
      if (r.ok) {
        setData(d);
      } else {
        setError(d.error || `Failed to fetch revenue analytics (HTTP ${r.status})`);
      }
    } catch (err: any) {
      setError(err?.message || "Network error loading analytics");
    } finally {
      setLoading(false);
    }
  }, [companyId, period]);

  useEffect(() => {
    load();
  }, [load]);

  const fmtCurrency = (n: number) =>
    `${currency} ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  const pct = (n: number | null) => (n == null ? "N/A" : `${n > 0 ? "+" : ""}${n.toFixed(1)}%`);

  const revenueArr = data?.dailySeries?.map((d: any) => d.revenue) ?? [];
  const ordersArr = data?.dailySeries?.map((d: any) => d.orders) ?? [];
  const dayLabels = data?.dailySeries?.map((d: any) => d.date.slice(5)) ?? [];
  const hourLabels = Array.from({ length: 24 }, (_, h) => (h % 4 === 0 ? `${h}h` : ""));

  const growth = data?.summary?.revenueGrowth;

  return (
    <div className={`${darkMode ? "dark" : ""} min-h-screen font-sans select-none transition-colors duration-200`}>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16 transition-colors">
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-indigo-600/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 shadow-sm">
              <ChartBarIcon className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Revenue &amp; Operations</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {storeName ? `${storeName} · ` : ""}Gross sales, order volumes, peak hours &amp; payment splits
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 shadow-sm">
              {PERIODS.map(p => (
                <button key={p.value} onClick={() => setPeriod(p.value)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all ${period === p.value ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/25" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"}`}>
                  {p.label}
                </button>
              ))}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition shadow-sm"
              title="Toggle Theme"
            >
              {darkMode ? <SunIcon className="w-4 h-4 text-amber-400" /> : <MoonIcon className="w-4 h-4 text-indigo-600" />}
            </button>

            <button onClick={load} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition shadow-sm" title="Refresh">
              <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin text-indigo-600 dark:text-indigo-400" : ""}`} />
            </button>
          </div>
        </div>

        {loading && !data ? (
          <div className="flex flex-col justify-center items-center py-28 text-slate-400">
            <ArrowPathIcon className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400 mb-2" />
            <p className="text-xs text-slate-500">Loading revenue metrics...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/20 p-6 text-center space-y-3">
            <p className="text-sm text-rose-600 dark:text-rose-400 font-semibold">{error}</p>
            <button
              onClick={load}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition"
            >
              <ArrowPathIcon className="h-4 w-4" /> Try Again
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            
            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: "Total Revenue",
                  value: fmtCurrency(data?.summary?.totalRevenue ?? 0),
                  sub: `${pct(growth)} vs prev period`,
                  icon: BanknotesIcon,
                  color: "from-indigo-600 to-indigo-500",
                  trend: growth,
                },
                {
                  label: "Total Orders",
                  value: (data?.summary?.totalOrders ?? 0).toLocaleString(),
                  sub: `Avg ${fmtCurrency(data?.summary?.avgOrderValue ?? 0)} per order`,
                  icon: ShoppingBagIcon,
                  color: "from-violet-600 to-violet-500",
                  trend: null,
                },
                {
                  label: "Avg Order Value",
                  value: fmtCurrency(data?.summary?.avgOrderValue ?? 0),
                  sub: "Per paid order",
                  icon: TagIcon,
                  color: "from-cyan-600 to-cyan-500",
                  trend: null,
                },
                {
                  label: "Total Discounts",
                  value: fmtCurrency(data?.summary?.totalDiscount ?? 0),
                  sub: `${data?.summary?.totalRevenue ? ((data.summary.totalDiscount / (data.summary.totalRevenue + data.summary.totalDiscount)) * 100).toFixed(1) : 0}% of gross sales`,
                  icon: SparklesIcon,
                  color: "from-amber-500 to-amber-600",
                  trend: null,
                },
              ].map(({ label, value, sub, icon: Icon, color, trend }) => (
                <div key={label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm backdrop-blur-xl transition hover:shadow-md">
                  <div className={`inline-flex p-3 rounded-xl bg-gradient-to-br ${color} mb-3 shadow-md shadow-indigo-600/10`}>
                    <Icon className="h-5 w-5 text-white" />
                  </div>
                  <p className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">{label}</p>
                  <p className="text-2xl font-black text-slate-900 dark:text-white mb-1 font-mono">{value}</p>
                  <p className={`text-xs flex items-center gap-1 font-semibold ${trend != null && trend > 0 ? "text-emerald-600 dark:text-emerald-400" : trend != null && trend < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-500"}`}>
                    {trend != null && trend > 0 && <ArrowTrendingUpIcon className="h-3.5 w-3.5" />}
                    {trend != null && trend < 0 && <ArrowTrendingDownIcon className="h-3.5 w-3.5" />}
                    {sub}
                  </p>
                </div>
              ))}
            </div>

            {/* Revenue Chart & Payment breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm backdrop-blur-xl">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-slate-900 dark:text-white font-bold text-base">Daily Revenue</h2>
                  <span className="text-slate-400 dark:text-slate-500 text-xs font-semibold">{period} days</span>
                </div>
                <div className="pt-2">
                  <LineChart data={revenueArr} color="#8b5cf6" />
                </div>
                <div className="flex justify-between mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                  {period <= 30 && dayLabels.filter((_: any, i: number) => i % Math.ceil(period / 8) === 0).map((l: string) => (
                    <span key={l} className="text-slate-400 dark:text-slate-500 text-[10px] font-mono">{l}</span>
                  ))}
                </div>
              </div>

              {/* Payment breakdown donut */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm backdrop-blur-xl flex flex-col justify-between">
                <h2 className="text-slate-900 dark:text-white font-bold text-base mb-2">Payment Methods</h2>
                <DonutChart
                  segments={(data?.paymentBreakdown ?? []).map((pb: any) => ({
                    label: pb.method,
                    value: pb.revenue,
                    color: PM_COLORS[pb.method] ?? "#94a3b8",
                  }))}
                />
              </div>
            </div>

            {/* Hourly traffic + Top products */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm backdrop-blur-xl">
                <h2 className="text-slate-900 dark:text-white font-bold text-base mb-4 flex items-center gap-2">
                  <ClockIcon className="h-5 w-5 text-cyan-500" /> Hourly Traffic
                </h2>
                <BarChart
                  data={(data?.hourlySeries ?? []).map((h: any) => h.count)}
                  labels={hourLabels}
                  color="#06b6d4"
                />
                <p className="text-slate-400 dark:text-slate-500 text-xs mt-4 text-center">Peak hour analysis — orders by hour of day</p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm backdrop-blur-xl">
                <h2 className="text-slate-900 dark:text-white font-bold text-base mb-4 flex items-center gap-2">
                  <TagIcon className="h-5 w-5 text-violet-500" /> Top Products by Revenue
                </h2>
                <div className="space-y-3">
                  {(data?.topProducts ?? []).slice(0, 7).map((p: any, i: number) => {
                    const maxRev = data.topProducts[0]?._sum?.price ?? 1;
                    const pctWidth = ((p._sum?.price ?? 0) / maxRev) * 100;
                    return (
                      <div key={p.productId ?? i} className="flex items-center gap-3 text-xs">
                        <span className="text-slate-400 dark:text-slate-500 font-mono w-4 text-right">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between mb-1">
                            <span className="text-slate-800 dark:text-slate-200 font-bold truncate">{p.title ?? "Unknown"}</span>
                            <span className="text-violet-600 dark:text-violet-400 font-mono font-bold">{fmtCurrency(p._sum?.price ?? 0)}</span>
                          </div>
                          <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-violet-600 to-violet-400 rounded-full transition-all duration-500"
                              style={{ width: `${pctWidth}%` }} />
                          </div>
                        </div>
                        <span className="text-slate-400 dark:text-slate-500 font-mono text-right w-12">×{p._sum?.quantity ?? 0}</span>
                      </div>
                    );
                  })}
                  {(!data?.topProducts?.length) && <p className="text-slate-400 text-sm text-center py-8">No data yet</p>}
                </div>
              </div>
            </div>

            {/* Daily Orders bar chart */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm backdrop-blur-xl">
              <h2 className="text-slate-900 dark:text-white font-bold text-base mb-2 flex items-center gap-2">
                <ShoppingBagIcon className="h-5 w-5 text-emerald-500" /> Daily Order Volume
              </h2>
              <BarChart data={ordersArr} labels={dayLabels} color="#10b981" />
            </div>

          </div>
        )}
        </div>
      </div>
    </div>
  );
}