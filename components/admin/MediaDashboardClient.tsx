"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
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
} from "@heroicons/react/24/outline";
import {
  MEDIA_MODE_PRESETS,
  MediaBusinessMode,
  MediaEnabledModules,
  MediaModuleKey,
  MediaProfileConfig,
} from "@/lib/media/mediaProfile";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface Task {
  id: string;
  name: string;
  dueDate: string;
  dueTime: string;
}

interface MediaDashboardData {
  metrics: {
    totalVideos: number;
    queuedVideos?: number;
    totalArticles: number;
    totalPhotoAlbums?: number;
    totalPodcasts?: number;
    activeSubscribers: number;
    revenueThisMonth: number;
    premieresScheduled: number;
    currency?: string;
  };
  viewerTrends?: Array<{ label: string; views: number }>;
  distribution?: Array<{ label: string; count: number }>;
  mediaProfile?: MediaProfileConfig;
  tasks: Task[];
}

type Props = MediaDashboardData & {
  slug: string;
  companyId?: string;
  companyName?: string;
};

const ViewerTrendsChart = ({
  trends,
}: {
  trends: Array<{ label: string; views: number }>;
}) => {
  const categories = trends.map((t) => t.label);
  const data = trends.map((t) => t.views);

  const series = [{ name: "Audience Activity", data }];

  const options: any = {
    chart: { type: "area", toolbar: { show: false }, background: "transparent" },
    colors: ["#22d3ee"],
    stroke: { curve: "smooth", width: 3 },
    fill: {
      type: "gradient",
      gradient: { opacityFrom: 0.45, opacityTo: 0 },
    },
    dataLabels: { enabled: false },
    grid: { borderColor: "#374151", strokeDashArray: 4 },
    xaxis: {
      categories,
      labels: { style: { colors: "#9ca3af" } },
    },
    yaxis: { labels: { style: { colors: "#9ca3af" } } },
    theme: { mode: "dark" },
  };

  return <Chart options={options} series={series} type="area" height={250} />;
};

