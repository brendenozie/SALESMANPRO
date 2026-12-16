"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChartBarIcon, SparklesIcon, CheckCircleIcon } from "@heroicons/react/24/outline";

interface ClassMasteryHeatmapProps {
  companyId: string;
  slug: string;
  classroomId?: string;
}

export default function ClassMasteryHeatmap({
  companyId,
  slug,
  classroomId,
}: ClassMasteryHeatmapProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [assigningTopic, setAssigningTopic] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;
    setLoading(true);
    const qs = new URLSearchParams({ companyId, slug });
    if (classroomId) qs.set("classroomId", classroomId);
    fetch(`/api/school/mastery-heatmap?${qs.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setData(j.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [companyId, slug, classroomId]);

  const handleAssignRemedial = async (topic: string) => {
    setAssigningTopic(topic);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/school/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_REMEDIAL_ASSIGNMENT",
          companyId,
          slug,
          topic,
          thresholdPercentage: 65,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusBanner(
          `Remedial activity staged for "${topic}" (${json.result?.targetedStudentsCount ?? 0} student(s) targeted). Review in AI Studio Approvals!`
        );
      }
    } catch {}
    setAssigningTopic(null);
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs text-slate-500">
        Loading Class Mastery Heatmap...
      </div>
    );
  }

  const students = data?.students || [];
  const topics: string[] = data?.topics || [];
  const matrix = data?.matrix || {};
  const strugglingTopics = data?.strugglingTopics || [];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <ChartBarIcon className="w-3.5 h-3.5" />
            Live Learning Analytics
          </span>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Class Mastery Heatmap
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time student mastery across interactive activities, assignments, and grades.
          </p>
        </div>

        <Link
          href={`/admin/${slug}/ai-studio`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100"
        >
          <SparklesIcon className="w-4 h-4" />
          Open AI Studio
        </Link>
      </div>

      {statusBanner && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircleIcon className="w-4 h-4 shrink-0" />
          {statusBanner}
        </div>
      )}

      {strugglingTopics.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50">
          <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
            Needs Remedial Support:
          </span>
          {strugglingTopics.slice(0, 3).map((st: any) => (
            <button
              key={st.topic}
              type="button"
              disabled={assigningTopic === st.topic}
              onClick={() => handleAssignRemedial(st.topic)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[11px] font-bold"
            >
              <SparklesIcon className="w-3.5 h-3.5" />
              {assigningTopic === st.topic
                ? "Staging..."
                : `Assign Remedial: ${st.topic} (${st.strugglingCount})`}
            </button>
          ))}
        </div>
      )}

      {students.length === 0 || topics.length === 0 ? (
        <p className="text-xs text-slate-500 py-4 text-center">
          Mastery cells will populate automatically as students complete interactive activities and assessments.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="text-left py-2 pr-3 font-bold text-slate-600 dark:text-slate-300">
                  Student
                </th>
                {topics.map((t) => (
                  <th
                    key={t}
                    className="text-center py-2 px-2 font-bold text-slate-600 dark:text-slate-300 max-w-[130px] truncate"
                    title={t}
                  >
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {students.slice(0, 15).map((s: any) => (
                <tr key={s.id}>
                  <td className="py-2 pr-3 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {s.name}
                    {s.currentClass && (
                      <span className="ml-1.5 text-[10px] text-slate-400">({s.currentClass})</span>
                    )}
                  </td>
                  {topics.map((t) => {
                    const cell = matrix[s.id]?.[t];
                    if (!cell) {
                      return (
                        <td key={t} className="py-2 px-2 text-center text-slate-300 dark:text-slate-700">
                          —
                        </td>
                      );
                    }
                    const color =
                      cell.score >= 80
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : cell.score >= 60
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300";
                    return (
                      <td key={t} className="py-1.5 px-1.5 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-lg font-extrabold ${color}`}>
                          {cell.score}%
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
