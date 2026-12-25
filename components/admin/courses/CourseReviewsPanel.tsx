"use client";

import React, { useState } from "react";

interface Row { id: string; course: string; rating: number; comment: string; reviewerName: string; createdAt: string }

/** Reviews learners left on courses. They are on the website at once; an academy can remove an abusive one. */
export default function CourseReviewsPanel({ companyId, initial }: { companyId: string; initial: Row[] }) {
  const [rows, setRows] = useState(initial);
  const [error, setError] = useState("");
  const remove = async (row: Row) => {
    if (!confirm(`Remove the review by ${row.reviewerName}?`)) return;
    setError("");
    try {
      const res = await fetch(`/api/lms/reviews?id=${row.id}&companyId=${encodeURIComponent(companyId)}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) return setError(json.message || "The review could not be removed.");
      setRows((r) => r.filter((x) => x.id !== row.id));
    } catch { setError("The review could not be removed. Check your connection."); }
  };
  return (
    <section className="m-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:m-6">
      <h2 className="text-lg font-bold text-slate-900 dark:text-white">Course reviews ({rows.length})</h2>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
      {rows.length === 0 ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Learners can review a course once they are enrolled in it.</p> : (
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-4 py-3 text-sm text-slate-700 dark:text-slate-200">
              <div><p className="font-bold">{r.rating}/5 · {r.course}</p>{r.comment && <p className="mt-1">{r.comment}</p>}<p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{r.reviewerName}, {new Date(r.createdAt).toLocaleDateString()}</p></div>
              <button type="button" onClick={() => remove(r)} className="text-xs font-bold text-rose-600 dark:text-rose-400">Remove</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
