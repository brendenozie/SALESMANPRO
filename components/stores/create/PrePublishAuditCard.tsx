"use client";

import React, { useMemo } from "react";
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/outline";
import { StoreForm } from "@/types/typings";
import { evaluateStoreReadiness } from "@/lib/stores/pre-publish-audit";

interface PrePublishAuditCardProps {
  form: StoreForm;
  onJumpToStep: (stepKey: string) => void;
}

export default function PrePublishAuditCard({
  form,
  onJumpToStep,
}: PrePublishAuditCardProps) {
  const report = useMemo(() => evaluateStoreReadiness(form), [form]);

  const scoreTone =
    report.score >= 80
      ? "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60"
      : report.score >= 55
        ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60"
        : "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60";

  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <ShieldCheckIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
              Pre-Publish Readiness Audit
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {report.canPublish
                ? "All required store details are complete. Review optional polish items below."
                : `${report.requiredMissing.length} required item(s) need attention before launching.`}
            </p>
          </div>
        </div>

        <div
          className={`px-3.5 py-1.5 rounded-xl border text-xs font-black tracking-wide ${scoreTone}`}
        >
          Readiness: {report.score}%
        </div>
      </div>

      {/* Required Blockers */}
      {report.requiredMissing.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Required Before Launch
          </div>
          <div className="space-y-1.5">
            {report.requiredMissing.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/40 text-xs"
              >
                <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
                  <ExclamationTriangleIcon className="w-4 h-4 shrink-0" />
                  <div>
                    <span className="font-bold">{item.label}</span>
                    {item.hint && (
                      <span className="block text-[11px] opacity-80">{item.hint}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToStep(item.stepKey)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] shrink-0 transition"
                >
                  <span>Fix</span>
                  <ArrowRightIcon className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sample / Placeholder Warnings */}
      {report.placeholderWarnings.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Sample / Placeholder Content Detected
          </div>
          <div className="space-y-1.5">
            {report.placeholderWarnings.map((warn, idx) => (
              <div
                key={`${warn.field}-${idx}`}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/40 text-xs"
              >
                <div className="text-amber-900 dark:text-amber-200">
                  <span className="font-bold">{warn.field}: </span>
                  <span>{warn.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToStep(warn.stepKey)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/50 font-bold text-[11px] shrink-0 transition"
                >
                  <span>Review</span>
                  <ArrowRightIcon className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Improvements */}
      {report.recommendedMissing.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Recommended Improvements (Can Also Complete After Launch)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {report.recommendedMissing.slice(0, 4).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onJumpToStep(item.stepKey)}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 border border-zinc-200/70 dark:border-zinc-700/60 text-left text-xs transition"
              >
                <span className="font-semibold text-zinc-700 dark:text-zinc-200 truncate">
                  {item.label}
                </span>
                <ArrowRightIcon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {report.canPublish &&
        report.placeholderWarnings.length === 0 &&
        report.recommendedMissing.length === 0 && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircleIcon className="w-4 h-4 shrink-0" />
            <span>Your store passes all readiness checks and is ready to launch!</span>
          </div>
        )}
    </div>
  );
}
