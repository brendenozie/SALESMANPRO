"use client";

import React from "react";
import Link from "next/link";
import { ArrowRightIcon, BookOpenIcon, UserIcon } from "@heroicons/react/24/outline";

const PALETTES = [
  {
    bar: "bg-indigo-600 dark:bg-indigo-400",
    tint: "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300",
    accent: "border-t-indigo-500",
  },
  {
    bar: "bg-emerald-600 dark:bg-emerald-400",
    tint: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300",
    accent: "border-t-emerald-500",
  },
  {
    bar: "bg-amber-500 dark:bg-amber-400",
    tint: "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300",
    accent: "border-t-amber-500",
  },
  {
    bar: "bg-sky-600 dark:bg-sky-400",
    tint: "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300",
    accent: "border-t-sky-500",
  },
  {
    bar: "bg-violet-600 dark:bg-violet-400",
    tint: "bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300",
    accent: "border-t-violet-500",
  },
  {
    bar: "bg-rose-600 dark:bg-rose-400",
    tint: "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300",
    accent: "border-t-rose-500",
  },
];

interface SubjectJourneyCardProps {
  index: number;
  title: string;
  subtitle: string;
  badgeText?: string;
  progress?: number;
  metaText?: string;
  href: string;
  ctaLabel?: string;
}

export default function SubjectJourneyCard({
  index,
  title,
  subtitle,
  badgeText,
  progress,
  metaText,
  href,
  ctaLabel = "Open",
}: SubjectJourneyCardProps) {
  const palette = PALETTES[index % PALETTES.length];
  const clampedProgress =
    typeof progress === "number" ? Math.min(100, Math.max(0, Math.round(progress))) : null;

  return (
    <Link
      href={href}
      className={`group flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-slate-800 border-t-4 ${palette.accent} bg-white dark:bg-slate-900 p-5 shadow-sm hover:shadow-md transition-all motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className={`p-2 rounded-xl ${palette.tint}`}>
            <BookOpenIcon className="w-5 h-5" />
          </div>
          {badgeText && (
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${palette.tint}`}>
              {badgeText}
            </span>
          )}
        </div>

        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
            {title}
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 line-clamp-1">
            <UserIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{subtitle}</span>
          </p>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
        {clampedProgress !== null && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>Progress</span>
              <span>{clampedProgress}%</span>
            </div>
            <div
              className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
              role="progressbar"
              aria-valuenow={clampedProgress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full rounded-full ${palette.bar} transition-all duration-500 motion-reduce:transition-none`}
                style={{ width: `${clampedProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-slate-500 dark:text-slate-400 truncate">
            {metaText || "Continue journey"}
          </span>
          <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform motion-reduce:transition-none">
            {ctaLabel}
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
