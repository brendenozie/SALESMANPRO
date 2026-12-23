"use client";

import { formatArticleDate } from "@/components/blog/formatDate";
import React, { useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import type { ApexOptions } from "apexcharts";
import {
  PencilSquareIcon,
  FolderOpenIcon,
  UserGroupIcon,
  EyeIcon,
  CalendarDaysIcon,
  ClockIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  ArchiveBoxIcon,
  ChatBubbleLeftRightIcon,
  EnvelopeIcon,
  PhotoIcon,
  MagnifyingGlassIcon,
  ArrowTopRightOnSquareIcon,
  PlusIcon,
  ChartBarIcon,
  TagIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

export interface Task {
  id: string;
  name: string;
  dueDate: string;
  dueTime: string;
}

export interface DashboardData {
  metrics: {
    totalPosts: number;
    publishedPosts?: number;
    draftPosts?: number;
    pendingReviewPosts?: number;
    scheduledPosts: number;
    archivedPosts?: number;
    totalCategories: number;
    totalAuthors?: number;
    subscribers: number;
    totalComments?: number;
    pendingComments?: number;
    monthlyViews: number;
    totalReads?: number;
    totalLikes?: number;
    totalShares?: number;
    needsAttentionCount?: number;
  };
  health?: {
    pendingReviewCount: number;
    overdueScheduledCount: number;
    missingCoverImageCount: number;
    missingSeoCount: number;
    pendingCommentsCount: number;
    draftsCount: number;
    newEnquiriesCount?: number;
  };
  /** What readers sent back: enquiries, comments and sign-ups. */
  audience?: {
    newEnquiries: number;
    newSubscribers: number;
    enquiries: Array<{ id: string; name: string; about: string | null; message: string; receivedAt: string }>;
    comments: Array<{ id: string; name: string; article: string; content: string; pending: boolean; createdAt: string }>;
  };
  performance?: {
    monthlyViews: number;
    totalReads: number;
    readCompletionRate: number;
    totalLikes: number;
    totalShares: number;
    totalComments: number;
    topArticles: Array<{
      id: string;
      title: string;
      slug: string;
      category: string | null;
      views: number;
      likes: number;
      readingTimeMinutes: number;
      publishedAt: string | null;
    }>;
    topCategories: Array<{ name: string; count: number }>;
  };
  scheduledQueue?: Array<{
    id: string;
    title: string;
    slug: string;
    scheduledAt: string | null;
    timezone: string;
    isOverdue: boolean;
  }>;
  recentActivity?: Array<{
    id: string;
    blogId: string;
    blogTitle: string;
    blogSlug: string;
    actorName: string;
    actorRole: string | null;
    action: string;
    fromStatus: string | null;
    toStatus: string | null;
    createdAt: string;
  }>;
  tasks: Task[];
  charts: {
    trafficOverview: {
      labels: string[];
      values: number[];
    };
    engagementMetrics: {
      labels: string[];
      likes: number[];
      shares?: number[];
      comments?: number[];
    };
  };
}

type Props = DashboardData & {
  slug?: string;
  companyName?: string;
};

const TrafficChart: React.FC<{ labels: string[]; values: number[]; isDark: boolean }> = ({
  labels,
  values,
  isDark,
}) => {
  const series = [{ name: "Views", data: values }];

  const options: ApexOptions = useMemo(
    () => ({
      chart: {
        type: "area",
        toolbar: { show: false },
        zoom: { enabled: false },
        background: "transparent",
      },
      theme: { mode: isDark ? "dark" : "light" },
      colors: ["#0d9488"],
      fill: {
        type: "gradient",
        gradient: { opacityFrom: 0.35, opacityTo: 0.05 },
      },
      stroke: { curve: "smooth", width: 2.5 },
      dataLabels: { enabled: false },
      xaxis: {
        categories: labels,
        labels: { style: { colors: isDark ? "#9ca3af" : "#64748b" } },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: { style: { colors: isDark ? "#9ca3af" : "#64748b" } },
      },
      grid: { borderColor: isDark ? "#374151" : "#e2e8f0", strokeDashArray: 4 },
      tooltip: { theme: isDark ? "dark" : "light" },
    }),
    [labels, isDark]
  );

  if (!labels.length) {
    return (
      <div className="h-[260px] flex flex-col items-center justify-center text-sm text-gray-500 dark:text-gray-400">
        <ChartBarIcon className="w-8 h-8 mb-2 opacity-40" />
        No view telemetry recorded in the last 30 days.
      </div>
    );
  }

  return <Chart options={options} series={series} type="area" height={260} />;
};

const EngagementChart: React.FC<{
  labels: string[];
  likes: number[];
  shares: number[];
  isDark: boolean;
}> = ({ labels, likes, shares, isDark }) => {
  const series = [
    { name: "Likes", data: likes },
    { name: "Shares", data: shares },
  ];

  const options: ApexOptions = useMemo(
    () => ({
      chart: {
        type: "bar",
        stacked: true,
        toolbar: { show: false },
        background: "transparent",
      },
      theme: { mode: isDark ? "dark" : "light" },
      plotOptions: {
        bar: {
          borderRadius: 4,
          columnWidth: "42%",
        },
      },
      colors: ["#0ea5e9", "#6366f1"],
      dataLabels: { enabled: false },
      xaxis: {
        categories: labels,
        labels: { style: { colors: isDark ? "#9ca3af" : "#64748b" } },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: { style: { colors: isDark ? "#9ca3af" : "#64748b" } },
      },
      legend: {
        position: "top",
        horizontalAlign: "right",
        labels: { colors: isDark ? "#d1d5db" : "#475569" },
      },
      grid: { borderColor: isDark ? "#374151" : "#e2e8f0", strokeDashArray: 4 },
      tooltip: { theme: isDark ? "dark" : "light" },
    }),
    [labels, isDark]
  );

  if (!labels.length) {
    return (
      <div className="h-[260px] flex flex-col items-center justify-center text-sm text-gray-500 dark:text-gray-400">
        <UserGroupIcon className="w-8 h-8 mb-2 opacity-40" />
        No engagement telemetry recorded in the last 30 days.
      </div>
    );
  }

  return <Chart options={options} series={series} type="bar" height={260} />;
};

export default function BlogDashboardClient({
  metrics,
  health,
  performance,
  audience,
  scheduledQueue = [],
  recentActivity = [],
  charts,
  slug = "",
  companyName,
}: Props) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const baseBlogsUrl = `/admin/${slug}/blogs`;
  const publicBlogUrl = `/site/${slug}/blog/listings`;

  const pipelineCards = [
    {
      title: "Published",
      subtitle: "Live articles",
      value: metrics?.publishedPosts ?? 0,
      icon: CheckCircleIcon,
      href: `${baseBlogsUrl}?status=PUBLISHED`,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10",
    },
    {
      title: "Drafts",
      subtitle: "Unpublished work",
      value: metrics?.draftPosts ?? 0,
      icon: DocumentTextIcon,
      href: `${baseBlogsUrl}?status=DRAFT`,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10",
    },
    {
      title: "Scheduled",
      subtitle: "Queued for release",
      value: metrics?.scheduledPosts ?? 0,
      icon: CalendarDaysIcon,
      href: `${baseBlogsUrl}?status=SCHEDULED`,
      accent: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10",
    },
    {
      title: "Pending Review",
      subtitle: "Awaiting approval",
      value: metrics?.pendingReviewPosts ?? 0,
      icon: ClockIcon,
      href: `${baseBlogsUrl}?health=pending-review`,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10",
    },
    {
      title: "Archived",
      subtitle: "Retired content",
      value: metrics?.archivedPosts ?? 0,
      icon: ArchiveBoxIcon,
      href: `${baseBlogsUrl}?status=ARCHIVED`,
      accent: "text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-700/40",
    },
  ];

  const healthItems = [
    {
      label: "Pending editorial review",
      count: health?.pendingReviewCount ?? metrics?.pendingReviewPosts ?? 0,
      href: `${baseBlogsUrl}?health=pending-review`,
      icon: ClockIcon,
      tone: "text-indigo-600 dark:text-indigo-400",
    },
    {
      label: "Overdue scheduled posts",
      count: health?.overdueScheduledCount ?? 0,
      href: `${baseBlogsUrl}?health=overdue-scheduled`,
      icon: ExclamationTriangleIcon,
      tone: "text-rose-600 dark:text-rose-400",
    },
    {
      label: "Missing featured image",
      count: health?.missingCoverImageCount ?? 0,
      href: `${baseBlogsUrl}?health=missing-image`,
      icon: PhotoIcon,
      tone: "text-amber-600 dark:text-amber-400",
    },
    {
      label: "Missing SEO description",
      count: health?.missingSeoCount ?? 0,
      href: `${baseBlogsUrl}?health=missing-seo`,
      icon: MagnifyingGlassIcon,
      tone: "text-amber-600 dark:text-amber-400",
    },
    {
      label: "New enquiries from your website",
      count: health?.newEnquiriesCount ?? 0,
      href: `/admin/${slug}/inquiries`,
      icon: EnvelopeIcon,
      tone: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Comments awaiting moderation",
      count: health?.pendingCommentsCount ?? metrics?.pendingComments ?? 0,
      href: `${baseBlogsUrl}?tab=comments&commentStatus=PENDING`,
      icon: ChatBubbleLeftRightIcon,
      tone: "text-sky-600 dark:text-sky-400",
    },
  ];

  const engagementShares =
    charts?.engagementMetrics?.shares ?? charts?.engagementMetrics?.comments ?? [];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8 px-4 sm:px-6 lg:px-8 transition-colors duration-200">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-1">
              <SparklesIcon className="w-4 h-4" />
              <span>{companyName ? `${companyName} · Editorial Console` : "Editorial Console"}</span>
            </div>
            <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
              Blog &amp; Content Overview
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Monitor your publishing pipeline, resolve content health issues, and track readership.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={publicBlogUrl}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
            >
              <ArrowTopRightOnSquareIcon className="w-4 h-4" />
              Public Blog
            </Link>
            <Link
              href={baseBlogsUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
            >
              <PencilSquareIcon className="w-4 h-4" />
              Editorial Studio
            </Link>
            <Link
              href={`${baseBlogsUrl}?action=new`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition"
            >
              <PlusIcon className="w-4 h-4" />
              New Article
            </Link>
          </div>
        </header>

        {/* Section 1: Publishing Pipeline */}
        <section aria-labelledby="pipeline-heading">
          <div className="flex items-center justify-between mb-3">
            <h2 id="pipeline-heading" className="text-sm font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Publishing Pipeline ({metrics?.totalPosts ?? 0} total articles)
            </h2>
            <div className="flex items-center gap-4 text-xs font-medium text-gray-600 dark:text-gray-400">
              <Link href={`${baseBlogsUrl}?tab=categories`} className="hover:text-teal-600 dark:hover:text-teal-400">
                {metrics?.totalCategories ?? 0} Categories
              </Link>
              <Link href={`/admin/${slug}/writers`} className="hover:text-teal-600 dark:hover:text-teal-400">
                {metrics?.totalAuthors ?? 0} Authors
              </Link>
              <Link href={`${baseBlogsUrl}?tab=newsletter`} className="hover:text-teal-600 dark:hover:text-teal-400">
                {(metrics?.subscribers ?? 0).toLocaleString()} Subscribers
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {pipelineCards.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="group bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-200 dark:border-gray-700/60 hover:border-teal-400 dark:hover:border-teal-500/60 shadow-sm transition"
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${card.accent}`}>
                  <card.icon className="w-5 h-5" />
                </div>
                <p className="text-2xl font-extrabold text-gray-900 dark:text-white">
                  {card.value.toLocaleString()}
                </p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 group-hover:text-teal-600 dark:group-hover:text-teal-400">
                  {card.title}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{card.subtitle}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* Section 2: Content Health vs Quick Navigation */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section
            aria-labelledby="health-heading"
            className="lg:col-span-2 bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 id="health-heading" className="text-lg font-bold text-gray-900 dark:text-white">
                  Content Health &amp; Needs Attention
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Actionable editorial gaps, pending approvals, and moderation items.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  (metrics?.needsAttentionCount ?? 0) > 0
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                }`}
              >
                {metrics?.needsAttentionCount ?? 0} pending
              </span>
            </div>
            <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
              {healthItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="flex items-center justify-between py-3 px-2 -mx-2 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/40 transition"
                >
                  <div className="flex items-center gap-3">
                    <item.icon className={`w-5 h-5 ${item.tone}`} />
                    <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        item.count > 0
                          ? "bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white"
                          : "text-gray-400 dark:text-gray-500"
                      }`}
                    >
                      {item.count}
                    </span>
                    <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                      Review →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Scheduled Queue */}
          <aside className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Scheduled Queue</h2>
                <CalendarDaysIcon className="w-5 h-5 text-sky-500" />
              </div>
              {scheduledQueue.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">
                  No articles currently scheduled.
                </p>
              ) : (
                <div className="space-y-3">
                  {scheduledQueue.map((item) => (
                    <Link
                      key={item.id}
                      href={`${baseBlogsUrl}?editBlogId=${item.id}`}
                      className="block p-3 rounded-xl border border-gray-100 dark:border-gray-700/60 bg-gray-50 dark:bg-gray-900/50 hover:border-sky-400 transition"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-gray-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        {item.isOverdue && (
                          <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-bold rounded bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                            Overdue
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1">
                        <ClockIcon className="w-3.5 h-3.5" />
                        {item.scheduledAt ? formatArticleDate(item.scheduledAt, true) : "Unscheduled"}{" "}
                        ({item.timezone})
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <Link
              href={`${baseBlogsUrl}?status=SCHEDULED`}
              className="mt-5 block w-full text-center py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
            >
              Manage Scheduled Posts
            </Link>
          </aside>
        </div>

        {/* What readers sent back */}
        <section aria-labelledby="audience-heading">
          <h2 id="audience-heading" className="text-lg font-bold text-gray-900 dark:text-white mb-3">
            From your readers
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-gray-900 dark:text-white">New enquiries</h3>
                <Link href={`/admin/${slug}/inquiries`} className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline">
                  Open all →
                </Link>
              </div>
              {!audience?.enquiries.length ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">No new enquiries.</p>
              ) : (
                <ul className="space-y-3">
                  {audience.enquiries.map((e) => (
                    <li key={e.id} className="text-sm">
                      <p className="font-semibold text-gray-900 dark:text-white">
                        {e.name}
                        {e.about ? <span className="font-normal text-gray-500 dark:text-gray-400"> · {e.about}</span> : null}
                      </p>
                      <p className="text-gray-600 dark:text-gray-300 line-clamp-2">{e.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-gray-900 dark:text-white">Latest comments</h3>
                <Link href={`${baseBlogsUrl}?tab=comments`} className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline">
                  Open all →
                </Link>
              </div>
              {!audience?.comments.length ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">No comments yet.</p>
              ) : (
                <ul className="space-y-3">
                  {audience.comments.map((c) => (
                    <li key={c.id} className="text-sm">
                      <p className="font-semibold text-gray-900 dark:text-white">
                        {c.name}
                        <span className="font-normal text-gray-500 dark:text-gray-400"> on {c.article}</span>
                        {c.pending && (
                          <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                            Waiting
                          </span>
                        )}
                      </p>
                      <p className="text-gray-600 dark:text-gray-300 line-clamp-2">{c.content}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-gray-900 dark:text-white">Subscribers</h3>
                <Link href={`${baseBlogsUrl}?tab=newsletter`} className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline">
                  Send a newsletter →
                </Link>
              </div>
              <p className="text-3xl font-extrabold text-gray-900 dark:text-white">
                {(metrics?.subscribers ?? 0).toLocaleString()}
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {audience?.newSubscribers ?? 0} joined in the last 7 days
              </p>
            </div>
          </div>
        </section>

        {/* Section 3: Content Performance (Strictly Separated from Content Health) */}
        <section aria-labelledby="performance-heading" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 id="performance-heading" className="text-lg font-bold text-gray-900 dark:text-white">
                Content Performance (Last 30 Days)
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Derived from verified reader telemetry and engagement records.
              </p>
            </div>
            <Link
              href={`${baseBlogsUrl}?tab=analytics`}
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
            >
              Open Full Analytics →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700/60">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">30-Day Views</p>
              <p className="text-2xl font-extrabold text-gray-900 dark:text-white mt-1">
                {(performance?.monthlyViews ?? metrics?.monthlyViews ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700/60">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Completed Reads</p>
              <p className="text-2xl font-extrabold text-gray-900 dark:text-white mt-1">
                {(performance?.totalReads ?? metrics?.totalReads ?? 0).toLocaleString()}
                <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 ml-1.5">
                  ({performance?.readCompletionRate ?? 0}%)
                </span>
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700/60">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Likes &amp; Shares</p>
              <p className="text-2xl font-extrabold text-gray-900 dark:text-white mt-1">
                {(performance?.totalLikes ?? metrics?.totalLikes ?? 0).toLocaleString()}
                <span className="text-xs font-normal text-gray-500 dark:text-gray-400 ml-1.5">
                  / {(performance?.totalShares ?? metrics?.totalShares ?? 0).toLocaleString()} shares
                </span>
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700/60">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Approved Comments</p>
              <p className="text-2xl font-extrabold text-gray-900 dark:text-white mt-1">
                {(performance?.totalComments ?? metrics?.totalComments ?? 0).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm">
              <h3 className="text-base font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <EyeIcon className="w-5 h-5 text-teal-500" />
                Views over Time
              </h3>
              <TrafficChart
                labels={charts?.trafficOverview?.labels || []}
                values={charts?.trafficOverview?.values || []}
                isDark={isDark}
              />
            </div>

            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm">
              <h3 className="text-base font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <UserGroupIcon className="w-5 h-5 text-sky-500" />
                Likes &amp; Shares
              </h3>
              <EngagementChart
                labels={charts?.engagementMetrics?.labels || []}
                likes={charts?.engagementMetrics?.likes || []}
                shares={engagementShares}
                isDark={isDark}
              />
            </div>
          </div>
        </section>

        {/* Section 4: Top Content & Recent Publishing Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Top Articles + Categories */}
          <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm space-y-6">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white mb-3">
                Top Performing Articles
              </h2>
              {!performance?.topArticles?.length ? (
                <p className="text-xs text-gray-500 dark:text-gray-400">No published articles yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {performance.topArticles.map((art) => (
                    <Link
                      key={art.id}
                      href={`${baseBlogsUrl}?editBlogId=${art.id}`}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/40 transition"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                          {art.title}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {art.category || "Uncategorized"} · {art.readingTimeMinutes} min read
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-teal-600 dark:text-teal-400">
                        {art.views.toLocaleString()} views
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-gray-100 dark:border-gray-700/60">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                  <TagIcon className="w-4 h-4 text-indigo-500" />
                  Top Categories
                </h3>
                <Link
                  href={`${baseBlogsUrl}?tab=categories`}
                  className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                >
                  Manage
                </Link>
              </div>
              {!performance?.topCategories?.length ? (
                <p className="text-xs text-gray-500 dark:text-gray-400">No categories assigned yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {performance.topCategories.map((cat) => (
                    <Link
                      key={cat.name}
                      href={`${baseBlogsUrl}?category=${encodeURIComponent(cat.name)}`}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-teal-50 dark:hover:bg-teal-500/20 hover:text-teal-700 dark:hover:text-teal-300 transition"
                    >
                      {cat.name} ({cat.count})
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Publishing Activity */}
          <div className="lg:col-span-2 bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm flex flex-col justify-between">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white mb-4">
                Recent Publishing Activity
              </h2>
              {recentActivity.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
                  No editorial activity recorded yet. Create or update an article to see audit history.
                </p>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
                  {recentActivity.map((log) => (
                    <div key={log.id} className="py-3 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm text-gray-800 dark:text-gray-200">
                          <span className="font-semibold text-gray-900 dark:text-white">
                            {log.actorName}
                          </span>{" "}
                          <span className="text-gray-500 dark:text-gray-400">
                            {log.action.toLowerCase().replace(/_/g, " ")}
                          </span>{" "}
                          <Link
                            href={`${baseBlogsUrl}?editBlogId=${log.blogId}`}
                            className="font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                          >
                            {log.blogTitle}
                          </Link>
                        </p>
                        {(log.fromStatus || log.toStatus) && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            {log.fromStatus ? `${log.fromStatus} → ` : ""}
                            {log.toStatus || ""}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-xs text-gray-400 dark:text-gray-500">
                        {formatArticleDate(log.createdAt, true)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Module Shortcuts */}
            <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-700/60 flex flex-wrap gap-2">
              <Link
                href={baseBlogsUrl}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                All Articles
              </Link>
              <Link
                href={`${baseBlogsUrl}?tab=categories`}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                Categories
              </Link>
              <Link
                href={`/admin/${slug}/writers`}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                Writers &amp; Authors
              </Link>
              <Link
                href={`/admin/${slug}/media-library`}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                Media Library
              </Link>
              <Link
                href={`${baseBlogsUrl}?tab=comments`}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                Comment Moderation
              </Link>
              <Link
                href={`${baseBlogsUrl}?tab=newsletter`}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                Newsletter
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
