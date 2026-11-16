"use client";

import React from "react";

interface LearningProgressRingProps {
  value: number; // 0 to 100
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  accentColor?: "indigo" | "emerald" | "amber" | "violet" | "sky";
}

const STROKE_MAP: Record<string, string> = {
  indigo: "stroke-indigo-600 dark:stroke-indigo-400",
  emerald: "stroke-emerald-600 dark:stroke-emerald-400",
  amber: "stroke-amber-500 dark:stroke-amber-400",
  violet: "stroke-violet-600 dark:stroke-violet-400",
  sky: "stroke-sky-600 dark:stroke-sky-400",
};

export default function LearningProgressRing({
  value,
  size = 76,
  strokeWidth = 7,
  label,
  sublabel,
  accentColor = "indigo",
}: LearningProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="inline-flex items-center gap-3">
      <div
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ? `${label}: ${clamped}%` : `${clamped}% complete`}
      >
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            strokeWidth={strokeWidth}
            className="stroke-slate-200 dark:stroke-slate-800"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className={`${STROKE_MAP[accentColor]} transition-all duration-500 motion-reduce:transition-none`}
          />
        </svg>
        <span className="absolute text-sm font-bold text-slate-900 dark:text-white">
          {clamped}%
        </span>
      </div>
      {(label || sublabel) && (
        <div className="min-w-0">
          {label && (
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {label}
            </p>
          )}
          {sublabel && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {sublabel}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
