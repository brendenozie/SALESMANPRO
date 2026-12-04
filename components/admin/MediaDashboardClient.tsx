"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import {
  FilmIcon,
  DocumentTextIcon,
  UserGroupIcon,
  CurrencyDollarIcon,
  CalendarDaysIcon,
  PlayCircleIcon,
  ChartBarIcon,
  PlusIcon,
  SignalIcon,
  Cog6ToothIcon,
  CheckCircleIcon,
  XMarkIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  FolderIcon,
  MicrophoneIcon,
  PhotoIcon,
  SparklesIcon,
  BanknotesIcon,
  ClockIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/outline";
import {
  MEDIA_MODE_PRESETS,
  MediaBusinessMode,
  MediaModuleKey,
  MediaProfileConfig,
} from "@/lib/media/mediaProfile";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

export type MediaDashboardRange = "7d" | "30d" | "90d" | "all";

interface Task {
  id: string;
  name: string;
  dueDate: string;
  dueTime: string;
}

interface MediaMetrics {
  totalVideos: number;
  publishedVideos?: number;
  queuedVideos?: number;
  totalArticles: number;
  publishedArticles?: number;
  draftArticles?: number;
  totalPhotoAlbums?: number;
  totalPodcasts?: number;
  totalContentItems?: number;
  publishedContent?: number;
  draftContent?: number;
  premieresScheduled: number;
  totalMediaAssets?: number;
  failedMediaAssets?: number;
  processingMediaAssets?: number;
  pendingMediaApprovals?: number;
  totalStorageBytes?: number;
  failedMediaJobs?: number;
  queuedMediaJobs?: number;
  activeSubscribers: number;
  newConsumersInRange?: number;
  activeMembershipPlans?: number;
  activeSubscriptionsCount?: number;
  activeSponsors?: number;
  revenueThisMonth: number;
  subscriptionRevenue?: number;
  contentSalesRevenue?: number;
  billingRevenue?: number;
  revenueChangePct?: number | null;
  pendingPaymentsAmount?: number;
  pendingPaymentsCount?: number;
  failedPaymentsCount?: number;
  currency?: string;
}

interface MediaDashboardData {
  range?: MediaDashboardRange;
  metrics: MediaMetrics;
  viewerTrends?: Array<{ date?: string; label: string; views: number; revenue?: number }>;
  distribution?: Array<{ label: string; count: number }>;
  topVideos?: Array<{ id: string; title: string; views: number; status: string }>;
  upcomingReleases?: Array<{ id: string; title: string; type: string; publishDate: string | null }>;
  recentTransactions?: Array<{
    id: string;
    contentType: string;
    amount: number;
    currency: string;
    paymentStatus: string;
    createdAt: string;
  }>;
  mediaProfile?: MediaProfileConfig;
  tasks: Task[];
}

type Props = MediaDashboardData & {
  slug: string;
  companyId?: string;
  companyName?: string;
};

const RANGE_OPTIONS: Array<{ value: MediaDashboardRange; label: string }> = [
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
  { value: "all", label: "All Time" },
];

