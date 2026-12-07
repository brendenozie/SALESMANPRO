"use client";

import React, { useState } from "react";
import Link from "next/link";
import WeeklyLearningImpactCard from "@/components/learning/WeeklyLearningImpactCard";
import {
  AcademicCapIcon,
  UsersIcon,
  UserGroupIcon,
  CurrencyDollarIcon,
  BookOpenIcon,
  CheckBadgeIcon,
  ClockIcon,
  ArrowRightIcon,
  PlusCircleIcon,
  ExclamationTriangleIcon,
  StarIcon,
  ChartBarIcon,
  ClipboardDocumentCheckIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";

export interface EducationDashboardMetrics {
  totalCourses: number;
  publishedCourses: number;
  draftCourses: number;
  incompleteCoursesCount: number;
  totalStudents: number;
  totalEnrollments: number;
  activeLearners: number;
  completedLearners: number;
  newEnrollmentsThisMonth: number;
  newEnrollmentsLastMonth?: number;
  completionRate: number;
  avgProgress: number;
  stuckLearnersCount?: number;
  totalInstructors: number;
  certificatesIssued: number;
  revenueThisMonth: number;
  revenueLastMonth?: number;
  revenueYTD: number;
  pendingPaymentsCount: number;
  unpaidInvoicesCount: number;
  outstandingBalance: number;
  averageRating: string | null;
  totalReviewsCount?: number;
  pendingReviewsCount: number;
}

export interface EducationDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  currency?: string;
  metrics?: Partial<EducationDashboardMetrics>;
  revenueTrend?: {
    key: string;
    label: string;
    revenue: number;
    enrollments: number;
  }[];
  paymentMethods?: {
    method: string;
    amount: number;
    count: number;
  }[];
  coursePerformance?: {
    id: string;
    title: string;
    code: string;
    status: string;
    price: number;
    revenue?: number;
    enrollmentsCount: number;
    lessonsCount: number;
    avgProgress: number;
    rating: number | null;
  }[];
  recentEnrollments?: {
    id: string;
    learnerName: string;
    courseTitle: string;
    progress: number;
    status: string;
    enrolledAt: string;
  }[];
  stuckLearners?: {
    id: string;
    learnerName: string;
    email: string;
    courseTitle: string;
    progress: number;
    daysSinceEnrolled: number;
  }[];
  instructors?: {
    id: string;
    name: string;
    email: string;
    coursesCount: number;
    revenue?: number;
  }[];
  liveSessions?: {
    id: string;
    title: string;
    scheduledAt: string;
  }[];
  tasks?: {
    id: string;
    name: string;
    dueDate: string;
    dueTime: string;
  }[];
  pendingApprovals?: {
    id: string;
    courseId: string;
    summary: string;
    createdAt: string;
  }[];
}

const DEFAULT_METRICS: EducationDashboardMetrics = {
  totalCourses: 0,
  publishedCourses: 0,
  draftCourses: 0,
  incompleteCoursesCount: 0,
  totalStudents: 0,
  totalEnrollments: 0,
  activeLearners: 0,
  completedLearners: 0,
  newEnrollmentsThisMonth: 0,
  completionRate: 0,
  avgProgress: 0,
  totalInstructors: 0,
  certificatesIssued: 0,
  revenueThisMonth: 0,
  revenueYTD: 0,
  pendingPaymentsCount: 0,
  unpaidInvoicesCount: 0,
  outstandingBalance: 0,
  averageRating: null,
  pendingReviewsCount: 0,
};

