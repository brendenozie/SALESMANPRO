"use client";

import React, { useState } from "react";

const FIELD = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white";

/** Writes to everyone enrolled in a course, in the app and by email. */
export default function AnnouncementForm({ companyId, courses }: { companyId: string; courses: Array<{ id: string; title: string }> }) {
  const [form, setForm] = useState({ courseId: courses[0]?.id || "", title: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  if (courses.length === 0) return null;
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setNote(null);
    try {
      const res = await fetch("/api/lms/announcements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId, ...form }) });
      const json = await res.json();
      setNote({ text: json.message || "The update could not be sent.", bad: !res.ok });
      if (res.ok) setForm({ ...form, title: "", message: "" });
    } catch { setNote({ text: "The update could not be sent. Check your connection.", bad: true }); }
    setBusy(false);
  };
  return (
    <form onSubmit={send} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-sm font-bold text-slate-900 dark:text-white">Send a course update</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <select aria-label="Course" className={FIELD} value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
        <input required maxLength={150} aria-label="Subject" placeholder="Subject" className={FIELD} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </div>
      <textarea required maxLength={1000} rows={3} aria-label="Message" placeholder="Message to everyone enrolled in this course" className={FIELD} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-50">{busy ? "Sending..." : "Send to learners"}</button>
        {note && <p role={note.bad ? "alert" : "status"} className={`text-xs font-semibold ${note.bad ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>{note.text}</p>}
      </div>
    </form>
  );
}
