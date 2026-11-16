"use client";

import React, { useEffect, useState } from "react";
import {
  ChartBarIcon,
  ExclamationTriangleIcon,
  CheckBadgeIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

interface ImpactReport {
  contextType: "SCHOOL" | "ONLINE_COURSE";
  windowDays: number;
  summary: {
    activeLearners: number;
    totalXpEarned: number;
    averageMasteryScore: number;
    lessonsCompletedLast7Days: number;
    assignmentsSubmittedLast7Days: number;
    courseCompletions: number;
  };
  topicsNeedingAttention: Array<{
    topic: string;
    averageMastery: number;
    learnersStruggling: number;
  }>;
  topMasteredTopics: Array<{
    topic: string;
    averageMastery: number;
    learnersMastered: number;
  }>;
}

interface WeeklyLearningImpactCardProps {
  companyId?: string;
  contextType: "SCHOOL" | "ONLINE_COURSE";
}

export default function WeeklyLearningImpactCard({
  companyId,
  contextType,
}: WeeklyLearningImpactCardProps) {
  const [report, setReport] = useState<ImpactReport | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    setLoading(true);
    fetch(
      `/api/learning/impact-report?companyId=${encodeURIComponent(companyId)}&contextType=${contextType}`
    )
      .then((r) => r.json())
      .then((j) => {
        if (j.success && j.data) setReport(j.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [companyId, contextType]);

  if (!companyId) return null;

  return (
    <section
      aria-label="Weekly Learning Impact Report"
      className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ChartBarIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Weekly Learning-Impact Digest
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Last 7 days of interactive mastery, completion, and learning outcomes ({contextType === "SCHOOL" ? "School" : "Online Courses"}).
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
          <SparklesIcon className="w-3.5 h-3.5" />
          Outcome Analytics
        </span>
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">Loading weekly learning impact...</p>
      ) : !report ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Learning-impact metrics will appear here as students complete interactive activities and lessons.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Active Learners</p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                {report.summary.activeLearners}
              </p>
              <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                {report.summary.totalXpEarned} XP earned
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Avg Mastery</p>
              <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {report.summary.averageMasteryScore}%
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Across topics</p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Lessons Finished</p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                {report.summary.lessonsCompletedLast7Days}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Last 7 days</p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {contextType === "SCHOOL" ? "Submissions (7d)" : "Course Completions"}
              </p>
              <p className="text-xl font-extrabold text-violet-600 dark:text-violet-400 mt-1">
                {contextType === "SCHOOL"
                  ? report.summary.assignmentsSubmittedLast7Days
                  : report.summary.courseCompletions}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Verified outcomes</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="rounded-2xl border border-amber-200/70 dark:border-amber-800/50 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <ExclamationTriangleIcon className="w-4 h-4" />
                Topics Needing Support
              </p>
              {report.topicsNeedingAttention.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No struggling topics flagged this week.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {report.topicsNeedingAttention.map((t) => (
                    <li key={t.topic} className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{t.topic}</span>
                      <span className="text-amber-700 dark:text-amber-300 font-bold shrink-0">
                        {t.averageMastery}% ({t.learnersStruggling} learners)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2">
              <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckBadgeIcon className="w-4 h-4" />
                Top Mastered Topics
              </p>
              {report.topMasteredTopics.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No mastered topics recorded yet this week.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {report.topMasteredTopics.map((t) => (
                    <li key={t.topic} className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{t.topic}</span>
                      <span className="text-emerald-700 dark:text-emerald-300 font-bold shrink-0">
                        {t.averageMastery}% ({t.learnersMastered} mastered)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
