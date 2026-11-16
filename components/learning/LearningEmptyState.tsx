"use client";

import React from "react";
import Link from "next/link";
import { SparklesIcon } from "@heroicons/react/24/outline";

interface LearningEmptyStateProps {
  title: string;
  description: string;
  ctaLabel?: string;
  ctaHref?: string;
  icon?: React.ReactNode;
}

export default function LearningEmptyState({
  title,
  description,
  ctaLabel,
  ctaHref,
  icon,
}: LearningEmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-6 text-center space-y-3">
      <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
        {icon || <SparklesIcon className="w-5 h-5" />}
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <p className="text-sm font-bold text-slate-900 dark:text-white">{title}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{description}</p>
      </div>
      {ctaLabel && ctaHref && (
        <div className="pt-1">
          <Link
            href={ctaHref}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
          >
            {ctaLabel}
          </Link>
        </div>
      )}
    </div>
  );
}
