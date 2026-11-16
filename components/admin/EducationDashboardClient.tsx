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
  SparklesIcon,
} from "@heroicons/react/24/outline";

export interface EducationDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  metrics?: {
    totalCourses: number;
    totalStudents: number;
    totalInstructors: number;
    revenueThisMonth: number;
  };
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

export default function EducationDashboardClient({
  slug,
  companyId,
  companyName,
  metrics = {
    totalCourses: 14,
    totalStudents: 280,
    totalInstructors: 8,
    revenueThisMonth: 64200,
  },
  tasks = [],
  pendingApprovals = [],
}: EducationDashboardProps) {
  const effectiveSlug = slug || "educational-online-courses";
  const [approvals, setApprovals] = useState(pendingApprovals);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const handleReviewCourse = async (approvalId: string, courseId: string, action: "APPROVE" | "REQUEST_CHANGES") => {
    if (!companyId || !courseId) return;
    setReviewingId(approvalId);
    try {
      const res = await fetch(`/api/lms/courses/${courseId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, action }),
      });
      if (res.ok) {
        setApprovals((prev) => prev.filter((a) => a.id !== approvalId));
      }
    } finally {
      setReviewingId(null);
    }
  };

  const cards = [
    {
      title: "Published Courses",
      value: metrics.totalCourses,
      subtitle: "Active online curricula",
      icon: AcademicCapIcon,
      accent: "text-purple-500 bg-purple-50 dark:bg-purple-900/30",
      href: `/admin/${effectiveSlug}/courses`,
    },
    {
      title: "Enrolled Learners",
      value: metrics.totalStudents.toLocaleString(),
      subtitle: "Active students across cohorts",
      icon: UsersIcon,
      accent: "text-blue-500 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/students`,
    },
    {
      title: "Faculty & Instructors",
      value: metrics.totalInstructors,
      subtitle: "Course educators & tutors",
      icon: UserGroupIcon,
      accent: "text-emerald-500 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/teachers`,
    },
    {
      title: "Tuition & Course Revenue",
      value: `KES ${metrics.revenueThisMonth.toLocaleString()}`,
      subtitle: "Course purchases this month",
      icon: CurrencyDollarIcon,
      accent: "text-amber-500 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/fee-transactions`,
    },
  ];

  const quickActions = [
    { label: "Create New Course", href: `/admin/${effectiveSlug}/course-builder`, icon: PlusCircleIcon, color: "bg-purple-600 hover:bg-purple-700 text-white font-bold" },
    { label: "Enroll Student", href: `/admin/${effectiveSlug}/students`, icon: UsersIcon, color: "bg-blue-600 hover:bg-blue-700 text-white font-bold" },
    { label: "Course Materials & Lessons", href: `/admin/${effectiveSlug}/course-materials`, icon: BookOpenIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white font-bold" },
    { label: "Issue & Verify Certificates", href: `/admin/${effectiveSlug}/certificates`, icon: CheckBadgeIcon, color: "bg-amber-600 hover:bg-amber-700 text-white font-bold" },
    { label: "Class Timetable", href: `/admin/${effectiveSlug}/calendar`, icon: ClockIcon, color: "bg-slate-800 hover:bg-slate-900 text-white font-bold dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Header Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-slate-950 via-purple-950 to-slate-900 text-white shadow-xl border border-purple-900/40">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/30">
                Educational & Online Courses Command Center
              </span>
              <span className="text-xs text-purple-300">LMS & Curriculum Hub</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Online Learning Academy"}
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-2xl">
              Learning management operations: student enrollment, digital course publishing, instructor scheduling, lesson modules, and fee reconciliation.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/course-builder`}
              className="px-5 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-bold transition flex items-center gap-2 shadow-lg shadow-purple-600/30"
            >
              <PlusCircleIcon className="w-5 h-5" />
              Course Builder
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/courses`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <BookOpenIcon className="w-5 h-5" />
              Course Catalog
            </Link>
          </div>
        </div>
      </header>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-xl transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl ${card.accent} group-hover:scale-110 transition`}>
                <card.icon className="w-6 h-6" />
              </div>
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-purple-500 group-hover:translate-x-1 transition" />
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{card.title}</p>
            <p className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Quick Action Matrix */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <SparklesIcon className="w-5 h-5 text-purple-500" />
          Curriculum & Student Quick Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {quickActions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className={`p-4 rounded-2xl font-semibold text-sm transition flex flex-col items-center justify-center text-center gap-2 shadow-sm ${action.color}`}
            >
              <action.icon className="w-5 h-5" />
              <span>{action.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Course Assignments & Pending Tasks */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Academic Actions & Grading Queue</h2>
            <Link href={`/admin/${effectiveSlug}/grading-report-card`} className="text-xs font-bold text-purple-600 hover:underline">
              Open Grading Desk &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {approvals.map((app) => (
              <div key={app.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white text-sm">{app.summary}</p>
                  <p className="text-slate-400 mt-0.5">Submitted: {app.createdAt || "Recently"}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={reviewingId === app.id}
                    onClick={() => handleReviewCourse(app.id, app.courseId, "APPROVE")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                  >
                    Approve &amp; Publish
                  </button>
                  <button
                    type="button"
                    disabled={reviewingId === app.id}
                    onClick={() => handleReviewCourse(app.id, app.courseId, "REQUEST_CHANGES")}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-50"
                  >
                    Request Changes
                  </button>
                </div>
              </div>
            ))}
            {(tasks && tasks.length > 0 ? tasks : approvals.length === 0 ? [
              { id: "1", name: "No pending course reviews or tasks", dueDate: "Up to date", dueTime: "Ready" },
            ] : []).map((t) => (
              <div key={t.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white text-sm">{t.name}</p>
                  <p className="text-slate-400 mt-0.5">Due: {t.dueDate} &bull; {t.dueTime}</p>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300">
                  PENDING REVIEW
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-700 to-indigo-900 rounded-3xl p-6 text-white shadow-lg space-y-3">
          <h3 className="font-extrabold text-lg">Curriculum Builder Pro</h3>
          <p className="text-xs text-purple-100 leading-relaxed">
            Upload video lessons, configure quizzes, assign educators, and create downloadable study guides.
          </p>
          <Link
            href={`/admin/${effectiveSlug}/course-builder`}
            className="inline-block px-4 py-2 bg-white text-purple-950 rounded-xl text-xs font-bold hover:bg-purple-50 transition shadow"
          >
            Launch Builder &rarr;
          </Link>
        </div>
      </section>

      <WeeklyLearningImpactCard companyId={companyId} contextType="ONLINE_COURSE" />
    </div>
  );
}
