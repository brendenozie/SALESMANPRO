"use client";

import React from "react";
import { TrueFalsePayload } from "@/lib/learning-engine/activityEngine";

interface TrueFalseInteractionProps {
  payload: TrueFalsePayload;
  answers: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
  onSubmit: () => void;
  itemResults?: Record<string, boolean>;
  disabled?: boolean;
}

export default function TrueFalseInteraction({
  payload,
  answers,
  onChange,
  onSubmit,
  itemResults,
  disabled,
}: TrueFalseInteractionProps) {
  const allAnswered = payload.statements.every((s) => typeof answers[s.id] === "boolean");

  return (
    <div className="space-y-3">
      {payload.statements.map((st, idx) => {
        const chosen = answers[st.id];
        const status = itemResults?.[st.id];

        return (
          <div
            key={st.id}
            className={`rounded-2xl border-2 p-4 space-y-3 transition ${
              status === true
                ? "border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20"
                : status === false
                ? "border-rose-400 bg-rose-50/50 dark:bg-rose-950/20"
                : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
            }`}
          >
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {idx + 1}. {st.statement}
            </p>
            <div className="flex items-center gap-2.5">
              {[true, false].map((val) => {
                const active = chosen === val;
                return (
                  <button
                    key={String(val)}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => onChange({ ...answers, [st.id]: val })}
                    className={`px-4 py-2 rounded-xl border-2 text-xs font-extrabold transition ${
                      active
                        ? val
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-rose-600 bg-rose-600 text-white"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                    }`}
                  >
                    {val ? "True" : "False"}
                  </button>
                );
              })}
            </div>
            {typeof status === "boolean" && (
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 bg-white/80 dark:bg-slate-900/70 rounded-xl p-2.5">
                {st.explanation}
              </p>
            )}
          </div>
        );
      })}

      <button
        type="button"
        disabled={disabled || !allAnswered}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
      >
        Check Statements
      </button>
    </div>
  );
}
