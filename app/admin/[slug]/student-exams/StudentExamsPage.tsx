"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AcademicCapIcon,
  CalendarDaysIcon,
  ClockIcon,
  CheckCircleIcon,
  ArrowLeftIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import LearningEmptyState from "@/components/learning/LearningEmptyState";

export interface RealStudentExamItem {
  id: string;
  title: string;
  subject: string;
  category: string;
  examDate: string;
  durationMinutes: number;
  maxScore: number;
  isOnline: boolean;
  status: "Upcoming" | "Submitted" | "Graded" | "Completed";
  score: number | null;
  feedback: string | null;
}

interface StudentExamsPageProps {
  slug: string;
  studentName: string;
  gradeLevel: string;
  exams: RealStudentExamItem[];
}

export default function StudentExamsPage({
  slug,
  studentName,
  gradeLevel,
  exams,
}: StudentExamsPageProps) {
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      const matchesStatus = filterStatus === "ALL" || ex.status === filterStatus;
      const matchesSearch =
        !search.trim() ||
        ex.title.toLowerCase().includes(search.toLowerCase()) ||
        ex.subject.toLowerCase().includes(search.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [exams, filterStatus, search]);

  const upcomingCount = exams.filter((e) => e.status === "Upcoming").length;
  const gradedCount = exams.filter((e) => e.status === "Graded").length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 space-y-6 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href={`/admin/${slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mb-2"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              Back to Learning Home
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Examinations &amp; Assessments
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {studentName} &bull; {gradeLevel}
            </p>
          </div>

          <Link
            href={`/admin/${slug}/student-portal`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition self-start sm:self-auto"
          >
            <SparklesIcon className="w-4 h-4" />
            Revise with AI Study Coach
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Exams</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{exams.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Upcoming</p>
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">{upcomingCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Graded Results</p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{gradedCount}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex flex-wrap gap-2">
            {["ALL", "Upcoming", "Submitted", "Graded", "Completed"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  filterStatus === st
                    ? "bg-indigo-600 text-white"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {st === "ALL" ? "All" : st}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by exam or subject..."
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {filteredExams.length === 0 ? (
          <LearningEmptyState
            title="No examinations match this view"
            description="Your scheduled exams and assessment results will appear here once published by your teachers."
            ctaLabel="Open AI Revision Coach"
            ctaHref={`/admin/${slug}/student-portal`}
            icon={<AcademicCapIcon className="w-5 h-5" />}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredExams.map((ex) => {
              const formattedDate = new Date(ex.examDate).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
              });
              const statusBadge =
                ex.status === "Graded"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : ex.status === "Upcoming"
                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                  : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300";

              return (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        {ex.subject} &bull; {ex.category}
                      </span>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                        {ex.title}
                      </h2>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusBadge}`}>
                      {ex.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDaysIcon className="w-4 h-4" />
                      {formattedDate}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ClockIcon className="w-4 h-4" />
                      {ex.durationMinutes} mins
                    </span>
                    {ex.score !== null && (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircleIcon className="w-4 h-4" />
                        Score: {ex.score} / {ex.maxScore}
                      </span>
                    )}
                  </div>

                  {ex.feedback && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3">
                      <span className="font-semibold">Teacher Feedback:</span> {ex.feedback}
                    </p>
                  )}

                  <div className="pt-2 flex items-center justify-between">
                    <Link
                      href={`/admin/${slug}/student-portal`}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {ex.isOnline && ex.status === "Upcoming" ? "Launch Online Exam →" : "Practice Topic →"}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
