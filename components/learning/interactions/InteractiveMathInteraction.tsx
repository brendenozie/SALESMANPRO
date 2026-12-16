"use client";

import React, { useState } from "react";
import { InteractiveMathPayload } from "@/lib/learning-engine/activityEngine";
import FractionVisualSvg from "./FractionVisualSvg";

interface InteractiveMathInteractionProps {
  payload: InteractiveMathPayload;
  response: any;
  onChange: (next: any) => void;
  onSubmit: () => void;
  disabled?: boolean;
}

export default function InteractiveMathInteraction({
  payload,
  response,
  onChange,
  onSubmit,
  disabled,
}: InteractiveMathInteractionProps) {
  const interactiveShape = payload.visualConfig?.shapes?.find((s) => s.interactive);
  const [shadedNum, setShadedNum] = useState<number>(
    typeof response?.shadedNumerator === "number"
      ? response.shadedNumerator
      : interactiveShape
      ? 0
      : 1
  );

  const handleShadeChange = (nextNum: number) => {
    setShadedNum(nextNum);
    onChange({
      ...response,
      shadedNumerator: nextNum,
      denominator: interactiveShape?.denominator || payload.targetFraction?.denominator || 4,
      answer: `${nextNum}/${interactiveShape?.denominator || 4}`,
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{payload.prompt}</p>

      {/* Fraction Shapes */}
      {payload.visualConfig?.shapes && payload.visualConfig.shapes.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50">
          {payload.visualConfig.shapes.map((sh) => {
            const currentNum = sh.interactive ? shadedNum : sh.numerator;
            return (
              <div
                key={sh.id}
                className="flex flex-col items-center justify-center p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 gap-2"
              >
                <FractionVisualSvg
                  numerator={currentNum}
                  denominator={sh.denominator}
                  shape={sh.shape || "bar"}
                  interactive={Boolean(sh.interactive && !disabled)}
                  onChangeNumerator={sh.interactive ? handleShadeChange : undefined}
                  label={
                    sh.interactive
                      ? `Interactive: ${currentNum}/${sh.denominator}`
                      : sh.label || `${sh.numerator}/${sh.denominator}`
                  }
                />
                {sh.interactive && (
                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                    Tap parts to shade ({currentNum}/{sh.denominator})
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Number Line */}
      {payload.visualConfig?.numberLine && (() => {
        const nl = payload.visualConfig.numberLine;
        const range = Math.max(0.001, nl.max - nl.min);
        const ticks: number[] = [];
        for (let v = nl.min; v <= nl.max + 1e-6; v += nl.step) {
          ticks.push(Number(v.toFixed(4)));
        }
        return (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <svg viewBox="0 0 400 72" className="w-full max-w-lg mx-auto" role="img" aria-label="Interactive number line">
              <line x1="24" y1="34" x2="376" y2="34" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
              {ticks.map((val, i) => {
                const x = 24 + ((val - nl.min) / range) * 352;
                const isSelected = String(response?.answer) === String(val);
                return (
                  <g
                    key={i}
                    className="cursor-pointer"
                    onClick={() => !disabled && onChange({ ...response, answer: String(val) })}
                  >
                    <line x1={x} y1="24" x2={x} y2="44" stroke="#4f46e5" strokeWidth="2.5" />
                    <circle
                      cx={x}
                      cy="34"
                      r={isSelected ? 8 : 5}
                      fill={isSelected ? "#4f46e5" : "#ffffff"}
                      stroke="#4f46e5"
                      strokeWidth="2"
                    />
                    <text x={x} y="60" textAnchor="middle" fontSize="11" fill="currentColor" className="font-bold">
                      {val}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })()}

      {/* Geometry Visual */}
      {payload.visualConfig?.geometry && (() => {
        const g = payload.visualConfig.geometry;
        return (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col items-center gap-2">
            <svg width="200" height="120" viewBox="0 0 200 120" role="img" aria-label={`${g.shape} geometry figure`}>
              {g.shape === "triangle" ? (
                <polygon points="100,15 30,105 170,105" fill="#e0e7ff" stroke="#4f46e5" strokeWidth="3" />
              ) : g.shape === "circle" ? (
                <circle cx="100" cy="60" r="45" fill="#e0e7ff" stroke="#4f46e5" strokeWidth="3" />
              ) : (
                <rect x="30" y="20" width="140" height="80" rx="4" fill="#e0e7ff" stroke="#4f46e5" strokeWidth="3" />
              )}
            </svg>
            <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              {Object.entries(g.dimensions).map(([k, v]) => (
                <span key={k} className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  {k}: {v} {g.unit}
                </span>
              ))}
            </div>
          </div>
        );
      })()}

      {payload.question && (
        <p className="text-sm font-bold text-slate-900 dark:text-white">{payload.question}</p>
      )}

      {/* Answer Input by answerType */}
      {payload.answerType === "multiple_choice" && Array.isArray(payload.options) ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {payload.options.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...response, selectedIndex: idx, answer: opt })}
              className={`px-4 py-3 rounded-xl border-2 text-sm font-bold transition ${
                response?.selectedIndex === idx
                  ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200"
                  : "border-slate-200 dark:border-slate-700 hover:border-indigo-300 text-slate-800 dark:text-slate-200"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      ) : payload.answerType !== "visual_shade" ? (
        <input
          type="text"
          disabled={disabled}
          value={response?.answer || ""}
          onChange={(e) => onChange({ ...response, answer: e.target.value })}
          placeholder="Enter number or fraction (e.g. 1/2)..."
          className="w-full max-w-xs px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      ) : null}

      <button
        type="button"
        disabled={disabled}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
      >
        Check Math Answer
      </button>
    </div>
  );
}
