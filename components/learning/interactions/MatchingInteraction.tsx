"use client";

import React, { useMemo, useState } from "react";
import { MatchingPayload } from "@/lib/learning-engine/activityEngine";
import FractionVisualSvg from "./FractionVisualSvg";
import { CheckCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";

interface MatchingInteractionProps {
  payload: MatchingPayload;
  mappings: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onSubmit: () => void;
  itemResults?: Record<string, boolean>;
  disabled?: boolean;
}

export default function MatchingInteraction({
  payload,
  mappings,
  onChange,
  onSubmit,
  itemResults,
  disabled,
}: MatchingInteractionProps) {
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [draggedRight, setDraggedRight] = useState<string | null>(null);

  const rightOptions = useMemo(() => {
    const items = payload.pairs.map((p) => ({
      right: p.right,
      visual: p.rightVisual,
    }));
    // Deterministic shuffle so left and right don't align trivially
    return [...items].sort((a, b) => a.right.localeCompare(b.right));
  }, [payload.pairs]);

  const assignMatch = (pairId: string, rightValue: string) => {
    if (disabled) return;
    const next = { ...mappings };
    // Clear previous pair that used this rightValue if unique matching is desired
    for (const key of Object.keys(next)) {
      if (next[key] === rightValue) delete next[key];
    }
    next[pairId] = rightValue;
    onChange(next);
    setSelectedLeftId(null);
  };

  const unassignMatch = (pairId: string) => {
    if (disabled) return;
    const next = { ...mappings };
    delete next[pairId];
    onChange(next);
  };

  const usedRights = new Set(Object.values(mappings));
  const allMatched = payload.pairs.every((p) => Boolean(mappings[p.id]));

  return (
    <div className="space-y-4">
      {payload.instruction && (
        <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
          {payload.instruction}
        </p>
      )}
      <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
        Tip: Tap a card on the left then tap its match on the right — or drag a card from the right onto the left!
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left Column: Targets */}
        <div className="space-y-2.5" role="list" aria-label="Items to match">
          {payload.pairs.map((pair) => {
            const matchedRight = mappings[pair.id];
            const isSelected = selectedLeftId === pair.id;
            const status = itemResults?.[pair.id];

            return (
              <div
                key={pair.id}
                role="listitem"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.getData("text/plain") || draggedRight;
                  if (dropped) assignMatch(pair.id, dropped);
                  setDraggedRight(null);
                }}
                className={`rounded-2xl border-2 p-3.5 transition flex flex-col gap-2 ${
                  status === true
                    ? "border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30"
                    : status === false
                    ? "border-rose-400 bg-rose-50/70 dark:bg-rose-950/30"
                    : isSelected
                    ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 ring-2 ring-indigo-300"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedLeftId(isSelected ? null : pair.id)}
                    aria-pressed={isSelected}
                    className="flex-1 text-left flex items-center gap-3 focus:outline-none"
                  >
                    {pair.leftVisual && (
                      <FractionVisualSvg
                        numerator={pair.leftVisual.numerator}
                        denominator={pair.leftVisual.denominator}
                        shape={pair.leftVisual.shape || "bar"}
                        size="sm"
                      />
                    )}
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {pair.left}
                    </span>
                  </button>

                  {status === true && <CheckCircleIcon className="w-5 h-5 text-emerald-600 shrink-0" />}
                  {status === false && <XCircleIcon className="w-5 h-5 text-rose-600 shrink-0" />}
                </div>

                {/* Matched slot */}
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60">
                  {matchedRight ? (
                    <div className="flex items-center justify-between w-full gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold">
                        → {matchedRight}
                      </span>
                      {!disabled && (
                        <button
                          type="button"
                          onClick={() => unassignMatch(pair.id)}
                          className="text-[11px] font-semibold text-slate-500 hover:text-rose-600"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs italic text-slate-400">
                      {isSelected ? "Now tap a match on the right →" : "Drop or tap match here"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Column: Draggable / Tappable Options */}
        <div className="space-y-2.5" role="list" aria-label="Matching choices">
          {rightOptions.map((opt, idx) => {
            const isUsed = usedRights.has(opt.right);
            return (
              <button
                key={`${opt.right}-${idx}`}
                type="button"
                draggable={!disabled}
                disabled={disabled}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", opt.right);
                  setDraggedRight(opt.right);
                }}
                onClick={() => {
                  if (selectedLeftId) {
                    assignMatch(selectedLeftId, opt.right);
                  } else {
                    // Auto-assign to first unmatched left item for fast tap-to-match
                    const firstOpen = payload.pairs.find((p) => !mappings[p.id]);
                    if (firstOpen) assignMatch(firstOpen.id, opt.right);
                  }
                }}
                className={`w-full text-left rounded-2xl border-2 p-3.5 transition flex items-center justify-between gap-3 ${
                  isUsed
                    ? "border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 opacity-65"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 hover:shadow-sm cursor-grab active:cursor-grabbing"
                }`}
              >
                <div className="flex items-center gap-3">
                  {opt.visual && (
                    <FractionVisualSvg
                      numerator={opt.visual.numerator}
                      denominator={opt.visual.denominator}
                      shape={opt.visual.shape || "bar"}
                      size="sm"
                    />
                  )}
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {opt.right}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  {isUsed ? "Matched" : "Select"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        disabled={disabled || !allMatched}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition shadow-sm"
      >
        Verify Matches ({Object.keys(mappings).length}/{payload.pairs.length})
      </button>
    </div>
  );
}
