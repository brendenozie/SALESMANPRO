"use client";

import React, { useState } from "react";
import Link from "next/link";
import WeeklyLearningImpactCard from "@/components/learning/WeeklyLearningImpactCard";
import {
  AcademicCapIcon,
  PlusCircleIcon,
  UsersIcon,
  ClipboardDocumentCheckIcon,
  ChartBarIcon,
  BookOpenIcon,
  CheckBadgeIcon,
} from "@heroicons/react/24/outline";

export interface OnlineInstructorDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  data: {
    instructorName: string;
    stats: {
      publishedCourses: number;
      draftCourses: number;
      totalEnrolments: number;
      avgCompletionRate: number;
      pendingSubmissions: number;
    };
    courses: Array<{
      id: string;
      title: string;
      status: string;
      price: number;
      modulesCount: number;
      lessonsCount: number;
      enrolments: number;
      completedCount: number;
      avgProgress: number;
    }>;
  };
}

export default function OnlineInstructorDashboard({
  slug,
  companyId,
  companyName = "Online Learning Academy",
  data,
}: OnlineInstructorDashboardProps) {
  const [funnelData, setFunnelData] = useState<{
    courseTitle: string;
    totalEnrolments: number;
    completedCount: number;
    funnel: Array<{ lessonId: string; lessonTitle: string; moduleTitle: string; completedCount: number; completionRate: number }>;
  } | null>(null);
  const [loadingFunnel, setLoadingFunnel] = useState(false);

  const handleLoadFunnel = async (courseId: string) => {
    if (!companyId) return;
    setLoadingFunnel(true);
    try {
      const res = await fetch(`/api/lms/courses/${courseId}/analytics?companyId=${encodeURIComponent(companyId)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setFunnelData(json.data);
      }
    } finally {
      setLoadingFunnel(false);
    }
  };
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white shadow-xl border border-indigo-900/40">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
              <AcademicCapIcon className="w-4 h-4" />
              {companyName} &bull; Instructor Studio
            </span>
            <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight">
              Welcome, {data.instructorName}
            </h1>
            <p className="text-slate-300 text-sm max-w-2xl">
              Author structured courses, monitor learner completion, review project submissions, and improve course outcomes.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${slug}/course-builder`}
              className="px-5 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm transition flex items-center gap-2 shadow-lg"
            >
              <PlusCircleIcon className="w-5 h-5" />
              Course Builder
            </Link>
            <Link
              href={`/admin/${slug}/course-assignments`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition border border-white/15 flex items-center gap-2"
            >
              <ClipboardDocumentCheckIcon className="w-5 h-5" />
              Quizzes &amp; Assignments
            </Link>
          </div>
        </div>
      </header>

      {/* Instructor KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Published Courses</p>
          <p className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{data.stats.publishedCourses}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Draft Courses</p>
          <p className="text-3xl font-extrabold text-slate-700 dark:text-slate-300 mt-1">{data.stats.draftCourses}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Enrolments</p>
          <p className="text-3xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">{data.stats.totalEnrolments}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Avg Completion</p>
          <p className="text-3xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">{data.stats.avgCompletionRate}%</p>
        </div>
        <Link
          href={`/admin/${slug}/course-assignments`}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-amber-400 transition"
        >
          <p className="text-xs font-semibold text-slate-500 uppercase">Pending Reviews</p>
          <p className="text-3xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">{data.stats.pendingSubmissions}</p>
        </Link>
      </section>

      {/* Course Performance Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ChartBarIcon className="w-5 h-5 text-indigo-600" />
            Course Portfolio &amp; Learner Progress
          </h2>
          <div className="flex items-center gap-3 text-xs font-bold">
            <Link href={`/admin/${slug}/course-materials`} className="text-slate-600 dark:text-slate-300 hover:underline flex items-center gap-1">
              <BookOpenIcon className="w-4 h-4" /> Materials
            </Link>
            <Link href={`/admin/${slug}/certificates`} className="text-purple-600 hover:underline flex items-center gap-1">
              <CheckBadgeIcon className="w-4 h-4" /> Certificates
            </Link>
          </div>
        </div>

        {data.courses.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No courses created yet.</p>
            <Link
              href={`/admin/${slug}/course-builder`}
              className="inline-block px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold"
            >
              Create Your First Course
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              <thead>
                <tr className="text-left text-xs font-bold text-slate-500 uppercase">
                  <th className="py-3 pr-4">Course</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Structure</th>
                  <th className="py-3 px-4">Enrolments</th>
                  <th className="py-3 px-4">Avg Progress</th>
                  <th className="py-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.courses.map((course) => (
                  <tr key={course.id}>
                    <td className="py-3.5 pr-4 font-bold text-slate-900 dark:text-white">{course.title}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          course.status === "PUBLISHED"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {course.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      {course.modulesCount} modules &bull; {course.lessonsCount} lessons
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <UsersIcon className="w-4 h-4 text-slate-400" />
                        {course.enrolments} ({course.completedCount} completed)
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${course.avgProgress}%` }} />
                        </div>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{course.avgProgress}%</span>
                      </div>
                    </td>
                    <td className="py-3.5 pl-4 text-right space-x-2">
                      {companyId && (
                        <button
                          type="button"
                          onClick={() => handleLoadFunnel(course.id)}
                          className="text-xs font-bold text-emerald-600 hover:underline"
                        >
                          {loadingFunnel ? "..." : "Funnel"}
                        </button>
                      )}
                      <Link
                        href={`/admin/${slug}/learn/${course.id}`}
                        className="text-xs font-bold text-indigo-600 hover:underline"
                      >
                        Preview
                      </Link>
                      <Link
                        href={`/admin/${slug}/course-builder`}
                        className="text-xs font-bold text-purple-600 hover:underline"
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {funnelData && (
        <section className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Lesson Completion Funnel: {funnelData.courseTitle}
              </h3>
              <p className="text-xs text-slate-500">
                {funnelData.completedCount} of {funnelData.totalEnrolments} enrolled learners completed
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFunnelData(null)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700"
            >
              Close
            </button>
          </div>
          <div className="space-y-2.5">
            {funnelData.funnel.length === 0 ? (
              <p className="text-xs text-slate-400">No lessons in this course yet.</p>
            ) : (
              funnelData.funnel.map((row) => (
                <div key={row.lessonId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {row.moduleTitle} &bull; {row.lessonTitle}
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {row.completionRate}% ({row.completedCount} learners)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${row.completionRate}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      <WeeklyLearningImpactCard companyId={companyId} contextType="ONLINE_COURSE" />
    </div>
  );
}
