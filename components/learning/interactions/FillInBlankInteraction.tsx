"use client";

import React from "react";
import { FillInTheBlankPayload } from "@/lib/learning-engine/activityEngine";

interface FillInBlankInteractionProps {
  payload: FillInTheBlankPayload;
  blanks: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onSubmit: () => void;
  itemResults?: Record<string, boolean>;
  disabled?: boolean;
}

export default function FillInBlankInteraction({
  payload,
  blanks,
  onChange,
  onSubmit,
  itemResults,
  disabled,
}: FillInBlankInteractionProps) {
  const blankSegments = payload.segments.filter((s) => s.type === "blank" && s.blankId);
  const allFilled = blankSegments.every((s) => Boolean((blanks[s.blankId!] || "").trim()));

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{payload.prompt}</p>
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 leading-loose text-sm text-slate-800 dark:text-slate-100 flex flex-wrap items-center gap-1.5">
        {payload.segments.map((seg, idx) => {
          if (seg.type === "text") {
            return <span key={idx}>{seg.value}</span>;
          }
          const id = seg.blankId || `blank-${idx}`;
          const status = itemResults?.[id];
          return (
            <input
              key={id}
              type={seg.inputType === "number" ? "number" : "text"}
              disabled={disabled}
              value={blanks[id] || ""}
              onChange={(e) => onChange({ ...blanks, [id]: e.target.value })}
              placeholder={seg.placeholder || "..."}
              aria-label={`Blank ${idx + 1}`}
              className={`inline-block w-32 sm:w-40 px-2.5 py-1 rounded-lg border-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                status === true
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100"
                  : status === false
                  ? "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-100"
                  : "border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              }`}
            />
          );
        })}
      </div>

      <button
        type="button"
        disabled={disabled || !allFilled}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
      >
        Check Answers
      </button>
    </div>
  );
}
