"use client";

import React, { useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AcademicCapIcon,
  CalendarDaysIcon,
  BookOpenIcon,
  UsersIcon,
  ClockIcon,
  ClipboardDocumentListIcon,
  ChartBarIcon,
  MapPinIcon,
  SparklesIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import type { EnrolledClassData } from "./page";
import LearningEmptyState from "@/components/learning/LearningEmptyState";

interface StudentClassesPageClientProps {
  studentName: string;
  studentGradeLevel: string;
  enrolledClasses: EnrolledClassData[];
  studentId: string;
  companyId: string;
}

export default function StudentClassesPageClient({
  studentName,
  studentGradeLevel,
  enrolledClasses,
  companyId,
}: StudentClassesPageClientProps) {
  const router = useRouter();
  const params = useParams();
  const adminSlug = typeof params?.slug === "string" ? params.slug : companyId;

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const totalClasses = enrolledClasses.length;
  const classesWithUpcomingAssignments = enrolledClasses.filter(
    (cls) => cls.upcomingAssignmentsCount > 0
  ).length;

  const handleViewDetails = useCallback(
    (_classId: string, section: "assignments" | "grades" | "schedule") => {
      if (section === "assignments") {
        router.push(`/admin/${adminSlug}/studentassignments`);
      } else if (section === "grades") {
        router.push(`/admin/${adminSlug}/studentgrades`);
      } else if (section === "schedule") {
        router.push(`/admin/${adminSlug}/studentschedule`);
      }
    },
    [router, adminSlug]
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <Link
              href={`/admin/${adminSlug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mb-2"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              Back to Learning Home
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              My Subjects &amp; Classes
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {studentName} &bull; {studentGradeLevel}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-2">
            <CalendarDaysIcon className="h-4 w-4 text-indigo-500" />
            <span>{today}</span>
          </div>
        </header>

        {/* Overview Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <BookOpenIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Enrolled Subjects</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{totalClasses}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <ClipboardDocumentListIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Subjects with Homework</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {classesWithUpcomingAssignments}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <AcademicCapIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Academic Level</p>
              <p className="text-lg font-extrabold text-slate-900 dark:text-white truncate">
                {studentGradeLevel}
              </p>
            </div>
          </div>
        </div>

        {/* List of Enrolled Classes */}
        {enrolledClasses.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {enrolledClasses.map((cls) => (
              <div
                key={cls.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 shadow-sm hover:shadow-md transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <BookOpenIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="line-clamp-1">{cls.name}</span>
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 shrink-0">
                      {cls.currentGrade}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <p className="flex items-center gap-2">
                      <UsersIcon className="h-4 w-4 text-slate-400 shrink-0" />
                      <span>Teacher: {cls.teacher}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <ClockIcon className="h-4 w-4 text-slate-400 shrink-0" />
                      <span>{cls.schedule}</span>
                    </p>
                    {cls.room && (
                      <p className="flex items-center gap-2">
                        <MapPinIcon className="h-4 w-4 text-slate-400 shrink-0" />
                        <span>Room: {cls.room}</span>
                      </p>
                    )}
                    <p className="text-slate-500 dark:text-slate-400 pt-1">
                      Upcoming homework: <strong className="text-slate-800 dark:text-slate-200">{cls.upcomingAssignmentsCount}</strong> (Next due: {cls.nextAssignmentDue})
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <Link
                    href={`/admin/${adminSlug}?tab=coach&subject=${encodeURIComponent(cls.name)}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
                  >
                    <SparklesIcon className="w-4 h-4" />
                    Practice Subject with AI Coach
                  </Link>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleViewDetails(cls.id, "assignments")}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
                    >
                      Homework
                    </button>
                    <button
                      type="button"
                      onClick={() => handleViewDetails(cls.id, "grades")}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
                    >
                      Grades
                    </button>
                    <button
                      type="button"
                      onClick={() => handleViewDetails(cls.id, "schedule")}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
                    >
                      Schedule
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <LearningEmptyState
            title="No enrolled subjects found"
            description="Once your school assigns your classroom subjects, they will appear here with direct links to practice, homework, and schedules."
            ctaLabel="Return to Learning Home"
            ctaHref={`/admin/${adminSlug}`}
          />
        )}
      </div>
    </div>
  );
}
