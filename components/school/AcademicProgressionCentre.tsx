"use client";

import React, { useEffect, useState } from "react";
import { AcademicCapIcon, ArrowRightIcon, CheckCircleIcon } from "@heroicons/react/24/outline";

interface AcademicProgressionCentreProps {
  companyId: string;
  slug: string;
}

export default function AcademicProgressionCentre({
  companyId,
  slug,
}: AcademicProgressionCentreProps) {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [levels, setLevels] = useState<any[]>([]);
  const [decisions, setDecisions] = useState<Record<string, { decision: string; toAcademicLevelId: string | null }>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;
    setLoading(true);
    fetch(`/api/school/academic-progression?companyId=${encodeURIComponent(companyId)}&slug=${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          const cands = j.data?.candidates || [];
          setCandidates(cands);
          setLevels(j.data?.levels || []);
          const init: Record<string, { decision: string; toAcademicLevelId: string | null }> = {};
          for (const c of cands) {
            init[c.studentId] = {
              decision: c.recommendedDecision,
              toAcademicLevelId: c.recommendedNextLevelId,
            };
          }
          setDecisions(init);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [companyId, slug]);

  const handleBulkPromote = async () => {
    if (candidates.length === 0) return;
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const payload = candidates.map((c) => ({
        studentId: c.studentId,
        fromAcademicLevelId: c.currentLevelId,
        toAcademicLevelId: decisions[c.studentId]?.toAcademicLevelId ?? c.recommendedNextLevelId,
        decision: decisions[c.studentId]?.decision ?? c.recommendedDecision,
        finalAverage: c.finalAverage,
      }));
      const res = await fetch("/api/school/academic-progression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, slug, decisions: payload }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg(json.message || "Bulk class transition completed.");
      } else {
        setStatusMsg(json.error || json.message || "Failed to execute progression");
      }
    } catch {}
    setSubmitting(false);
  };

  if (loading || candidates.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <AcademicCapIcon className="w-3.5 h-3.5" />
            End-of-Year Class Transition
          </span>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Academic Progression & Promotion Centre
          </h3>
          <p className="text-xs text-slate-500">
            Review promotion recommendations and transition classes in bulk while preserving historical records.
          </p>
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={handleBulkPromote}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
        >
          <span>{submitting ? "Transitioning..." : `Confirm Bulk Transition (${candidates.length})`}</span>
          <ArrowRightIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircleIcon className="w-4 h-4" />
          {statusMsg}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="text-left py-2 pr-3 font-bold">Student</th>
              <th className="text-left py-2 px-2 font-bold">Current Class</th>
              <th className="text-center py-2 px-2 font-bold">Avg</th>
              <th className="text-left py-2 px-2 font-bold">Decision</th>
              <th className="text-left py-2 pl-2 font-bold">Next Class / Level</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {candidates.slice(0, 15).map((c) => {
              const cur = decisions[c.studentId] || {
                decision: c.recommendedDecision,
                toAcademicLevelId: c.recommendedNextLevelId,
              };
              return (
                <tr key={c.studentId}>
                  <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">
                    {c.studentName}
                  </td>
                  <td className="py-2 px-2 text-slate-600 dark:text-slate-300">
                    {c.currentLevelName}
                  </td>
                  <td className="py-2 px-2 text-center font-bold">
                    {c.finalAverage !== null ? `${c.finalAverage}%` : "—"}
                  </td>
                  <td className="py-2 px-2">
                    <select
                      value={cur.decision}
                      onChange={(e) =>
                        setDecisions((prev) => ({
                          ...prev,
                          [c.studentId]: { ...cur, decision: e.target.value },
                        }))
                      }
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-bold"
                    >
                      <option value="PROMOTED">PROMOTED</option>
                      <option value="CONDITIONAL">CONDITIONAL</option>
                      <option value="REPEATED">REPEATED</option>
                      <option value="GRADUATED">GRADUATED</option>
                      <option value="TRANSFERRED">TRANSFERRED</option>
                    </select>
                  </td>
                  <td className="py-2 pl-2">
                    <select
                      value={cur.toAcademicLevelId || ""}
                      onChange={(e) =>
                        setDecisions((prev) => ({
                          ...prev,
                          [c.studentId]: { ...cur, toAcademicLevelId: e.target.value || null },
                        }))
                      }
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                    >
                      <option value="">None / Graduated</option>
                      {levels.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
