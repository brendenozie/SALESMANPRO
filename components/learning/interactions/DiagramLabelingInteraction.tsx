"use client";

import React, { useMemo, useState } from "react";
import { DiagramLabelingPayload } from "@/lib/learning-engine/activityEngine";

interface DiagramLabelingInteractionProps {
  payload: DiagramLabelingPayload;
  labels: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onSubmit: () => void;
  itemResults?: Record<string, boolean>;
  disabled?: boolean;
}

export default function DiagramLabelingInteraction({
  payload,
  labels,
  onChange,
  onSubmit,
  itemResults,
  disabled,
}: DiagramLabelingInteractionProps) {
  const [activeHotspotId, setActiveHotspotId] = useState<string>(
    payload.hotspots[0]?.id || ""
  );

  const labelBank = useMemo(() => {
    return [...payload.hotspots.map((h) => h.label)].sort((a, b) => a.localeCompare(b));
  }, [payload.hotspots]);

  const activeHotspot = payload.hotspots.find((h) => h.id === activeHotspotId);
  const allLabeled = payload.hotspots.every((h) => Boolean(labels[h.id]));

  return (
    <div className="space-y-4">
      {payload.instruction && (
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {payload.instruction}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        {/* Interactive Diagram Canvas */}
        <div className="relative rounded-2xl border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-indigo-50 to-sky-50 dark:from-slate-900 dark:to-slate-800 overflow-hidden aspect-[4/3]">
          {payload.imageUrl ? (
            <img
              src={payload.imageUrl}
              alt={payload.title || "Interactive Diagram"}
              className="w-full h-full object-contain"
            />
          ) : (
            <svg viewBox="0 0 200 150" className="w-full h-full" role="img" aria-label={payload.title || "Interactive educational diagram"}>
              {payload.diagramType === "plant" ? (
                <g>
                  <rect x="0" y="120" width="200" height="30" fill="#d97706" opacity="0.25" />
                  <path d="M100 125 L100 35" stroke="#15803d" strokeWidth="5" strokeLinecap="round" />
                  <ellipse cx="72" cy="75" rx="22" ry="10" transform="rotate(-20 72 75)" fill="#22c55e" />
                  <ellipse cx="128" cy="85" rx="22" ry="10" transform="rotate(20 128 85)" fill="#22c55e" />
                  <circle cx="100" cy="28" r="16" fill="#f43f5e" />
                  <circle cx="100" cy="28" r="6" fill="#facc15" />
                  <path d="M100 125 Q85 138 72 142 M100 125 Q115 138 128 142" stroke="#92400e" strokeWidth="3" fill="none" />
                </g>
              ) : (
                <g>
                  <rect x="20" y="20" width="160" height="110" rx="24" fill="#dbeafe" stroke="#2563eb" strokeWidth="3" />
                  <circle cx="100" cy="75" r="24" fill="#93c5fd" stroke="#1d4ed8" strokeWidth="2.5" />
                  <ellipse cx="56" cy="55" rx="14" ry="8" fill="#fbbf24" />
                  <ellipse cx="144" cy="95" rx="16" ry="9" fill="#34d399" />
                </g>
              )}
            </svg>
          )}

          {/* Hotspot Markers */}
          {payload.hotspots.map((hs, idx) => {
            const isActive = hs.id === activeHotspotId;
            const assigned = labels[hs.id];
            const status = itemResults?.[hs.id];

            return (
              <button
                key={hs.id}
                type="button"
                onClick={() => setActiveHotspotId(hs.id)}
                style={{ left: `${hs.x}%`, top: `${hs.y}%` }}
                aria-label={`Diagram point ${idx + 1}${assigned ? `: ${assigned}` : ""}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full font-extrabold text-xs flex items-center justify-center shadow-md border-2 transition ${
                  status === true
                    ? "bg-emerald-600 border-white text-white"
                    : status === false
                    ? "bg-rose-600 border-white text-white"
                    : isActive
                    ? "bg-indigo-600 border-white text-white scale-110 ring-4 ring-indigo-300"
                    : assigned
                    ? "bg-indigo-100 border-indigo-600 text-indigo-800"
                    : "bg-white border-indigo-600 text-indigo-700 hover:scale-105"
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Label Selector Panel */}
        <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-white dark:bg-slate-900">
          {activeHotspot && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Selected Marker #{payload.hotspots.findIndex((h) => h.id === activeHotspot.id) + 1}
                </span>
                {labels[activeHotspot.id] && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                    {labels[activeHotspot.id]}
                  </span>
                )}
              </div>
              {activeHotspot.description && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Clue: {activeHotspot.description}
                </p>
              )}
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 pt-1">
                Choose the matching label:
              </p>
              <div className="flex flex-wrap gap-2">
                {labelBank.map((lbl) => {
                  const chosenHere = labels[activeHotspot.id] === lbl;
                  return (
                    <button
                      key={lbl}
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange({ ...labels, [activeHotspot.id]: lbl })}
                      className={`px-3 py-1.5 rounded-xl border-2 text-xs font-bold transition ${
                        chosenHere
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Summary of all markers */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            {payload.hotspots.map((hs, idx) => (
              <button
                key={hs.id}
                type="button"
                onClick={() => setActiveHotspotId(hs.id)}
                className="w-full flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Point #{idx + 1}
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {labels[hs.id] || "Unlabeled"}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={disabled || !allLabeled}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
      >
        Check Diagram Labels ({Object.keys(labels).length}/{payload.hotspots.length})
      </button>
    </div>
  );
}