function badgeClass(status: string): string {
  const s = (status || "").toUpperCase();
  if (["PUBLISHED", "COMPLETED", "APPROVED", "PAID"].includes(s)) {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300";
  }
  if (["DRAFT", "PENDING", "ENROLLED"].includes(s)) {
    return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";
  }
  if (["ARCHIVED", "DROPPED", "REJECTED"].includes(s)) {
    return "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
  }
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

export default function EducationDashboardClient({
  slug,
  companyId,
  companyName,
  currency = "KES",
  metrics: incomingMetrics,
  revenueTrend = [],
  paymentMethods = [],
  coursePerformance = [],
  recentEnrollments = [],
  stuckLearners = [],
  instructors = [],
  liveSessions = [],
  tasks = [],
  pendingApprovals = [],
}: EducationDashboardProps) {
  const effectiveSlug = slug || "online-courses";
  const m: EducationDashboardMetrics = { ...DEFAULT_METRICS, ...(incomingMetrics || {}) };

  const [approvals, setApprovals] = useState(pendingApprovals);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [courseTab, setCourseTab] = useState<"enrolled" | "revenue" | "attention">("enrolled");
  const [trendMetric, setTrendMetric] = useState<"revenue" | "enrollments">("revenue");

  const revenueMoM =
    typeof m.revenueLastMonth === "number" && m.revenueLastMonth > 0
      ? Math.round(((m.revenueThisMonth - m.revenueLastMonth) / m.revenueLastMonth) * 100)
      : null;

  const displayedCourses = React.useMemo(() => {
    const list = [...coursePerformance];
    if (courseTab === "revenue") {
      return list.sort((a, b) => (b.revenue || 0) - (a.revenue || 0)).slice(0, 6);
    }
    if (courseTab === "attention") {
      return list
        .filter((c) => c.status !== "PUBLISHED" || c.lessonsCount === 0 || (c.enrollmentsCount > 0 && c.avgProgress < 25))
        .slice(0, 6);
    }
    return list.slice(0, 6);
  }, [coursePerformance, courseTab]);

  const formatMoney = (amount: number) =>
    `${currency} ${Math.round(Number(amount || 0)).toLocaleString()}`;

  const handleReviewCourse = async (
    approvalId: string,
    courseId: string,
    action: "APPROVE" | "REQUEST_CHANGES"
  ) => {
    if (!companyId || !courseId) return;
    setReviewingId(approvalId);
    setReviewError(null);
    try {
      const res = await fetch(`/api/lms/courses/${courseId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, action }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || "Failed to submit course review");
      }
      setApprovals((prev) => prev.filter((a) => a.id !== approvalId));
    } catch (e: any) {
      setReviewError(e?.message || "Could not process course review");
    } finally {
      setReviewingId(null);
    }
  };

  const alerts = [
    approvals.length > 0 && {
      label: `${approvals.length} course ${approvals.length === 1 ? "submission" : "submissions"} awaiting publish review`,
      href: `/admin/${effectiveSlug}/courses`,
      tone: "amber" as const,
    },
    m.incompleteCoursesCount > 0 && {
      label: `${m.incompleteCoursesCount} ${m.incompleteCoursesCount === 1 ? "course has" : "courses have"} no lessons yet`,
      href: `/admin/${effectiveSlug}/course-builder`,
      tone: "amber" as const,
    },
    m.pendingPaymentsCount > 0 && {
      label: `${m.pendingPaymentsCount} pending course ${m.pendingPaymentsCount === 1 ? "payment" : "payments"}`,
      href: `/admin/${effectiveSlug}/companyPaymentsDashboard`,
      tone: "rose" as const,
    },
    m.unpaidInvoicesCount > 0 && {
      label: `${m.unpaidInvoicesCount} unpaid ${m.unpaidInvoicesCount === 1 ? "invoice" : "invoices"} (${formatMoney(m.outstandingBalance)})`,
      href: `/admin/${effectiveSlug}/invoices`,
      tone: "rose" as const,
    },
    m.pendingReviewsCount > 0 && {
      label: `${m.pendingReviewsCount} learner ${m.pendingReviewsCount === 1 ? "review" : "reviews"} awaiting moderation`,
      href: `/admin/${effectiveSlug}/reviews`,
      tone: "blue" as const,
    },
    (m.stuckLearnersCount || 0) > 0 && {
      label: `${m.stuckLearnersCount} ${(m.stuckLearnersCount || 0) === 1 ? "learner" : "learners"} <10% progress after 14+ days`,
      href: `/admin/${effectiveSlug}/messages`,
      tone: "amber" as const,
    },
  ].filter(Boolean) as { label: string; href: string; tone: "amber" | "rose" | "blue" }[];

  const cards = [
    {
      title: "Published Courses",
      value: m.publishedCourses,
      subtitle: `${m.totalCourses} total • ${m.draftCourses} draft`,
      icon: AcademicCapIcon,
      accent: "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/30",
      href: `/admin/${effectiveSlug}/courses`,
    },
    {
      title: "Enrolled Learners",
      value: m.totalStudents.toLocaleString(),
      subtitle: `${m.activeLearners} active • ${m.completionRate}% completion rate`,
      icon: UsersIcon,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/students`,
    },
    {
      title: "Instructors & Certificates",
      value: m.totalInstructors,
      subtitle: `${m.certificatesIssued} certificates issued`,
      icon: UserGroupIcon,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/teachers`,
    },
    {
      title: "Course Revenue (Month)",
      value: formatMoney(m.revenueThisMonth),
      subtitle: `${formatMoney(m.revenueYTD)} YTD • ${m.newEnrollmentsThisMonth} new enrolments${
        revenueMoM !== null ? ` (${revenueMoM >= 0 ? "+" : ""}${revenueMoM}% vs last mo)` : ""
      }`,
      icon: CurrencyDollarIcon,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/companyPaymentsDashboard`,
    },
  ];

  const quickActions = [
    {
      label: "Create Course",
      href: `/admin/${effectiveSlug}/course-builder`,
      icon: PlusCircleIcon,
      color: "bg-purple-600 hover:bg-purple-700 text-white font-semibold",
    },
    {
      label: "Manage Learners",
      href: `/admin/${effectiveSlug}/students`,
      icon: UsersIcon,
      color: "bg-blue-600 hover:bg-blue-700 text-white font-semibold",
    },
    {
      label: "Course Materials",
      href: `/admin/${effectiveSlug}/course-materials`,
      icon: BookOpenIcon,
      color: "bg-emerald-600 hover:bg-emerald-700 text-white font-semibold",
    },
    {
      label: "Quizzes & Assignments",
      href: `/admin/${effectiveSlug}/course-assignments`,
      icon: ClipboardDocumentCheckIcon,
      color: "bg-indigo-600 hover:bg-indigo-700 text-white font-semibold",
    },
    {
      label: "Certificates",
      href: `/admin/${effectiveSlug}/certificates`,
      icon: CheckBadgeIcon,
      color: "bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold",
    },
    {
      label: "Live Sessions & Paths",
      href: `/admin/${effectiveSlug}/learning-paths`,
      icon: VideoCameraIcon,
      color: "bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-semibold",
    },
  ];

  const maxRevenue = Math.max(...revenueTrend.map((b) => b.revenue), 1);
  const maxEnrollments = Math.max(...revenueTrend.map((b) => b.enrollments), 1);
  const hasTrendData = revenueTrend.some((b) => b.revenue > 0 || b.enrollments > 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8 space-y-6 font-sans transition-colors">
      {/* Header Banner */}
      <header className="rounded-2xl p-6 md:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30">
                Online Courses Academy
              </span>
              {m.averageRating && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                  <StarIcon className="w-3.5 h-3.5" />
                  {m.averageRating} / 5.0 avg rating
                </span>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Avg Learner Progress: <strong className="text-slate-900 dark:text-white">{m.avgProgress}%</strong>
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {companyName || "Online Learning Academy"}
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm max-w-2xl">
              Manage courses, curriculum modules, learner enrolments, instructors, course revenue, and completion certificates from one unified workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/course-builder`}
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm transition flex items-center gap-2 shadow-sm"
            >
              <PlusCircleIcon className="w-4 h-4" />
              Course Builder
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/courses`}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-sm transition border border-slate-200 dark:border-slate-700 flex items-center gap-2"
            >
              <BookOpenIcon className="w-4 h-4" />
              Course Catalog
            </Link>
          </div>
        </div>
      </header>

      {/* Operational Alerts */}
      {alerts.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-5 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-3 flex items-center gap-2">
            <ExclamationTriangleIcon className="w-4 h-4 text-amber-500" />
            Needs Your Attention ({alerts.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {alerts.map((al, i) => {
              const cls =
                al.tone === "rose"
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                  : al.tone === "blue"
                  ? "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                  : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40";
              return (
                <Link
                  key={i}
                  href={al.href}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition ${cls}`}
                >
                  <span className="truncate pr-2">{al.label}</span>
                  <ArrowRightIcon className="w-3.5 h-3.5 shrink-0" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl ${card.accent}`}>
                <card.icon className="w-5 h-5" />
              </div>
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-purple-500 group-hover:translate-x-0.5 transition" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {card.title}
            </p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
              {card.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
              {card.subtitle}
            </p>
          </Link>
        ))}
      </section>

      {/* Quick Actions */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickActions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className={`px-3.5 py-3 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-sm ${action.color}`}
            >
              <action.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{action.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Course Performance & Revenue Trend */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Course Performance
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Top courses by enrolment, revenue, and curriculum readiness
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setCourseTab("enrolled")}
                  className={`px-2.5 py-1 rounded-md transition ${
                    courseTab === "enrolled"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Top Enrolled
                </button>
                <button
                  type="button"
                  onClick={() => setCourseTab("revenue")}
                  className={`px-2.5 py-1 rounded-md transition ${
                    courseTab === "revenue"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Top Revenue
                </button>
                <button
                  type="button"
                  onClick={() => setCourseTab("attention")}
                  className={`px-2.5 py-1 rounded-md transition ${
                    courseTab === "attention"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Needs Attention
                </button>
              </div>
              <Link
                href={`/admin/${effectiveSlug}/courses`}
                className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline ml-1"
              >
                All &rarr;
              </Link>
            </div>
          </div>

          {displayedCourses.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Course</th>
                    <th className="py-2 px-2 font-semibold">Status</th>
                    <th className="py-2 px-2 font-semibold text-right">Learners</th>
                    <th className="py-2 px-2 font-semibold text-right">Lessons</th>
                    <th className="py-2 px-2 font-semibold text-right">Avg Progress</th>
                    <th className="py-2 px-2 font-semibold text-right">Price</th>
                    <th className="py-2 pl-2 font-semibold text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {displayedCourses.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3">
                        <Link
                          href={`/admin/${effectiveSlug}/course-builder`}
                          className="font-bold text-slate-900 dark:text-white hover:text-purple-600 dark:hover:text-purple-400 transition"
                        >
                          {c.title}
                        </Link>
                        <p className="text-[11px] text-slate-400">{c.code}</p>
                      </td>
                      <td className="py-2.5 px-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badgeClass(c.status)}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-slate-900 dark:text-white">
                        {c.enrollmentsCount}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-600 dark:text-slate-300">
                        {c.lessonsCount}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-600 dark:text-slate-300">
                        {c.avgProgress}%
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-slate-900 dark:text-white">
                        {c.price > 0 ? formatMoney(c.price) : "Free"}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {formatMoney(c.revenue || 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
              <AcademicCapIcon className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No courses created yet
              </p>
              <Link
                href={`/admin/${effectiveSlug}/course-builder`}
                className="inline-block text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
              >
                Build your first course &rarr;
              </Link>
            </div>
          )}
        </div>

        {/* 6-Month Revenue & Enrolment Trend */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ChartBarIcon className="w-4 h-4 text-emerald-500" />
              6-Month Trend
            </h2>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setTrendMetric("revenue")}
                  className={`px-2 py-0.5 rounded-md transition ${
                    trendMetric === "revenue"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Revenue
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMetric("enrollments")}
                  className={`px-2 py-0.5 rounded-md transition ${
                    trendMetric === "enrollments"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Enrolments
                </button>
              </div>
              <Link
                href={`/admin/${effectiveSlug}/analytics`}
                className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Analytics &rarr;
              </Link>
            </div>
          </div>

          {hasTrendData ? (
            <div className="grid grid-cols-6 gap-2 pt-2 items-end h-44">
              {revenueTrend.map((b) => {
                const value = trendMetric === "revenue" ? b.revenue : b.enrollments;
                const maxVal = trendMetric === "revenue" ? maxRevenue : maxEnrollments;
                const heightPct = value > 0 ? Math.max(10, Math.round((value / maxVal) * 100)) : 4;
                return (
                  <div key={b.key} className="flex flex-col items-center h-full justify-end gap-1.5">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate max-w-full">
                      {trendMetric === "revenue"
                        ? b.revenue > 0
                          ? Math.round(b.revenue).toLocaleString()
                          : "0"
                        : `${b.enrollments}`}
                    </span>
                    <div className="w-full max-w-[36px] bg-slate-100 dark:bg-slate-800 rounded-t-lg h-28 flex items-end overflow-hidden">
                      <div
                        className={`w-full rounded-t-lg transition-all ${
                          trendMetric === "revenue"
                            ? "bg-purple-600 dark:bg-purple-500"
                            : "bg-emerald-600 dark:bg-emerald-500"
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {b.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-500 dark:text-slate-400">
              No course payments or enrolments recorded in the last 6 months.
            </div>
          )}

          {paymentMethods.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Payment Methods (YTD)
              </p>
              <div className="space-y-1">
                {paymentMethods.slice(0, 4).map((pm) => (
                  <div key={pm.method} className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                      {pm.method} ({pm.count})
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {formatMoney(pm.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Course Publish Queue, Recent Enrolments & Live Sessions */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Course Publish Approvals & Tasks */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Publish &amp; Review Queue
            </h2>
            <Link
              href={`/admin/${effectiveSlug}/course-assignments`}
              className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
            >
              Assignments &rarr;
            </Link>
          </div>
          {reviewError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 rounded-lg">
              {reviewError}
            </p>
          )}
          {approvals.length > 0 || tasks.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {approvals.map((app) => (
                <div key={app.id} className="py-3 space-y-2 text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{app.summary}</p>
                    <p className="text-slate-400">Submitted: {app.createdAt || "Recently"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={reviewingId === app.id}
                      onClick={() => handleReviewCourse(app.id, app.courseId, "APPROVE")}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === app.id}
                      onClick={() => handleReviewCourse(app.id, app.courseId, "REQUEST_CHANGES")}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold disabled:opacity-50"
                    >
                      Request Changes
                    </button>
                  </div>
                </div>
              ))}
              {tasks.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{t.name}</p>
                    <p className="text-slate-400">
                      Due: {t.dueDate} &bull; {t.dueTime}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    OPEN
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-500 dark:text-slate-400">
              All course submissions and tasks are up to date.
            </div>
          )}
        </div>

        {/* Recent Learner Enrolments */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Recent Enrolments
            </h2>
            <Link
              href={`/admin/${effectiveSlug}/enrollments`}
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Manage Enrolments &rarr;
            </Link>
          </div>
          {recentEnrollments.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentEnrollments.map((enr) => (
                <div key={enr.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-2">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      {enr.learnerName}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      {enr.courseTitle} &bull; {enr.enrolledAt}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-slate-900 dark:text-white">{enr.progress}%</p>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badgeClass(enr.status)}`}>
                      {enr.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-500 dark:text-slate-400">
              No learner enrolments yet.
            </div>
          )}

          {stuckLearners.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                  Needs Re-engagement ({m.stuckLearnersCount || stuckLearners.length})
                </span>
                <Link
                  href={`/admin/${effectiveSlug}/messages`}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Message Learners &rarr;
                </Link>
              </div>
              <div className="space-y-1.5">
                {stuckLearners.slice(0, 3).map((sl) => (
                  <div key={sl.id} className="flex items-center justify-between text-xs bg-amber-50/60 dark:bg-amber-950/20 px-2.5 py-1.5 rounded-lg">
                    <span className="truncate pr-2 text-slate-700 dark:text-slate-300">
                      <strong>{sl.learnerName}</strong> &bull; {sl.courseTitle}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                      {sl.progress}% ({sl.daysSinceEnrolled}d)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Instructors & Live Sessions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Instructors &amp; Live Sessions
            </h2>
            <Link
              href={`/admin/${effectiveSlug}/teachers`}
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Instructors &rarr;
            </Link>
          </div>
          {instructors.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {instructors.map((inst) => (
                <div key={inst.id} className="py-2 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{inst.name}</p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">{inst.email}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {inst.coursesCount} {inst.coursesCount === 1 ? "course" : "courses"}
                    </span>
                    {typeof inst.revenue === "number" && inst.revenue > 0 && (
                      <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {formatMoney(inst.revenue)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-500 dark:text-slate-400">
              No instructors assigned yet.
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Live Sessions ({liveSessions.length})
              </span>
              <Link
                href={`/admin/${effectiveSlug}/learning-paths`}
                className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
              >
                Schedule &rarr;
              </Link>
            </div>
            {liveSessions.length > 0 ? (
              <ul className="space-y-1.5 text-xs">
                {liveSessions.slice(0, 3).map((s) => (
                  <li key={s.id} className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="truncate pr-2">{s.title}</span>
                    <span className="text-[11px] text-slate-400 shrink-0">{s.scheduledAt || "Scheduled"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">No upcoming live sessions scheduled.</p>
            )}
          </div>
        </div>
      </section>

      <WeeklyLearningImpactCard companyId={companyId} contextType="ONLINE_COURSE" />
    </div>
  );
}
