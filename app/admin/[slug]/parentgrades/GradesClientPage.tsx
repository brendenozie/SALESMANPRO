import React from "react";
import Link from "next/link";
import { AcademicCapIcon } from "@heroicons/react/24/outline";

interface Subject { id: string; name: string; teacher: string; grade: string; percent: number; latest: number[]; comment: string | null }

export default function GradesClientPage({ adminSlug, siblings, childId, subjects }: {
  adminSlug: string;
  siblings: Array<{ id: string; name: string }>;
  childId: string | null;
  subjects: Subject[];
}) {
  const child = siblings.find((s) => s.id === childId);
  const average = subjects.length ? Math.round(subjects.reduce((sum, s) => sum + s.percent, 0) / subjects.length) : null;
  return (
    <div className="p-4 sm:p-8 space-y-8 max-w-7xl mx-auto min-h-screen">
      <div className="flex flex-col md:flex-row justify-between items-start gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Academic Performance</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">Marks the school has released{child ? ` for ${child.name}` : ""}.</p>
        </div>
        {child && (
          <div className="flex items-center gap-3">
            {average !== null && (
              <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Average</p>
                <p className="text-xl font-black text-slate-900 dark:text-white">{average}%</p>
              </div>
            )}
            <Link href={`/admin/${adminSlug}/report-card/${child.id}`} className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition">
              <AcademicCapIcon className="h-5 w-5" /> Report card
            </Link>
          </div>
        )}
      </div>

      {siblings.length > 1 && (
        <nav className="flex gap-2 overflow-x-auto" aria-label="Choose a child">
          {siblings.map((s) => (
            <Link
              key={s.id}
              href={`/admin/${adminSlug}/parentgrades?child=${s.id}`}
              aria-current={s.id === childId ? "page" : undefined}
              className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                s.id === childId ? "bg-indigo-600 text-white" : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
              }`}
            >
              {s.name}
            </Link>
          ))}
        </nav>
      )}

      {subjects.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-200 dark:border-slate-700 p-10 text-center text-slate-500 dark:text-slate-400">
          {child ? `The school has not released any marks for ${child.name} yet.` : "No children are linked to your account yet. Ask the school office to link them."}
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {subjects.map((s) => (
            <div key={s.id} className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm">
              <div className="flex justify-between items-start gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">{s.name}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{s.teacher}</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-black text-slate-900 dark:text-white">{s.grade}</p>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{s.percent}%</p>
                </div>
              </div>
              <div className="mt-4 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden" role="img" aria-label={`${s.percent} percent`}>
                <div className="h-full bg-indigo-600 dark:bg-indigo-500" style={{ width: `${s.percent}%` }} />
              </div>
              {s.latest.length > 1 && (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Latest marks, newest first: {s.latest.map((p) => `${p}%`).join(", ")}</p>
              )}
              {s.comment && <p className="mt-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-600 dark:text-slate-300">{s.comment}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
