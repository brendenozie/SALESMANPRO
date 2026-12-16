"use client";

import React, { useEffect, useState } from "react";
import { HiSparkles, HiCheckCircle, HiExclamationTriangle } from "react-icons/hi2";

interface ParentChildMasteryCardProps {
  slug: string;
  studentId: string;
  parentId?: string;
}

export default function ParentChildMasteryCard({
  slug,
  studentId,
  parentId,
}: ParentChildMasteryCardProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug || !studentId) return;
    setLoading(true);
    const qs = new URLSearchParams({ studentId });
    if (parentId) qs.set("parentId", parentId);
    fetch(`/api/school/${encodeURIComponent(slug)}/parent-mastery?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success) setData(j.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [slug, studentId, parentId]);

  if (loading) {
    return (
      <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-4 text-xs text-slate-400">
        Loading interactive learning & mastery summary...
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="rounded-2xl bg-slate-950/80 border border-indigo-500/30 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-indigo-400">
            <HiSparkles className="w-3.5 h-3.5" />
            Weekly Learning & Mastery Summary
          </span>
          <h4 className="text-sm font-bold text-white mt-0.5">
            {data.studentName} — Level {data.level} ({data.xp} XP)
          </h4>
        </div>
        <span className="px-2.5 py-1 rounded-xl bg-indigo-500/20 text-indigo-300 text-xs font-bold">
          {data.completedActivitiesCount} Activities Completed
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl bg-emerald-950/30 border border-emerald-500/20 p-3 space-y-1.5">
          <div className="font-bold text-emerald-300 flex items-center gap-1.5">
            <HiCheckCircle className="w-4 h-4" />
            Mastered Topics
          </div>
          {data.masteredTopics?.length > 0 ? (
            data.masteredTopics.map((t: any, i: number) => (
              <div key={i} className="flex justify-between text-slate-200">
                <span className="truncate">{t.topic}</span>
                <span className="font-bold text-emerald-400">{t.masteryScore}%</span>
              </div>
            ))
          ) : (
            <p className="text-slate-400">No mastered topics recorded yet.</p>
          )}
        </div>

        <div className="rounded-xl bg-amber-950/30 border border-amber-500/20 p-3 space-y-1.5">
          <div className="font-bold text-amber-300 flex items-center gap-1.5">
            <HiExclamationTriangle className="w-4 h-4" />
            Areas Needing Practice
          </div>
          {data.needsPracticeTopics?.length > 0 ? (
            data.needsPracticeTopics.map((t: any, i: number) => (
              <div key={i} className="flex justify-between text-slate-200">
                <span className="truncate">{t.topic}</span>
                <span className="font-bold text-amber-400">{t.masteryScore}%</span>
              </div>
            ))
          ) : (
            <p className="text-slate-400">All current topics are on track!</p>
          )}
        </div>
      </div>
    </div>
  );
}
