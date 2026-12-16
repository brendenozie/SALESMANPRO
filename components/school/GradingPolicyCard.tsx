"use client";

import React, { useEffect, useState } from "react";
import { AdjustmentsHorizontalIcon, CheckCircleIcon } from "@heroicons/react/24/outline";

interface GradingPolicyCardProps {
  companyId: string;
  slug: string;
}

export default function GradingPolicyCard({ companyId, slug }: GradingPolicyCardProps) {
  const [gradingModel, setGradingModel] = useState("CBC_4_LEVEL");
  const [caWeight, setCaWeight] = useState(40);
  const [examWeight, setExamWeight] = useState(60);
  const [passMark, setPassMark] = useState(50);
  const [gamificationEnabled, setGamificationEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;
    fetch(`/api/school/grading-policy?companyId=${encodeURIComponent(companyId)}&slug=${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.success && j.data) {
          setGradingModel(j.data.gradingModel || "CBC_4_LEVEL");
          setCaWeight(j.data.caWeightPercent ?? 40);
          setExamWeight(j.data.examWeightPercent ?? 60);
          setPassMark(j.data.passMarkPercent ?? 50);
          setGamificationEnabled(j.data.gamificationEnabled ?? true);
        }
      })
      .catch(() => {});
  }, [companyId, slug]);

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/school/grading-policy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          slug,
          gradingModel,
          caWeightPercent: Number(caWeight),
          examWeightPercent: Number(examWeight),
          passMarkPercent: Number(passMark),
          gamificationEnabled,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg("Institution grading & assessment policy saved.");
      } else {
        setStatusMsg(json.error || json.message || "Failed to save policy");
      }
    } catch {}
    setSaving(false);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <AdjustmentsHorizontalIcon className="w-3.5 h-3.5" />
            Configurable Assessment Policy
          </span>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Grading Scale, Weightings & Gamification
          </h3>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
        >
          {saving ? "Saving..." : "Save Policy"}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircleIcon className="w-4 h-4" />
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div>
          <label className="block font-bold mb-1">Grading Model</label>
          <select
            value={gradingModel}
            onChange={(e) => setGradingModel(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-semibold"
          >
            <option value="CBC_4_LEVEL">CBC 4-Level (EE/ME/AE/BE)</option>
            <option value="PERCENTAGE_LETTER">Letter Grades (A–F)</option>
            <option value="GPA_4_SCALE">4.0 GPA Scale</option>
            <option value="COMPETENCY_ONLY">Competency-Only (No Marks)</option>
          </select>
        </div>
        <div>
          <label className="block font-bold mb-1">Continuous Assessment (%)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={caWeight}
            onChange={(e) => setCaWeight(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-semibold"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">End-of-Term Exam (%)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={examWeight}
            onChange={(e) => setExamWeight(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-semibold"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">Pass Mark (%)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={passMark}
            onChange={(e) => setPassMark(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-semibold"
          />
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 w-full cursor-pointer">
            <input
              type="checkbox"
              checked={gamificationEnabled}
              onChange={(e) => setGamificationEnabled(e.target.checked)}
              className="rounded text-indigo-600"
            />
            <span className="font-bold">Enable Student XP & Badges</span>
          </label>
        </div>
      </div>
    </div>
  );
}
