"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  SparklesIcon,
  FireIcon,
  TrophyIcon,
  ArrowRightIcon,
  LightBulbIcon,
} from "@heroicons/react/24/outline";

interface AdaptiveData {
  xp: number;
  level: number;
  badges: string[];
  missions: Array<{
    id: string;
    title: string;
    targetCount: number;
    currentCount: number;
    completed: boolean;
    xpReward: number;
  }>;
  needsPractice: Array<{
    topic: string;
    masteryScore: number;
    attempts: number;
  }>;
  readyForChallenge: Array<{
    topic: string;
    masteryScore: number;
  }>;
}

interface AdaptiveMasteryPanelProps {
  companyId: string;
  contextType: "SCHOOL" | "ONLINE_COURSE";
  practiceHref: string;
}

export default function AdaptiveMasteryPanel({
  companyId,
  contextType,
  practiceHref,
}: AdaptiveMasteryPanelProps) {
  const [data, setData] = useState<AdaptiveData | null>(null);

  useEffect(() => {
    if (!companyId) return;
    fetch(
      `/api/learning/activity/submit?companyId=${encodeURIComponent(companyId)}&contextType=${contextType}`
    )
      .then((r) => r.json())
      .then((j) => {
        if (j.success && j.data) setData(j.data);
      })
      .catch(() => {});
  }, [companyId, contextType]);

  if (!data) return null;

  return (
    <section
      aria-label="Missions and Adaptive Mastery"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Learning Missions */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <FireIcon className="w-5 h-5 text-amber-500" />
            Learning Missions
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
            Level {data.level} &bull; {data.xp} XP
          </span>
        </div>

        <ul className="space-y-3">
          {data.missions.map((m) => {
            const pct = Math.min(100, Math.round((m.currentCount / Math.max(1, m.targetCount)) * 100));
            return (
              <li
                key={m.id}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">{m.title}</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                    {m.completed ? "Completed ✓" : `+${m.xpReward} XP`}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 motion-reduce:transition-none ${
                      m.completed ? "bg-emerald-500" : "bg-indigo-600 dark:bg-indigo-400"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Adaptive Recommendations & Badges */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <SparklesIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Adaptive Next Steps
          </h2>
          <Link
            href={practiceHref}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
          >
            Practice Now <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>

        {data.needsPractice.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <LightBulbIcon className="w-4 h-4" />
              Recommended Revision
            </p>
            <div className="space-y-2">
              {data.needsPractice.map((t) => (
                <div
                  key={t.topic}
                  className="flex items-center justify-between rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/50 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                    {t.topic}
                  </span>
                  <span className="font-bold text-amber-700 dark:text-amber-300 shrink-0">
                    {t.masteryScore}% mastery
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : data.readyForChallenge.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Mastered Topics &bull; Ready for Next Challenge
            </p>
            <div className="flex flex-wrap gap-2">
              {data.readyForChallenge.map((t) => (
                <span
                  key={t.topic}
                  className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                >
                  {t.topic} ({t.masteryScore}%)
                </span>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Complete interactive exercises in your lessons to unlock personalized revision and challenge recommendations.
          </p>
        )}

        {data.badges.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <TrophyIcon className="w-4 h-4 text-amber-500" />
              Earned Badges
            </p>
            <div className="flex flex-wrap gap-1.5">
              {data.badges.map((b) => (
                <span
                  key={b}
                  className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold"
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