const MODULE_LABELS: Array<{ key: MediaModuleKey; label: string }> = [
  { key: "videos", label: "Video Streaming & Albums" },
  { key: "articles", label: "Editorial & Articles" },
  { key: "galleries", label: "Photo Galleries" },
  { key: "podcasts", label: "Audio & Podcasts" },
  { key: "events", label: "Events & Ticketing" },
  { key: "sponsors", label: "Sponsors & Ad Placements" },
  { key: "subscriptions", label: "Paid Access & Memberships" },
  { key: "aiStudio", label: "AI Media Studio" },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(val >= 10 || idx < 2 ? 0 : 1)} ${units[idx]}`;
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

const ActivityTrendChart = ({
  trends,
  metricMode,
  currency,
  isDark,
}: {
  trends: Array<{ label: string; views: number; revenue?: number }>;
  metricMode: "views" | "revenue";
  currency: string;
  isDark: boolean;
}) => {
  const categories = trends.map((t) => t.label);
  const data = trends.map((t) => (metricMode === "revenue" ? t.revenue || 0 : t.views || 0));

  const series = [
    {
      name: metricMode === "revenue" ? `Revenue (${currency})` : "Audience Activity",
      data,
    },
  ];

  const textColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "#1e293b" : "#e2e8f0";
  const accent = metricMode === "revenue" ? "#10b981" : "#0ea5e9";

  const options: any = {
    chart: {
      type: "area",
      toolbar: { show: false },
      background: "transparent",
      fontFamily: "inherit",
    },
    colors: [accent],
    stroke: { curve: "smooth", width: 2.5 },
    fill: {
      type: "gradient",
      gradient: { opacityFrom: isDark ? 0.35 : 0.28, opacityTo: 0.02 },
    },
    dataLabels: { enabled: false },
    grid: { borderColor: gridColor, strokeDashArray: 4 },
    xaxis: {
      categories,
      labels: { style: { colors: textColor, fontSize: "11px" }, rotate: -25 },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      labels: {
        style: { colors: textColor, fontSize: "11px" },
        formatter: (val: number) =>
          metricMode === "revenue"
            ? `${currency} ${Math.round(val).toLocaleString()}`
            : Math.round(val).toLocaleString(),
      },
    },
    tooltip: {
      theme: isDark ? "dark" : "light",
      y: {
        formatter: (val: number) =>
          metricMode === "revenue"
            ? `${currency} ${Number(val || 0).toLocaleString()}`
            : `${Number(val || 0).toLocaleString()} interactions`,
      },
    },
    theme: { mode: isDark ? "dark" : "light" },
  };

  return <Chart options={options} series={series} type="area" height={260} />;
};

const CategoryDonutChart = ({
  distribution,
  isDark,
}: {
  distribution: Array<{ label: string; count: number }>;
  isDark: boolean;
}) => {
  const hasAny = distribution.some((d) => d.count > 0);
  const labels = hasAny ? distribution.map((d) => d.label) : ["No Content Yet"];
  const series = hasAny ? distribution.map((d) => d.count) : [1];

  const options: any = {
    chart: { type: "donut", background: "transparent", fontFamily: "inherit" },
    labels,
    colors: hasAny
      ? ["#0ea5e9", "#6366f1", "#ec4899", "#f59e0b"]
      : [isDark ? "#334155" : "#cbd5e1"],
    plotOptions: {
      pie: {
        donut: {
          size: "72%",
          labels: {
            show: true,
            name: { color: isDark ? "#cbd5e1" : "#475569" },
            value: { color: isDark ? "#f8fafc" : "#0f172a", fontWeight: 800 },
            total: {
              show: true,
              label: hasAny ? "Total Items" : "Empty",
              color: isDark ? "#94a3b8" : "#64748b",
              formatter: () =>
                hasAny
                  ? String(distribution.reduce((acc, d) => acc + d.count, 0))
                  : "0",
            },
          },
        },
      },
    },
    dataLabels: { enabled: false },
    legend: {
      position: "bottom",
      labels: { colors: isDark ? "#cbd5e1" : "#475569" },
    },
    tooltip: { theme: isDark ? "dark" : "light" },
    theme: { mode: isDark ? "dark" : "light" },
    stroke: { show: false },
  };

  return <Chart options={options} series={series} type="donut" height={250} />;
};

export default function MediaDashboardClient({
  metrics: initialMetrics,
  tasks: initialTasks = [],
  viewerTrends: initialTrends = [],
  distribution: initialDistribution = [],
  topVideos: initialTopVideos = [],
  upcomingReleases: initialUpcoming = [],
  recentTransactions: initialTransactions = [],
  mediaProfile,
  range: initialRange = "30d",
  slug,
  companyId,
  companyName,
}: Props) {
  const isDark = useGlobalDarkMode();
  const [data, setData] = useState<MediaDashboardData>({
    range: initialRange,
    metrics: initialMetrics,
    tasks: initialTasks,
    viewerTrends: initialTrends,
    distribution: initialDistribution,
    topVideos: initialTopVideos,
    upcomingReleases: initialUpcoming,
    recentTransactions: initialTransactions,
    mediaProfile,
  });
  const [range, setRange] = useState<MediaDashboardRange>(initialRange);
  const [chartMetric, setChartMetric] = useState<"views" | "revenue">("views");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [profile, setProfile] = useState<MediaProfileConfig>(
    mediaProfile || {
      mode: "HYBRID_STUDIO",
      enabledModules: MEDIA_MODE_PRESETS.HYBRID_STUDIO.modules,
    }
  );
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const refreshDashboard = useCallback(
    async (targetRange: MediaDashboardRange) => {
      if (!slug) return;
      setIsRefreshing(true);
      setFetchError(null);
      try {
        const res = await fetch(
          `/api/admin/dashboard/media/${encodeURIComponent(slug)}?range=${targetRange}`,
          { credentials: "include" }
        );
        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`);
        }
        const json = await res.json();
        if (json?.success && json?.data) {
          setData(json.data);
          if (json.data.mediaProfile) {
            setProfile(json.data.mediaProfile);
          }
        } else {
          throw new Error(json?.message || "Invalid response");
        }
      } catch (err: any) {
        setFetchError(err?.message || "Unable to refresh dashboard data.");
      } finally {
        setIsRefreshing(false);
      }
    },
    [slug]
  );

  const handleRangeChange = (nextRange: MediaDashboardRange) => {
    setRange(nextRange);
    refreshDashboard(nextRange);
  };

  const handleModeChange = (mode: MediaBusinessMode) => {
    setProfile({
      mode,
      enabledModules: { ...MEDIA_MODE_PRESETS[mode].modules },
    });
  };

  const handleToggleModule = (key: MediaModuleKey) => {
    setProfile((prev) => ({
      ...prev,
      enabledModules: {
        ...prev.enabledModules,
        [key]: !prev.enabledModules[key],
      },
    }));
  };

  const saveMediaProfile = async () => {
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      const res = await fetch(
        `/api/admin/media-profile${companyId ? `?companyId=${companyId}` : ""}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(profile),
        }
      );
      if (!res.ok) throw new Error("Failed to save profile");
      setProfileMessage("Business mode saved.");
      setTimeout(() => {
        setIsConfigOpen(false);
        setProfileMessage(null);
      }, 900);
    } catch {
      setProfileMessage("Could not save configuration.");
    } finally {
      setSavingProfile(false);
    }
  };

  const m: MediaMetrics = {
    ...(data.metrics || {}),
    totalVideos: data.metrics?.totalVideos ?? 0,
    publishedVideos: data.metrics?.publishedVideos ?? 0,
    queuedVideos: data.metrics?.queuedVideos ?? 0,
    totalArticles: data.metrics?.totalArticles ?? 0,
    publishedArticles: data.metrics?.publishedArticles ?? 0,
    draftArticles: data.metrics?.draftArticles ?? 0,
    totalPhotoAlbums: data.metrics?.totalPhotoAlbums ?? 0,
    totalPodcasts: data.metrics?.totalPodcasts ?? 0,
    totalContentItems: data.metrics?.totalContentItems ?? 0,
    publishedContent: data.metrics?.publishedContent ?? 0,
    draftContent: data.metrics?.draftContent ?? 0,
    premieresScheduled: data.metrics?.premieresScheduled ?? 0,
    totalMediaAssets: data.metrics?.totalMediaAssets ?? 0,
    failedMediaAssets: data.metrics?.failedMediaAssets ?? 0,
    processingMediaAssets: data.metrics?.processingMediaAssets ?? 0,
    pendingMediaApprovals: data.metrics?.pendingMediaApprovals ?? 0,
    totalStorageBytes: data.metrics?.totalStorageBytes ?? 0,
    failedMediaJobs: data.metrics?.failedMediaJobs ?? 0,
    queuedMediaJobs: data.metrics?.queuedMediaJobs ?? 0,
    activeSubscribers: data.metrics?.activeSubscribers ?? 0,
    newConsumersInRange: data.metrics?.newConsumersInRange ?? 0,
    activeMembershipPlans: data.metrics?.activeMembershipPlans ?? 0,
    activeSubscriptionsCount: data.metrics?.activeSubscriptionsCount ?? 0,
    activeSponsors: data.metrics?.activeSponsors ?? 0,
    revenueThisMonth: data.metrics?.revenueThisMonth ?? 0,
    subscriptionRevenue: data.metrics?.subscriptionRevenue ?? 0,
    contentSalesRevenue: data.metrics?.contentSalesRevenue ?? 0,
    billingRevenue: data.metrics?.billingRevenue ?? 0,
    revenueChangePct: data.metrics?.revenueChangePct ?? null,
    pendingPaymentsAmount: data.metrics?.pendingPaymentsAmount ?? 0,
    pendingPaymentsCount: data.metrics?.pendingPaymentsCount ?? 0,
    failedPaymentsCount: data.metrics?.failedPaymentsCount ?? 0,
    currency: data.metrics?.currency || "KES",
  };

  const currency = m.currency || "KES";
  const viewerTrends = Array.isArray(data.viewerTrends) ? data.viewerTrends : [];
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const topVideos = Array.isArray(data.topVideos) ? data.topVideos : [];
  const upcomingReleases = Array.isArray(data.upcomingReleases) ? data.upcomingReleases : [];
  const recentTransactions = Array.isArray(data.recentTransactions) ? data.recentTransactions : [];

  const activeDistribution = (
    data.distribution && data.distribution.length > 0
      ? data.distribution
      : [
          { label: "Videos", count: m.totalVideos },
          { label: "Articles", count: m.totalArticles },
          { label: "Galleries", count: m.totalPhotoAlbums || 0 },
          { label: "Podcasts", count: m.totalPodcasts || 0 },
        ]
  ).filter((item) => {
    if (item.label === "Videos" && !profile.enabledModules.videos && item.count === 0) return false;
    if (item.label === "Articles" && !profile.enabledModules.articles && item.count === 0) return false;
    if (item.label === "Galleries" && !profile.enabledModules.galleries && item.count === 0) return false;
    if (item.label === "Podcasts" && !profile.enabledModules.podcasts && item.count === 0) return false;
    return true;
  });

  // Actionable operational alerts (only real database issues)
  const alerts: Array<{
    id: string;
    severity: "critical" | "warning" | "info";
    title: string;
    detail: string;
    href: string;
    cta: string;
  }> = [];

  if ((m.failedMediaJobs || 0) > 0) {
    alerts.push({
      id: "failed-jobs",
      severity: "critical",
      title: `${m.failedMediaJobs} Failed Media Processing Job${m.failedMediaJobs === 1 ? "" : "s"}`,
      detail: "Transcoding or AI processing failed and requires review.",
      href: `/admin/${slug}/media-library`,
      cta: "Inspect Media Library",
    });
  }
  if ((m.failedMediaAssets || 0) > 0) {
    alerts.push({
      id: "failed-assets",
      severity: "critical",
      title: `${m.failedMediaAssets} Failed Media Upload${m.failedMediaAssets === 1 ? "" : "s"}`,
      detail: "One or more uploaded assets did not complete ingestion.",
      href: `/admin/${slug}/media-library`,
      cta: "Review Assets",
    });
  }
  if ((m.failedPaymentsCount || 0) > 0) {
    alerts.push({
      id: "failed-payments",
      severity: "critical",
      title: `${m.failedPaymentsCount} Failed Content Payment${m.failedPaymentsCount === 1 ? "" : "s"}`,
      detail: "Customer checkout or subscription renewals failed.",
      href: `/admin/${slug}/companyPaymentsDashboard`,
      cta: "View Payments",
    });
  }
  if ((m.pendingMediaApprovals || 0) > 0) {
    alerts.push({
      id: "pending-approvals",
      severity: "warning",
      title: `${m.pendingMediaApprovals} Asset${m.pendingMediaApprovals === 1 ? "" : "s"} Pending Approval`,
      detail: "Uploaded assets awaiting editorial or rights sign-off.",
      href: `/admin/${slug}/media-library`,
      cta: "Review Approvals",
    });
  }
  if ((m.pendingPaymentsCount || 0) > 0) {
    alerts.push({
      id: "pending-payments",
      severity: "warning",
      title: `${m.pendingPaymentsCount} Pending Payment${m.pendingPaymentsCount === 1 ? "" : "s"} (${currency} ${(m.pendingPaymentsAmount || 0).toLocaleString()})`,
      detail: "Unsettled content or subscription checkouts.",
      href: `/admin/${slug}/companyPaymentsDashboard`,
      cta: "Check Payments",
    });
  }
  if ((m.queuedVideos || 0) > 0 && profile.enabledModules.videos) {
    alerts.push({
      id: "queued-videos",
      severity: "info",
      title: `${m.queuedVideos} Video${m.queuedVideos === 1 ? "" : "s"} in Draft / Processing`,
      detail: "Review metadata, thumbnails, and publish status.",
      href: `/admin/${slug}/media-videos`,
      cta: "Manage Videos",
    });
  }

  const rangeLabel = RANGE_OPTIONS.find((r) => r.value === range)?.label || "30 Days";

  const kpiCards = [
    {
      title: `Revenue (${rangeLabel})`,
      value: `${currency} ${m.revenueThisMonth.toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      })}`,
      icon: CurrencyDollarIcon,
      href: `/admin/${slug}/finance`,
      badge:
        m.revenueChangePct !== null && m.revenueChangePct !== undefined
          ? {
              text: `${m.revenueChangePct >= 0 ? "+" : ""}${m.revenueChangePct}% vs prev`,
              positive: m.revenueChangePct >= 0,
            }
          : null,
      subtitle: `${m.activeSubscriptionsCount || 0} paid sub${m.activeSubscriptionsCount === 1 ? "" : "s"}`,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10",
    },
    {
      title: "Audience & Consumers",
      value: m.activeSubscribers.toLocaleString(),
      icon: UserGroupIcon,
      href: `/admin/${slug}/consumers`,
      subtitle: `+${m.newConsumersInRange || 0} in ${rangeLabel.toLowerCase()}`,
      accent: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10",
    },
    ...(profile.enabledModules.videos
      ? [
          {
            title: "Videos",
            value: m.totalVideos.toLocaleString(),
            icon: FilmIcon,
            href: `/admin/${slug}/media-videos`,
            subtitle: `${m.publishedVideos || 0} live · ${m.queuedVideos || 0} queued`,
            accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10",
          },
        ]
      : []),
    ...(profile.enabledModules.articles
      ? [
          {
            title: "Articles & Editorial",
            value: m.totalArticles.toLocaleString(),
            icon: DocumentTextIcon,
            href: `/admin/${slug}/blogs`,
            subtitle: `${m.publishedArticles || 0} published · ${m.draftArticles || 0} drafts`,
            accent: "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/10",
          },
        ]
      : []),
    ...(profile.enabledModules.podcasts
      ? [
          {
            title: "Podcasts & Audio",
            value: (m.totalPodcasts || 0).toLocaleString(),
            icon: MicrophoneIcon,
            href: `/admin/${slug}/podcast`,
            subtitle: "Episodes & audio library",
            accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10",
          },
        ]
      : []),
    {
      title: "Scheduled Releases",
      value: m.premieresScheduled.toLocaleString(),
      icon: PlayCircleIcon,
      href: `/admin/${slug}/media-schedule`,
      subtitle: `${m.publishedContent || 0} published · ${m.draftContent || 0} drafts`,
      accent: "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10",
    },
    {
      title: "Media Assets",
      value: (m.totalMediaAssets || 0).toLocaleString(),
      icon: FolderIcon,
      href: `/admin/${slug}/media-library`,
      subtitle: `${formatBytes(m.totalStorageBytes || 0)} stored`,
      accent: "text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-500/10",
    },
  ];

  const fallbackTrends =
    viewerTrends.length > 0
      ? viewerTrends
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => ({
          label,
          views: 0,
          revenue: 0,
        }));

  const hasTrendData = viewerTrends.some((t) => t.views > 0 || (t.revenue || 0) > 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-6 sm:py-8 px-4 sm:px-6 transition-colors">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* HEADER */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-200/70 dark:border-sky-500/20">
                <SparklesIcon className="w-3.5 h-3.5" />
                {MEDIA_MODE_PRESETS[profile.mode].label}
              </span>
              {isRefreshing && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" /> Syncing…
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              {companyName ? `${companyName} ` : "Media "}
              <span className="text-sky-600 dark:text-sky-400">Operations Hub</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Real-time overview of content catalog, audience activity, media pipeline, and monetization.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Date Range Selector */}
            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleRangeChange(opt.value)}
                  disabled={isRefreshing}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    range === opt.value
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsConfigOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition"
              >
                <Cog6ToothIcon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                Business Mode
              </button>
              <Link
                href={`/admin/${slug}/media-schedule`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition"
              >
                <SignalIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Schedule
              </Link>
              <Link
                href={`/admin/${slug}/media-library`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition"
              >
                <PlusIcon className="w-4 h-4" />
                Upload Media
              </Link>
            </div>
          </div>
        </header>

        {fetchError && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-between gap-3 text-sm text-rose-700 dark:text-rose-300">
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={() => refreshDashboard(range)}
              className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500"
            >
              Retry
            </button>
          </div>
        )}

        {/* ACTIONABLE ALERTS */}
        {alerts.length > 0 && (
          <section aria-label="Operational Alerts" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {alerts.map((alert) => {
              const styles =
                alert.severity === "critical"
                  ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200"
                  : alert.severity === "warning"
                  ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200"
                  : "bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/60 text-sky-900 dark:text-sky-200";
              return (
                <Link
                  key={alert.id}
                  href={alert.href}
                  className={`group p-4 rounded-2xl border flex items-start justify-between gap-3 transition hover:shadow-md ${styles}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <ExclamationTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{alert.title}</p>
                      <p className="text-xs opacity-80 mt-0.5 line-clamp-1">{alert.detail}</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold shrink-0 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    {alert.cta} <ArrowRightIcon className="w-3.5 h-3.5" />
                  </span>
                </Link>
              );
            })}
          </section>
        )}

        {/* CRITICAL KPI GRID */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                className="group bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-500/60 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className={`p-2.5 rounded-xl ${card.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  {card.badge ? (
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        card.badge.positive
                          ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                      }`}
                    >
                      {card.badge.positive ? (
                        <ArrowTrendingUpIcon className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowTrendingDownIcon className="w-3.5 h-3.5" />
                      )}
                      {card.badge.text}
                    </span>
                  ) : (
                    <ArrowRightIcon className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
                <div>
                  <p className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                    {card.value}
                  </p>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-1">
                    {card.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {card.subtitle}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>

        {/* REVENUE & AUDIENCE PERFORMANCE */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ChartBarIcon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                  {chartMetric === "views"
                    ? `Audience Activity (${range === "all" ? "Last 30 Days" : rangeLabel})`
                    : `Daily Content Revenue (${range === "all" ? "Last 30 Days" : rangeLabel})`}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {chartMetric === "views"
                    ? "Combined article views, podcast plays, and storefront content interactions."
                    : "Verified completed content purchases and media subscriptions."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setChartMetric("views")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                      chartMetric === "views"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Activity
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMetric("revenue")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                      chartMetric === "revenue"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Revenue
                  </button>
                </div>
                <Link
                  href={`/admin/${slug}/media-analytics`}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                >
                  Full Analytics →
                </Link>
              </div>
            </div>

            {!hasTrendData ? (
              <div className="h-[260px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <ChartBarIcon className="w-8 h-8 text-slate-400 mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  No recorded activity in this period
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                  Publish content or enable paid access to begin tracking daily views, plays, and revenue.
                </p>
              </div>
            ) : (
              <ActivityTrendChart
                trends={fallbackTrends}
                metricMode={chartMetric}
                currency={currency}
                isDark={isDark}
              />
            )}
          </div>

          {/* REVENUE BREAKDOWN */}
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BanknotesIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  Revenue Breakdown
                </h2>
                <Link
                  href={`/admin/${slug}/finance`}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Finance Hub →
                </Link>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Period: {rangeLabel}. Streams are separated by source.
              </p>

              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Media Subscriptions
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {m.activeMembershipPlans || 0} active plan{m.activeMembershipPlans === 1 ? "" : "s"}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {currency} {(m.subscriptionRevenue || 0).toLocaleString()}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Pay-Per-View & Content Sales
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Articles, podcasts & video access
                    </p>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {currency} {(m.contentSalesRevenue || 0).toLocaleString()}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Billing & Invoices
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {m.activeSponsors || 0} active sponsor{m.activeSponsors === 1 ? "" : "s"}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {currency} {(m.billingRevenue || 0).toLocaleString()}
                  </p>
                </div>

                {(m.pendingPaymentsCount || 0) > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                        Pending Payments ({m.pendingPaymentsCount})
                      </p>
                      <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
                        Awaiting settlement
                      </p>
                    </div>
                    <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
                      {currency} {(m.pendingPaymentsAmount || 0).toLocaleString()}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <Link
                href={`/admin/${slug}/media-subscriptions`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Manage Plans →
              </Link>
              <Link
                href={`/admin/${slug}/media-sponsors`}
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:underline"
              >
                Sponsors ({m.activeSponsors || 0}) →
              </Link>
            </div>
          </div>
        </section>

        {/* CATALOG DISTRIBUTION + TOP PERFORMING VIDEOS + UPCOMING SCHEDULE */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* CATALOG DISTRIBUTION */}
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <PhotoIcon className="w-5 h-5 text-pink-600 dark:text-pink-400" />
                Catalog Distribution
              </h2>
              <Link
                href={`/admin/${slug}/media-content`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Content →
              </Link>
            </div>
            <CategoryDonutChart distribution={activeDistribution} isDark={isDark} />
          </div>

          {/* TOP VIDEOS */}
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FilmIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                Top Performing Videos
              </h2>
              <Link
                href={`/admin/${slug}/media-videos`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                All Videos →
              </Link>
            </div>

            {topVideos.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <FilmIcon className="w-7 h-7 text-slate-400 mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  No videos published yet
                </p>
                <Link
                  href={`/admin/${slug}/media-videos`}
                  className="mt-2 text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Add first video →
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {topVideos.map((video) => (
                  <Link
                    key={video.id}
                    href={`/admin/${slug}/media-videos`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/50 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {video.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                        {video.status}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0">
                      {video.views.toLocaleString()} views
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* UPCOMING RELEASES & TASKS */}
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarDaysIcon className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                Upcoming Releases & Tasks
              </h2>
              <Link
                href={`/admin/${slug}/media-schedule`}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Schedule →
              </Link>
            </div>

            {upcomingReleases.length === 0 && tasks.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <CalendarDaysIcon className="w-7 h-7 text-slate-400 mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  No scheduled releases or tasks
                </p>
                <Link
                  href={`/admin/${slug}/media-schedule`}
                  className="mt-2 text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Schedule a release →
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingReleases.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/admin/${slug}/media-schedule`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/50 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {rel.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rel.type}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                      {rel.publishDate
                        ? new Date(rel.publishDate).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })
                        : "Scheduled"}
                    </span>
                  </Link>
                ))}
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {task.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Editorial task
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {task.dueDate} · {task.dueTime}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* RECENT TRANSACTIONS */}
        <section className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ClockIcon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              Recent Content & Subscription Transactions
            </h2>
            <Link
              href={`/admin/${slug}/companyPaymentsDashboard`}
              className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
            >
              All Payments →
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No content or subscription transactions yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Transactions from paywalled articles, podcasts, and subscriptions will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentTransactions.map((tx) => {
                    const statusColor =
                      tx.paymentStatus === "COMPLETED"
                        ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : tx.paymentStatus === "PENDING"
                        ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400"
                        : "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400";
                    return (
                      <tr key={tx.id}>
                        <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                          {tx.contentType.replace(/_/g, " ")}
                        </td>
                        <td className="py-3 pr-4 font-bold text-slate-900 dark:text-white">
                          {tx.currency} {tx.amount.toLocaleString()}
                        </td>
                        <td className="py-3 pr-4">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${statusColor}`}>
                            {tx.paymentStatus}
                          </span>
                        </td>
                        <td className="py-3 text-right text-xs text-slate-500 dark:text-slate-400">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* MODULAR BUSINESS PROFILE MODAL */}
      {isConfigOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 md:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  Media Business Profile
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Tailor active modules to your media business model without clutter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 mb-6">
              {(Object.keys(MEDIA_MODE_PRESETS) as MediaBusinessMode[]).map((modeKey) => {
                const preset = MEDIA_MODE_PRESETS[modeKey];
                const selected = profile.mode === modeKey;
                return (
                  <button
                    key={modeKey}
                    type="button"
                    onClick={() => handleModeChange(modeKey)}
                    className={`w-full text-left p-4 rounded-2xl border transition ${
                      selected
                        ? "border-sky-500 bg-sky-50 dark:bg-sky-500/10"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {preset.label}
                      </span>
                      {selected && (
                        <CheckCircleIcon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-5 mb-6">
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-3">
                Active Modules
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {MODULE_LABELS.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 cursor-pointer"
                  >
                    <span className="text-sm text-slate-800 dark:text-slate-200">{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(profile.enabledModules[key])}
                      onChange={() => handleToggleModule(key)}
                      className="h-4 w-4 accent-sky-600"
                    />
                  </label>
                ))}
              </div>
            </div>

            {profileMessage && (
              <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 mb-4">
                {profileMessage}
              </p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingProfile}
                onClick={saveMediaProfile}
                className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save Configuration"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
