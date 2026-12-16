"use client";

import React, { useState } from "react";
import { WordLanguagePayload } from "@/lib/learning-engine/activityEngine";

interface WordLanguageInteractionProps {
  payload: WordLanguagePayload;
  answer: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
}

export default function WordLanguageInteraction({
  payload,
  answer,
  onChange,
  onSubmit,
  disabled,
}: WordLanguageInteractionProps) {
  const [usedTileIndices, setUsedTileIndices] = useState<number[]>([]);

  const handleTileClick = (tile: string, idx: number) => {
    if (disabled || usedTileIndices.includes(idx)) return;
    setUsedTileIndices((prev) => [...prev, idx]);
    onChange(`${answer}${tile}`);
  };

  const resetTiles = () => {
    if (disabled) return;
    setUsedTileIndices([]);
    onChange("");
  };

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{payload.prompt}</p>

      {/* Tile Builder for SPELLING / WORD_CONSTRUCTION */}
      {Array.isArray(payload.scrambledTiles) && payload.scrambledTiles.length > 0 ? (
        <div className="space-y-3">
          <div className="min-h-[48px] px-4 py-2.5 rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 flex items-center justify-between gap-2">
            <span className="text-lg font-extrabold tracking-widest text-indigo-900 dark:text-indigo-100">
              {answer || "Tap letters below..."}
            </span>
            {answer && !disabled && (
              <button
                type="button"
                onClick={resetTiles}
                className="text-xs font-bold text-rose-600 hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {payload.scrambledTiles.map((tile, idx) => {
              const used = usedTileIndices.includes(idx);
              return (
                <button
                  key={`${tile}-${idx}`}
                  type="button"
                  disabled={disabled || used}
                  onClick={() => handleTileClick(tile, idx)}
                  className={`w-10 h-10 rounded-xl border-2 font-extrabold text-sm transition ${
                    used
                      ? "opacity-30 border-slate-200 bg-slate-100"
                      : "border-indigo-300 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 shadow-sm"
                  }`}
                >
                  {tile}
                </button>
              );
            })}
          </div>
        </div>
      ) : Array.isArray(payload.options) && payload.options.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {payload.options.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              onClick={() => onChange(opt)}
              className={`text-left px-4 py-3 rounded-xl border-2 text-sm font-semibold transition ${
                answer === opt
                  ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100"
                  : "border-slate-200 dark:border-slate-700 hover:border-indigo-300 text-slate-800 dark:text-slate-100"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      ) : (
        <input
          type="text"
          disabled={disabled}
          value={answer}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your word or sentence..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
        />
      )}

      <button
        type="button"
        disabled={disabled || !answer.trim()}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
      >
        Check Language Answer
      </button>
    </div>
  );
}
