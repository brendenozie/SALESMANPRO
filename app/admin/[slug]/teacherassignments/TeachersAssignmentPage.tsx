"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@heroicons/react/24/outline";
import type { TeacherHomework } from "@/lib/school/teacherPages";

const field =
  "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const TONES: Record<TeacherHomework["status"], string> = {
  Draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  Open: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
  "To mark": "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  Closed: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
};

export default function TeachersAssignmentPage({ adminSlug, educatorId, courses = [], classrooms = [], homework = [] }: {
  adminSlug: string;
  educatorId: string | null;
  courses: Array<{ id: string; title: string }>;
  classrooms: Array<{ id: string; name: string }>;
  homework: TeacherHomework[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [courseId, setCourseId] = useState("All");
  const [status, setStatus] = useState("All");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const empty = { title: "", description: "", courseId: courses[0]?.id || "", classroomId: "", type: "HOMEWORK", dueDate: "", maxGrade: "100", publish: true };
  const [form, setForm] = useState(empty);

  const shown = homework.filter(
    (h) => (courseId === "All" || h.courseId === courseId) && (status === "All" || h.status === status) && `${h.title} ${h.courseTitle}`.toLowerCase().includes(search.toLowerCase()),
  );

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/teacher/courses/${form.courseId}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(), description: form.description.trim(), courseId: form.courseId, educatorId, status: form.type,
          dueDate: `${form.dueDate}T23:59:59.000Z`, maxGrade: Number(form.maxGrade), classroomId: form.classroomId || null, isPublished: form.publish,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      setForm(empty);
      setOpen(false);
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "The homework could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto min-h-screen">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Assignments &amp; Submissions</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Set homework, see who has handed it in, and mark it.</p>
        </div>
        {educatorId && courses.length > 0 && (
          <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition w-fit">
            <PlusIcon className="h-5 w-5" /> Set homework
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1"><span>Title</span>
            <input required maxLength={200} className={field} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1"><span>Subject</span>
            <select required className={field} value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select></label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1"><span>Class</span>
            <select className={field} value={form.classroomId} onChange={(e) => setForm({ ...form, classroomId: e.target.value })}>
              <option value="">Everyone who takes the subject</option>
              {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1"><span>Kind</span>
            <select className={field} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="HOMEWORK">Homework</option><option value="PROJECT">Project</option><option value="QUIZ">Quiz</option>
            </select></label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1"><span>Due date</span>
            <input required type="date" className={field} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1"><span>Marked out of</span>
            <input required type="number" min={1} max={1000} className={field} value={form.maxGrade} onChange={(e) => setForm({ ...form, maxGrade: e.target.value })} /></label>
          <label className="md:col-span-2 text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1"><span>Instructions</span>
            <textarea rows={3} className={field} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} /> Show it to pupils now
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300">Cancel</button>
            <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
          </div>
          {error && <p role="alert" className="md:col-span-2 text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <input type="search" aria-label="Search homework" placeholder="Search homework" className={field} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Subject" className={`${field} sm:w-56`} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="All">All subjects</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <select aria-label="Status" className={`${field} sm:w-44`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="All">All statuses</option>
          {Object.keys(TONES).map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {courses.length === 0 ? "No subjects are assigned to you yet. Ask the school office to assign them." : homework.length === 0 ? "You have not set any homework yet." : "Nothing matches your filters."}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((h) => (
            <li key={h.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col lg:flex-row lg:items-center gap-4 justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-slate-900 dark:text-white">{h.title}</p>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${TONES[h.status]}`}>{h.status}</span>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {h.courseTitle}{h.className ? ` • ${h.className}` : ""} • due {new Date(h.dueDate).toLocaleDateString("en-GB", { timeZone: "UTC" })} • {h.handedIn} handed in, {h.toMark} to mark
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <Link href={`/admin/${adminSlug}/assignments/${h.id}/questions`} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200">Questions</Link>
                <Link href={`/admin/${adminSlug}/assignments/${h.id}/submissions`} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">{h.toMark ? "Mark work" : "Submissions"}</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
