"use client";

import React, { useEffect, useState } from "react";
import { SparklesIcon, ClockIcon, CheckCircleIcon } from "@heroicons/react/24/outline";
import ActivityRenderer from "./ActivityRenderer";
import { buildDeterministicActivityFromObjective } from "@/lib/learning-engine/activityIntelligence";
import { LearningActivityDefinition } from "@/lib/learning-engine/activityEngine";

interface DailyReviewCardProps {
  companyId: string;
  contextType?: "SCHOOL" | "ONLINE_COURSE";
  fallbackTopics?: string[];
}

export default function DailyReviewCard({
  companyId,
  contextType = "SCHOOL",
  fallbackTopics = ["Equivalent Fractions"],
}: DailyReviewCardProps) {
  const [dueTopics, setDueTopics] = useState<Array<{ topic: string; masteryScore: number; intervalDays?: number }>>([]);
  const [activeReview, setActiveReview] = useState<LearningActivityDefinition | null>(null);
  const [completedMsg, setCompletedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;
    fetch(
      `/api/learning/activity/submit?companyId=${encodeURIComponent(companyId)}&contextType=${contextType}`
    )
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data?.dueForReview)) {
          setDueTopics(j.data.dueForReview);
        }
      })
      .catch(() => {});
  }, [companyId, contextType]);

  const items =
    dueTopics.length > 0
      ? dueTopics
      : fallbackTopics.slice(0, 3).map((t) => ({ topic: t, masteryScore: 60, intervalDays: 1 }));

  const startReview = (topic: string) => {
    setCompletedMsg(null);
    const act = buildDeterministicActivityFromObjective(
      { topic, title: `Daily 5-Min Review: ${topic}` },
      `sr-${topic.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
    );
    setActiveReview(act);
  };

  return (
    <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-50/70 via-white to-purple-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <ClockIcon className="w-3.5 h-3.5" />
            Adaptive Spaced Repetition
          </span>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Daily 5-Minute Review
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Resurfacing key learning objectives right before you forget them.
          </p>
        </div>
      </div>

      {completedMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircleIcon className="w-4 h-4" />
          {completedMsg}
        </div>
      )}

      {!activeReview ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {items.slice(0, 3).map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => startReview(item.topic)}
              className="text-left rounded-xl border border-indigo-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 hover:border-indigo-500 transition space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {item.topic}
                </span>
                <SparklesIcon className="w-4 h-4 text-indigo-500 shrink-0" />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Mastery: {item.masteryScore}%</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">Review →</span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setActiveReview(null)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              ← Back to Review Queue
            </button>
          </div>
          <ActivityRenderer
            activity={activeReview}
            onComplete={async (res, response, meta) => {
              try {
                await fetch("/api/learning/activity/submit", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    companyId,
                    contextType,
                    activity: activeReview,
                    response,
                    timeSpentSeconds: meta?.timeSpentSeconds ?? 0,
                  }),
                });
              } catch {}
              setCompletedMsg(
                `Review saved! +${res.earnedPoints} XP · Next review scheduled via SM-2.`
              );
            }}
          />
        </div>
      )}
    </div>
  );
}
