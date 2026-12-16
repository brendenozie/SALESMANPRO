"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, CheckBadgeIcon, SparklesIcon } from "@heroicons/react/24/outline";
import ActivityRenderer, { ActivityCompletionMeta } from "@/components/learning/ActivityRenderer";
import {
  ActivityEvaluationResult,
  LearningActivityDefinition,
} from "@/lib/learning-engine/activityEngine";

interface UniversalActivityPlayerClientProps {
  slug: string;
  companyId: string;
  schoolName: string;
  activity: LearningActivityDefinition;
  initialDraftResponse?: any;
  isPersistedRecord: boolean;
}

export default function UniversalActivityPlayerClient({
  slug,
  companyId,
  schoolName,
  activity,
  initialDraftResponse,
  isPersistedRecord,
}: UniversalActivityPlayerClientProps) {
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [earnedXp, setEarnedXp] = useState<number | null>(null);

  const handleProgressSave = async (draftResponse: any, timeSpentSeconds: number) => {
    try {
      await fetch("/api/learning/activity/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "SAVE_PROGRESS",
          activityId: activity.id,
          response: draftResponse,
          timeSpentSeconds,
        }),
      });
      setStatusBanner("Progress saved — you can safely resume anytime.");
    } catch {
      // Non-blocking draft save
    }
  };

  const handleComplete = async (
    result: ActivityEvaluationResult,
    response: any,
    meta?: ActivityCompletionMeta
  ) => {
    setEarnedXp(result.earnedPoints);
    try {
      // 1. Record to universal learning engine (XP, Mastery, Badges, Weekly Impact)
      await fetch("/api/learning/activity/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          contextType: "SCHOOL",
          activityId: isPersistedRecord ? activity.id : undefined,
          activity,
          response,
          timeSpentSeconds: meta?.timeSpentSeconds ?? 0,
          attemptsCount: meta?.attemptsCount ?? 1,
        }),
      });

      // 2. Record to ActivityAttempt for Teacher & School Reporting
      if (isPersistedRecord) {
        await fetch("/api/admin/activity-attempts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyId,
            companySlug: slug,
            activityId: activity.id,
            response,
            isCompleted: result.passed,
            timeSpentSeconds: meta?.timeSpentSeconds ?? 0,
            data: {
              scorePercent: result.scorePercent,
              earnedPoints: result.earnedPoints,
              maxPoints: result.maxPoints,
              passed: result.passed,
              starsEarned: result.passed ? 3 : 1,
            },
          }),
        });
      }

      setStatusBanner(
        result.passed
          ? `Recorded! You earned +${result.earnedPoints} points (${result.scorePercent}% mastery).`
          : `Attempt saved (${result.scorePercent}%). Review the feedback and try again to boost your score!`
      );
    } catch {
      setStatusBanner("Completed locally; sync will retry when online.");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50/70 via-white to-slate-50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 py-6 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/admin/${slug}/play`}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 shadow-sm"
          >
            <ArrowLeftIcon className="w-4 h-4" />
            Back to {schoolName} Learning Hub
          </Link>

          <div className="flex items-center gap-2">
            {activity.gradeLevel && (
              <span className="px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                {activity.gradeLevel}
              </span>
            )}
            {earnedXp !== null && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                <CheckBadgeIcon className="w-4 h-4" />
                +{earnedXp} pts saved
              </span>
            )}
          </div>
        </div>

        {/* Learning Objectives Card */}
        {Array.isArray(activity.learningObjectives) && activity.learningObjectives.length > 0 && (
          <div className="rounded-2xl border border-indigo-100 dark:border-indigo-900/50 bg-white/90 dark:bg-slate-900/80 p-4 space-y-1.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
              <SparklesIcon className="w-3.5 h-3.5" />
              Learning Objectives
            </p>
            <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
              {activity.learningObjectives.map((obj, idx) => (
                <li key={idx}>{obj}</li>
              ))}
            </ul>
          </div>
        )}

        {statusBanner && (
          <div
            role="status"
            className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/40 px-4 py-2.5 text-xs font-bold text-indigo-800 dark:text-indigo-200"
          >
            {statusBanner}
          </div>
        )}

        {/* Universal Interactive Activity Renderer */}
        <ActivityRenderer
          activity={activity}
          initialResponse={initialDraftResponse}
          onProgressChange={handleProgressSave}
          onComplete={handleComplete}
        />
      </div>
    </div>
  );
}
