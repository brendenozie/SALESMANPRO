"use client";

import React, { useState } from "react";
import { SparklesIcon, CheckIcon } from "@heroicons/react/24/outline";
import { CBC_REMARK_TEMPLATES } from "@/lib/school/cbcEngine";

export { CBC_REMARK_TEMPLATES };

interface CbcRemarkAssistantProps {
  scoreNum?: number;
  currentFeedback: string;
  onSelectRemark: (remark: string) => void;
}

export default function CbcRemarkAssistant({
  scoreNum,
  currentFeedback,
  onSelectRemark,
}: CbcRemarkAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);

  // Infer rating level
  const rating: "EE" | "ME" | "AE" | "BE" =
    scoreNum !== undefined && scoreNum !== null
      ? scoreNum >= 80
        ? "EE"
        : scoreNum >= 65
        ? "ME"
        : scoreNum >= 50
        ? "AE"
        : "BE"
      : "ME";

  const options = CBC_REMARK_TEMPLATES[rating];

  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        title="1-Click Formative CBC Remarks"
        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-950/60 hover:bg-indigo-800 text-indigo-300 text-[11px] font-semibold border border-indigo-700/50 transition"
      >
        <SparklesIcon className="h-3 w-3 text-indigo-400" />
        <span>Suggestions</span>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 bottom-full mb-1 z-50 w-72 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-2 space-y-1 text-xs">
            <div className="px-2 py-1 flex justify-between items-center text-[10px] uppercase font-bold text-slate-400 border-b border-slate-800">
              <span>CBC Level {rating} Descriptors</span>
              <span className="text-indigo-400">1-Tap Insert</span>
            </div>
            {options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onSelectRemark(opt);
                  setIsOpen(false);
                }}
                className={`w-full text-left p-2 rounded-xl text-[11px] transition flex items-start gap-1.5 ${
                  currentFeedback === opt
                    ? "bg-indigo-600/30 text-white font-medium border border-indigo-500/40"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {currentFeedback === opt && (
                  <CheckIcon className="h-3.5 w-3.5 text-indigo-400 flex-shrink-0 mt-0.5" />
                )}
                <span>{opt}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
