"use client";

import React from "react";
import Link from "next/link";
import { SparklesIcon, ArrowRightIcon, LightBulbIcon } from "@heroicons/react/24/outline";

export type CompanionContextMode = "SCHOOL" | "ONLINE_COURSE" | "JUNIOR";

interface LearningCompanionCardProps {
  mode: CompanionContextMode;
  learnerName: string;
  headline: string;
  message: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  xp?: number;
  level?: number;
}

export default function LearningCompanionCard({
  mode,
  learnerName,
  headline,
  message,
  ctaLabel,
  ctaHref,
  secondaryLabel,
  secondaryHref,
  xp,
  level,
}: LearningCompanionCardProps) {
  const firstName = (learnerName || "Learner").split(" ")[0];

  const avatarConfig =
    mode === "JUNIOR"
      ? {
          badge: "Study Buddy",
          bg: "from-amber-400 to-orange-500",
          emoji: "🦉",
        }
      : mode === "SCHOOL"
      ? {
          badge: "AI Study Coach",
          bg: "from-indigo-500 to-sky-500",
          emoji: "🧭",
        }
      : {
          badge: "Learning Mentor",
          bg: "from-violet-500 to-indigo-600",
          emoji: "✨",
        };

  return (
    <section
      aria-label="Learning Companion"
      className="relative overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br ${avatarConfig.bg} flex items-center justify-center text-2xl shadow-sm shrink-0 select-none`}
            aria-hidden="true"
          >
            {avatarConfig.emoji}
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                <SparklesIcon className="w-3.5 h-3.5" />
                {avatarConfig.badge}
              </span>
              {typeof level === "number" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50">
                  Level {level}{typeof xp === "number" ? ` · ${xp} XP` : ""}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {headline || `Ready for today, ${firstName}?`}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {message}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href={ctaHref}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white text-xs sm:text-sm font-semibold shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <LightBulbIcon className="w-4 h-4" />
            {ctaLabel}
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
          {secondaryLabel && secondaryHref && (
            <Link
              href={secondaryHref}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {secondaryLabel}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
