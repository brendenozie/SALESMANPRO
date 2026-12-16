"use client";

import React from "react";

export interface FractionVisualSvgProps {
  numerator: number;
  denominator: number;
  shape?: "circle" | "bar" | "grid";
  interactive?: boolean;
  onChangeNumerator?: (nextNumerator: number) => void;
  label?: string;
  size?: "sm" | "md" | "lg";
}

export default function FractionVisualSvg({
  numerator,
  denominator,
  shape = "bar",
  interactive = false,
  onChangeNumerator,
  label,
  size = "md",
}: FractionVisualSvgProps) {
  const safeDen = Math.max(1, Math.min(16, denominator || 1));
  const safeNum = Math.max(0, Math.min(safeDen, numerator || 0));

  const togglePart = (index: number) => {
    if (!interactive || !onChangeNumerator) return;
    // Clicking the last shaded part un-shades it; otherwise set shaded count to index + 1
    if (index + 1 === safeNum) {
      onChangeNumerator(index);
    } else {
      onChangeNumerator(index + 1);
    }
  };

  if (shape === "circle") {
    const dim = size === "sm" ? 64 : size === "lg" ? 136 : 104;
    const cx = dim / 2;
    const cy = dim / 2;
    const r = dim / 2 - 4;

    const slices = Array.from({ length: safeDen }, (_, i) => {
      const startAngle = (i / safeDen) * 2 * Math.PI - Math.PI / 2;
      const endAngle = ((i + 1) / safeDen) * 2 * Math.PI - Math.PI / 2;
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const largeArc = 1 / safeDen > 0.5 ? 1 : 0;
      const d =
        safeDen === 1
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
          : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
      const isShaded = i < safeNum;

      return (
        <path
          key={i}
          d={d}
          fill={isShaded ? "#4f46e5" : "#eef2ff"}
          stroke="#312e81"
          strokeWidth={1.5}
          className={interactive ? "cursor-pointer hover:opacity-85 transition" : ""}
          onClick={() => togglePart(i)}
          role={interactive ? "button" : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? `Toggle slice ${i + 1} of ${safeDen}` : undefined}
          onKeyDown={(e) => {
            if (interactive && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              togglePart(i);
            }
          }}
        />
      );
    });

    return (
      <div className="inline-flex flex-col items-center gap-1.5">
        <svg
          width={dim}
          height={dim}
          viewBox={`0 0 ${dim} ${dim}`}
          role="img"
          aria-label={`Fraction circle showing ${safeNum} out of ${safeDen} equal parts shaded`}
        >
          {slices}
        </svg>
        {label && (
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{label}</span>
        )}
      </div>
    );
  }

  // Default: Bar or Grid
  const width = size === "sm" ? 112 : size === "lg" ? 280 : 210;
  const height = size === "sm" ? 26 : size === "lg" ? 48 : 36;
  const segWidth = width / safeDen;

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="rounded-lg overflow-hidden border border-indigo-900/30 dark:border-indigo-400/40"
        role="img"
        aria-label={`Fraction bar showing ${safeNum} out of ${safeDen} equal parts shaded`}
      >
        {Array.from({ length: safeDen }, (_, i) => {
          const isShaded = i < safeNum;
          return (
            <rect
              key={i}
              x={i * segWidth}
              y={0}
              width={segWidth}
              height={height}
              fill={isShaded ? "#4f46e5" : "#eef2ff"}
              stroke="#312e81"
              strokeWidth={1.5}
              className={interactive ? "cursor-pointer hover:opacity-85 transition" : ""}
              onClick={() => togglePart(i)}
              role={interactive ? "button" : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-label={interactive ? `Shade ${i + 1} of ${safeDen} parts` : undefined}
              onKeyDown={(e) => {
                if (interactive && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  togglePart(i);
                }
              }}
            />
          );
        })}
      </svg>
      {label && (
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{label}</span>
      )}
    </div>
  );
}