const CategoryDonutChart = ({
  distribution,
}: {
  distribution: Array<{ label: string; count: number }>;
}) => {
  const hasAny = distribution.some((d) => d.count > 0);
  const labels = hasAny ? distribution.map((d) => d.label) : ["No Content Yet"];
  const series = hasAny ? distribution.map((d) => d.count) : [1];

  const options: any = {
    chart: { type: "donut" },
    labels,
    colors: hasAny ? ["#22d3ee", "#818cf8", "#f472b6", "#fbbf24"] : ["#334155"],
    plotOptions: {
      pie: {
        donut: {
          size: "75%",
          labels: {
            show: true,
            total: {
              show: true,
              label: hasAny ? "Total Items" : "Empty",
              color: "#fff",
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
    legend: { position: "bottom", labels: { colors: "#9ca3af" } },
    stroke: { show: false },
  };

  return <Chart options={options} series={series} type="donut" height={250} />;
};

const MetricCard = ({ title, value, icon: Icon, subtitle, delay }: any) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.95 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: 0.35, delay }}
    className="bg-gray-800/50 backdrop-blur-md p-5 rounded-2xl border border-gray-700 hover:border-cyan-500/50 transition-all"
  >
    <div className="flex justify-between items-center mb-4">
      <div className="p-2 bg-gray-900 rounded-lg">
        <Icon className="w-6 h-6 text-cyan-400" />
      </div>
      {subtitle && (
        <span className="text-[11px] font-semibold text-gray-400">{subtitle}</span>
      )}
    </div>
    <p className="text-2xl font-black text-white">
      {typeof value === "number" ? value.toLocaleString() : value}
    </p>
    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
      {title}
    </p>
  </motion.div>
);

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

export default function MediaDashboardClient({
  metrics,
  tasks = [],
  viewerTrends = [],
  distribution = [],
  mediaProfile,
  slug,
  companyId,
  companyName,
}: Props) {
  const safeMetrics = {
    totalVideos: 0,
    queuedVideos: 0,
    totalArticles: 0,
    totalPhotoAlbums: 0,
    totalPodcasts: 0,
    activeSubscribers: 0,
    revenueThisMonth: 0,
    premieresScheduled: 0,
    currency: "KES",
    ...(metrics || {}),
  };

  const [profile, setProfile] = useState<MediaProfileConfig>(
    mediaProfile || {
      mode: "HYBRID_STUDIO",
      enabledModules: MEDIA_MODE_PRESETS.HYBRID_STUDIO.modules,
    }
  );
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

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

  const metricsDetails = [
    {
      title: "Videos",
      value: safeMetrics.totalVideos,
      icon: FilmIcon,
      subtitle:
        (safeMetrics.queuedVideos || 0) > 0
          ? `${safeMetrics.queuedVideos} in queue`
          : "All ready",
    },
    {
      title: "Audience / Consumers",
      value: safeMetrics.activeSubscribers,
      icon: UserGroupIcon,
      subtitle: "Registered",
    },
    {
      title: "Revenue (Month)",
      value: `${safeMetrics.currency} ${(safeMetrics.revenueThisMonth ?? 0).toLocaleString()}`,
      icon: CurrencyDollarIcon,
      subtitle: "Verified",
    },
    {
      title: "Scheduled",
      value: safeMetrics.premieresScheduled,
      icon: PlayCircleIcon,
      subtitle: "Upcoming",
    },
    {
      title: "Articles",
      value: safeMetrics.totalArticles,
      icon: DocumentTextIcon,
      subtitle: "Editorial",
    },
  ];

  const fallbackTrends =
    viewerTrends.length > 0
      ? viewerTrends
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => ({
          label,
          views: 0,
        }));

  const activeDistribution =
    distribution.length > 0
      ? distribution
      : [
          { label: "Videos", count: safeMetrics.totalVideos },
          { label: "Articles", count: safeMetrics.totalArticles },
          { label: "Galleries", count: safeMetrics.totalPhotoAlbums || 0 },
          { label: "Podcasts", count: safeMetrics.totalPodcasts || 0 },
        ];

  return (
    <div className="min-h-screen bg-[#0B0F1A] text-gray-100 py-10 px-6">
      <div className="max-w-7xl mx-auto">
        {/* HEADER */}
        <header className="mb-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-400 mb-1">
              {MEDIA_MODE_PRESETS[profile.mode].label}
            </p>
            <h1 className="text-3xl md:text-4xl font-black">
              {companyName ? `${companyName} ` : "Production "}
              <span className="text-cyan-400">Hub</span>
            </h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => setIsConfigOpen(true)}
              className="bg-gray-800 hover:bg-gray-700 border border-gray-700 px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition"
            >
              <Cog6ToothIcon className="w-4 h-4 text-cyan-400" /> Business Mode
            </button>
            <Link
              href={`/admin/${slug}/media-subscriptions`}
              className="bg-gray-800 hover:bg-gray-700 px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition"
            >
              <CurrencyDollarIcon className="w-4 h-4 text-amber-400" /> Subscriptions
            </Link>
            <Link
              href={`/admin/${slug}/media-schedule`}
              className="bg-gray-800 hover:bg-gray-700 px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition"
            >
              <SignalIcon className="w-4 h-4 text-emerald-400" /> Schedule Release
            </Link>
            <Link
              href={`/admin/${slug}/media-library`}
              className="bg-cyan-500 hover:bg-cyan-400 px-5 py-2.5 rounded-xl font-bold text-sm text-gray-900 flex items-center gap-2 transition"
            >
              <PlusIcon className="w-4 h-4" /> Upload Media
            </Link>
          </div>
        </header>

        {/* METRICS */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
          {metricsDetails.map((m, i) => (
            <MetricCard key={m.title} {...m} delay={i * 0.06} />
          ))}
        </section>

        {/* CHARTS + TASKS */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <div className="lg:col-span-2 bg-gray-800/40 border border-gray-800 p-6 rounded-3xl">
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-bold flex items-center gap-2">
                <ChartBarIcon className="w-5 h-5 text-cyan-400" /> 7-Day Audience Activity
              </h3>
              <Link
                href={`/admin/${slug}/media-analytics`}
                className="text-xs font-semibold text-cyan-400 hover:underline"
              >
                Full Analytics →
              </Link>
            </div>
            <ViewerTrendsChart trends={fallbackTrends} />
          </div>

          <div className="bg-gray-800/40 border border-gray-800 p-6 rounded-3xl">
            <h3 className="font-bold mb-6 flex items-center gap-2">
              <CalendarDaysIcon className="w-5 h-5 text-orange-400" /> Editorial Pipeline
            </h3>

            {tasks.length === 0 ? (
              <div className="text-sm text-gray-400 space-y-3">
                <p>No pending editorial tasks this week.</p>
                <Link
                  href={`/admin/${slug}/media-content`}
                  className="inline-block text-xs font-bold text-cyan-400 hover:underline"
                >
                  Open Content Library →
                </Link>
              </div>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className="p-4 bg-gray-900 rounded-xl mb-3">
                  <p className="font-bold">{task.name}</p>
                  <p className="text-xs text-gray-400">
                    {task.dueDate} • {task.dueTime}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* DISTRIBUTION + PREMIERE QUEUE */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="bg-gray-800/40 border border-gray-700 p-6 rounded-3xl">
            <h3 className="font-bold mb-6 flex items-center gap-2 text-white">
              <FilmIcon className="w-5 h-5 text-pink-500" /> Catalog Distribution
            </h3>
            <CategoryDonutChart distribution={activeDistribution} />
          </div>

          <div className="lg:col-span-2 bg-gradient-to-br from-cyan-900/20 to-transparent border border-cyan-500/20 p-8 rounded-[2rem] flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h2 className="text-2xl font-black text-white mb-2">
                {safeMetrics.queuedVideos > 0
                  ? `${safeMetrics.queuedVideos} Video${safeMetrics.queuedVideos === 1 ? "" : "s"} Ready to Review`
                  : "Release & Premiere Queue"}
              </h2>
              <p className="text-gray-400 max-w-md text-sm">
                {safeMetrics.premieresScheduled > 0
                  ? `You currently have ${safeMetrics.premieresScheduled} scheduled release${safeMetrics.premieresScheduled === 1 ? "" : "s"} queued for publication.`
                  : "Manage upcoming articles, video premieres, and gallery drops from your publishing schedule."}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={`/admin/${slug}/media-schedule`}
                  className="bg-white text-gray-900 px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-cyan-400 transition"
                >
                  Open Schedule
                </Link>
                <Link
                  href={`/admin/${slug}/media-content`}
                  className="bg-gray-800 text-white px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-gray-700 transition"
                >
                  Manage Content
                </Link>
              </div>
            </div>
            <div className="hidden md:block">
              <PlayCircleIcon className="w-28 h-28 text-cyan-500/15" />
            </div>
          </div>
        </section>
      </div>

      {/* MODULAR BUSINESS PROFILE MODAL */}
      {isConfigOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-3xl max-w-2xl w-full p-6 md:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-black text-white">Media Business Profile</h2>
                <p className="text-xs text-gray-400 mt-1">
                  Tailor active modules to your media business model without clutter.
                </p>
              </div>
              <button
                onClick={() => setIsConfigOpen(false)}
                className="p-2 rounded-xl bg-gray-800 text-gray-400 hover:text-white"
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
                        ? "border-cyan-500 bg-cyan-500/10"
                        : "border-gray-800 bg-gray-950/60 hover:border-gray-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-white">{preset.label}</span>
                      {selected && <CheckCircleIcon className="w-5 h-5 text-cyan-400" />}
                    </div>
                    <p className="text-xs text-gray-400 mt-1">{preset.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-gray-800 pt-5 mb-6">
              <h3 className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3">
                Active Modules
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {MODULE_LABELS.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-3 rounded-xl bg-gray-950/60 border border-gray-800 cursor-pointer"
                  >
                    <span className="text-sm text-gray-200">{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(profile.enabledModules[key])}
                      onChange={() => handleToggleModule(key)}
                      className="h-4 w-4 accent-cyan-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            {profileMessage && (
              <p className="text-xs font-semibold text-cyan-400 mb-4">{profileMessage}</p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingProfile}
                onClick={saveMediaProfile}
                className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-gray-950 text-sm font-bold disabled:opacity-50"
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
