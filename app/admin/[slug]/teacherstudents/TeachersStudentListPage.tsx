"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { TeacherPupil } from "@/lib/school/teacherPages";

const field =
  "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";

export default function TeachersStudentListPage({ adminSlug, pupils = [] }: { adminSlug: string; pupils: TeacherPupil[] }) {
  const [search, setSearch] = useState("");
  const [className, setClassName] = useState("All");
  const [writingTo, setWritingTo] = useState<TeacherPupil | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const classes = Array.from(new Set(pupils.map((p) => p.className))).sort();
  const shown = pupils.filter((p) => (className === "All" || p.className === className) && `${p.name} ${p.admissionNumber}`.toLowerCase().includes(search.toLowerCase()));

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!writingTo || !text.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/school/parent-messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: writingTo.id, message: text.trim() }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      setNotice({ ok: true, text: `Sent to ${writingTo.parentName || "the parent"}. Answers arrive in Messages.` });
      setWritingTo(null);
      setText("");
    } catch (err: any) {
      setNotice({ ok: false, text: err?.message || "The message was not sent." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto min-h-screen">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Student Roster</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{pupils.length} {pupils.length === 1 ? "pupil" : "pupils"} in your classes and subjects.</p>
      </div>

      {notice && (
        <p role="status" className={`rounded-xl px-4 py-3 text-sm font-medium ${notice.ok ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"}`}>{notice.text}</p>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <input type="search" aria-label="Search pupils" placeholder="Search by name or admission number" className={field} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Class" className={`${field} sm:w-56`} value={className} onChange={(e) => setClassName(e.target.value)}>
          <option value="All">All classes</option>
          {classes.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {writingTo && (
        <form onSubmit={send} className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-3">
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100 space-y-2">
            <span>Message to {writingTo.parentName || "the parent"} about {writingTo.name}</span>
            <textarea autoFocus rows={3} maxLength={5000} className={field} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setWritingTo(null)} className="px-4 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300">Cancel</button>
            <button type="submit" disabled={busy || !text.trim()} className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold disabled:opacity-50">{busy ? "Sending…" : "Send"}</button>
          </div>
        </form>
      )}

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {pupils.length === 0 ? "No classes or subjects are assigned to you yet. Ask the school office to assign them." : "No pupil matches your search."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold text-slate-500 dark:text-slate-400">
              <tr><th className="px-4 py-3">Pupil</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Parent</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {shown.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3"><p className="font-semibold text-slate-900 dark:text-white">{p.name}</p><p className="text-xs text-slate-500 dark:text-slate-400">{p.admissionNumber}</p></td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.className}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.parentName || "Not linked"}{p.parentPhone && <span className="block text-xs">{p.parentPhone}</span>}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-3 font-semibold">
                    <Link href={`/admin/${adminSlug}/report-card/${p.id}`} className="text-indigo-600 dark:text-indigo-400 hover:underline">Report card</Link>
                    {p.canMessageParent && <button type="button" onClick={() => { setWritingTo(p); setNotice(null); }} className="text-indigo-600 dark:text-indigo-400 hover:underline">Message parent</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
