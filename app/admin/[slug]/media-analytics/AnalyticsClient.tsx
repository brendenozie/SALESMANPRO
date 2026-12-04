"use client";

import React, { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  UsersIcon,
  EyeIcon,
  FilmIcon,
  SparklesIcon,
  CalendarDaysIcon,
  ArrowPathIcon,
  CurrencyDollarIcon,
  Squares2X2Icon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";

const ApexCharts = dynamic(() => import("react-apexcharts"), { ssr: false });

export interface DashboardCardProps {
  title: string;
  value: string;
  gradient: string;
}

interface AnalyticsClientProps {
  companyId: string;
  currency?: string;
  slug?: string;
}

function useGlobalDarkMode(): boolean {
  const { resolvedTheme } = useTheme();
  const [domDark, setDomDark] = useState(false);

  useEffect(() => {
    const sync = () => {
      setDomDark(document.documentElement.classList.contains("dark"));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return domDark || resolvedTheme === "dark";
}

const getCardIcon = (title: string) => {
  if (title.includes("View")) return EyeIcon;
  if (title.includes("Content") && !title.includes("Revenue")) return FilmIcon;
  if (title.includes("Subscriber") || title.includes("User")) return UsersIcon;
  if (title.includes("Revenue")) return CurrencyDollarIcon;
  return SparklesIcon;
};

const DashboardCard: React.FC<DashboardCardProps> = ({ title, value, gradient }) => {
  const Icon = getCardIcon(title);
  return (
    <div
      className={`relative p-5 rounded-2xl shadow-sm overflow-hidden bg-gradient-to-br ${gradient} text-white`}
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-semibold text-white/85 uppercase tracking-wider mb-1">
            {title}
          </h3>
          <p className="text-2xl sm:text-3xl font-extrabold">{value}</p>
        </div>
        <div className="bg-white/15 p-3 rounded-xl">
          <Icon className="h-6 w-6 text-white" />
        </div>
      </div>
    </div>
  );
};

export default function AnalyticsClient({
  companyId,
  currency = "KES",
  slug,
}: AnalyticsClientProps) {
  const isDark = useGlobalDarkMode();
  const [selectedRange, setSelectedRange] = useState<number>(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/media-analytics?companyId=${encodeURIComponent(companyId)}&range=${selectedRange}`,
        { credentials: "include" }
      );
      if (!res.ok) {
        throw new Error(`Failed to load analytics (${res.status})`);
      }
      const json = await res.json();
      if (json.success && json.data) {
        setData(json.data);
      } else {
        throw new Error(json.message || "Unexpected response");
      }
    } catch (err: any) {
      setError(err?.message || "Failed to fetch analytics");
    } finally {
      setLoading(false);
    }
  }, [companyId, selectedRange]);

  useEffect(() => {
    if (companyId) fetchAnalytics();
  }, [companyId, fetchAnalytics]);

  const dailyViews = data?.dailyViewsData || [];
  const topContentCategories = data?.topContent?.categories || ["No published videos yet"];
  const topContentData = data?.topContent?.data || [0];
  const formatLabels = data?.formatBreakdown?.labels || [
    "Videos",
    "Articles",
    "Photo Albums",
    "Podcasts",
  ];
  const formatData = data?.formatBreakdown?.data || [0, 0, 0, 0];
  const hasFormatData = formatData.some((n: number) => n > 0);
  const podcastTelemetry = data?.podcastTelemetry || {
    impressions: 0,
    playStarts: 0,
    completions: 0,
    likes: 0,
    completionRatePct: null,
    topEpisodes: [],
  };
  const overview = data?.overview || [
    { title: "Total Views & Plays", value: "0", gradient: "from-blue-600 to-indigo-700" },
    { title: "Total Content", value: "0", gradient: "from-emerald-600 to-teal-700" },
    { title: "Subscribers & Consumers", value: "0", gradient: "from-purple-600 to-pink-700" },
    {
      title: `Content Revenue (${selectedRange}d)`,
      value: `${currency} 0`,
      gradient: "from-amber-600 to-orange-700",
    },
  ];

  const textColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "#1e293b" : "#e2e8f0";

  const areaChartOptions: any = {
    chart: { id: "daily-views-chart", toolbar: { show: false }, background: "transparent" },
    theme: { mode: isDark ? "dark" : "light" },
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: 2.5 },
    xaxis: {
      categories: dailyViews.map((d: any) => d.date),
      labels: { style: { colors: textColor, fontSize: "11px" }, rotate: -25 },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: { labels: { style: { colors: textColor, fontSize: "11px" } } },
    tooltip: { theme: isDark ? "dark" : "light" },
    grid: { borderColor: gridColor, strokeDashArray: 4 },
    fill: {
      type: "gradient",
      gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.05, stops: [0, 100] },
    },
    colors: ["#ec4899"],
  };

  const barChartOptions: any = {
    chart: { id: "top-content-chart", toolbar: { show: false }, background: "transparent" },
    theme: { mode: isDark ? "dark" : "light" },
    plotOptions: { bar: { horizontal: true, borderRadius: 6 } },
    dataLabels: { enabled: false },
    xaxis: {
      categories: topContentCategories,
      labels: { style: { colors: textColor, fontSize: "11px" } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: { labels: { style: { colors: textColor, fontSize: "11px" } } },
    tooltip: { theme: isDark ? "dark" : "light" },
    grid: { borderColor: gridColor },
    colors: ["#0ea5e9"],
  };

  const pieChartOptions: any = {
    chart: { id: "format-data-chart", toolbar: { show: false }, background: "transparent" },
    theme: { mode: isDark ? "dark" : "light" },
    labels: hasFormatData ? formatLabels : ["No Content Yet"],
    legend: { position: "bottom", labels: { colors: textColor } },
    tooltip: { theme: isDark ? "dark" : "light" },
    stroke: { show: false },
    colors: hasFormatData
      ? ["#ec4899", "#0ea5e9", "#10b981", "#f59e0b"]
      : [isDark ? "#334155" : "#cbd5e1"],
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm">
          <div>
            {slug && (
              <Link
                href={`/admin/${slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline mb-2"
              >
                <ArrowLeftIcon className="w-3.5 h-3.5" /> Back to Dashboard
              </Link>
            )}
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
              Media & Audience{" "}
              <span className="text-sky-600 dark:text-sky-400">Analytics</span>
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              Content views, podcast plays, catalog breakdown, and verified revenue over the selected window.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchAnalytics()}
              className="p-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition"
              title="Refresh"
            >
              <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold">
              <CalendarDaysIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <select
                value={selectedRange}
                onChange={(e) => setSelectedRange(Number(e.target.value))}
                className="bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              >
                <option value={7} className="bg-white dark:bg-slate-900">Last 7 Days</option>
                <option value={30} className="bg-white dark:bg-slate-900">Last 30 Days</option>
                <option value={90} className="bg-white dark:bg-slate-900">Last 90 Days</option>
              </select>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-between text-sm text-rose-700 dark:text-rose-300">
            <span>{error}</span>
            <button
              type="button"
              onClick={fetchAnalytics}
              className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        {/* Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {overview.map((stat: any) => (
            <DashboardCard key={stat.title} {...stat} />
          ))}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <EyeIcon className="h-5 w-5 text-rose-500" />
              Daily Content Activity ({Math.min(selectedRange, 30)}d)
            </h2>
            <ApexCharts
              options={areaChartOptions}
              series={[{ name: "Activity", data: dailyViews.map((d: any) => d.value) }]}
              type="area"
              height={280}
            />
          </div>

          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <FilmIcon className="h-5 w-5 text-sky-500" />
              Top Performing Videos
            </h2>
            <ApexCharts
              options={barChartOptions}
              series={[{ name: "Views", data: topContentData }]}
              type="bar"
              height={280}
            />
          </div>
        </div>

        {/* Content Format Breakdown & Podcast Telemetry */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Squares2X2Icon className="h-5 w-5 text-emerald-500" />
              Content Format Breakdown
            </h2>
            <div className="flex justify-center items-center w-full">
              <ApexCharts
                options={pieChartOptions}
                series={hasFormatData ? formatData : [1]}
                type="pie"
                height={280}
              />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Podcast & Audio Telemetry ({selectedRange}d)
                </h2>
                {slug && (
                  <Link
                    href={`/admin/${slug}/podcast`}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Manage Podcasts →
                  </Link>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">Play Starts</p>
                  <p className="text-lg font-black text-slate-900 dark:text-white">
                    {(podcastTelemetry.playStarts || 0).toLocaleString()}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">Completions</p>
                  <p className="text-lg font-black text-slate-900 dark:text-white">
                    {(podcastTelemetry.completions || 0).toLocaleString()}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">Completion Rate</p>
                  <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                    {podcastTelemetry.completionRatePct !== null
                      ? `${podcastTelemetry.completionRatePct}%`
                      : "—"}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">Likes</p>
                  <p className="text-lg font-black text-slate-900 dark:text-white">
                    {(podcastTelemetry.likes || 0).toLocaleString()}
                  </p>
                </div>
              </div>

              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Top Episodes by Plays
              </h3>
              {!podcastTelemetry.topEpisodes || podcastTelemetry.topEpisodes.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-center">
                  No podcast play metrics recorded in this period.
                </p>
              ) : (
                <div className="space-y-2">
                  {podcastTelemetry.topEpisodes.map((ep: any) => (
                    <div
                      key={ep.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/50 text-xs"
                    >
                      <span className="font-semibold text-slate-900 dark:text-white truncate pr-3">
                        {ep.title}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300 shrink-0 font-medium">
                        {ep.playStarts.toLocaleString()} plays · {ep.completionRatePct}% done
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
