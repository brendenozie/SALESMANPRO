"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircleIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  RocketLaunchIcon,
} from "@heroicons/react/24/outline";
import { evaluateStoreReadiness } from "@/lib/stores/pre-publish-audit";

interface StoreLaunchReadinessCardProps {
  store: Record<string, any>;
  compact?: boolean;
  trialEndsAt?: string | null;
  isTrialing?: boolean;
}

/**
 * Post-Launch Readiness Meter (0-100%) + 48-Hour Trial Countdown badge
 * with one-click deep links to `/stores/${slug}/edit?step=<stepKey>`.
 */
export default function StoreLaunchReadinessCard({
  store,
  compact = false,
  trialEndsAt,
  isTrialing = false,
}: StoreLaunchReadinessCardProps) {
  const report = useMemo(() => evaluateStoreReadiness(store), [store]);
  const [expanded, setExpanded] = useState(!compact);

  const trialHoursRemaining = useMemo(() => {
    if (!isTrialing || !trialEndsAt) return null;
    const diffMs = new Date(trialEndsAt).getTime() - Date.now();
    if (isNaN(diffMs) || diffMs <= 0) return null;
    return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
  }, [isTrialing, trialEndsAt]);

  if (!store?.slug) return null;
  if (
    report.score >= 100 &&
    report.placeholderWarnings.length === 0 &&
    trialHoursRemaining === null
  ) {
    return null;
  }

  const pendingItems = report.checklist.filter((item) => !item.completed);
  const completedCount = report.checklist.length - pendingItems.length;

  return (
    <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-900/50 bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <RocketLaunchIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50 truncate">
                Store Launch Readiness
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                {report.score}%
              </span>
              {trialHoursRemaining !== null && (
                <Link
                  href="/stores"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 hover:bg-amber-200/70 transition"
                >
                  <ClockIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    2-Day Full Trial • {trialHoursRemaining}h left — Activate Plan →
                  </span>
                </Link>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {completedCount} of {report.checklist.length} milestones complete
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          aria-label={expanded ? "Collapse checklist" : "Expand checklist"}
        >
          {expanded ? (
            <ChevronUpIcon className="w-4 h-4" />
          ) : (
            <ChevronDownIcon className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500 transition-all duration-500"
          style={{ width: `${report.score}%` }}
        />
      </div>

      {expanded && pendingItems.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {pendingItems.slice(0, 6).map((item) => (
            <Link
              key={item.id}
              href={`/stores/${encodeURIComponent(store.slug)}/edit?step=${encodeURIComponent(item.stepKey)}`}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 border border-zinc-200/70 dark:border-zinc-700/60 text-xs transition group"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircleIcon className="w-4 h-4 text-zinc-300 dark:text-zinc-600 group-hover:text-indigo-500 shrink-0 transition" />
                <span className="font-semibold text-zinc-700 dark:text-zinc-200 truncate">
                  {item.label}
                </span>
              </div>
              <ArrowRightIcon className="w-3.5 h-3.5 text-zinc-400 group-hover:text-indigo-600 shrink-0 transition" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
