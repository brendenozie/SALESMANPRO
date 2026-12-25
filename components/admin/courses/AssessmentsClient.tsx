"use client";

import React, { useState } from "react";
import type { Assessment } from "@/lib/lms/assessments";

const FIELD = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white";
const CARD = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900";
const SOLID = "rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-50";
const LINE = "rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200";
const KINDS = [["MULTIPLE_CHOICE", "Multiple choice"], ["TRUE_FALSE", "True or false"], ["SHORT_ANSWER", "Short answer"], ["ESSAY", "Written answer (you mark it)"]] as const;

type Question = Assessment["questions"][number];
type Draft = Omit<Assessment, "handedIn" | "toMark" | "courseTitle">;
const newQuestion = (): Question => ({ id: "", questionText: "", questionType: "MULTIPLE_CHOICE", options: ["", ""], correctAnswer: "", points: 1 });
const localTime = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "");

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, init && { ...init, headers: { "Content-Type": "application/json" } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) throw new Error(json.message || "Something went wrong. Please try again.");
  return json;
}

/** Quizzes and assignments of an online academy: writing them, publishing them and marking what learners hand in. */
export default function AssessmentsClient({ companyId, courses, initial, canEdit }: { companyId: string; courses: Array<{ id: string; title: string }>; initial: Assessment[]; canEdit: boolean }) {
  const [rows, setRows] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [marking, setMarking] = useState<{ of: Assessment; work: any[] } | null>(null);
  const [course, setCourse] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const q = `companyId=${encodeURIComponent(companyId)}`;

  const run = async (work: () => Promise<string | void>) => {
    setBusy(true); setNote(null);
    try { const text = await work(); if (text) setNote({ text }); } catch (e: any) { setNote({ text: e?.message || "Something went wrong.", bad: true }); }
    setBusy(false);
  };
  const reload = async () => setRows((await call(`/api/lms/assessments?${q}`)).data);
  const save = (published: boolean) => run(async () => {
    const d = draft!;
    await call("/api/lms/assessments", { method: "POST", body: JSON.stringify({ ...d, id: d.id || undefined, companyId, published, dueDate: d.dueDate, questions: d.questions.map((x) => ({ ...x, id: undefined })) }) });
    setDraft(null); await reload();
    return published ? "Published. Learners on the course have been told." : "Saved as a draft. Learners cannot see it.";
  });
  const open = (a: Assessment) => run(async () => { setMarking({ of: a, work: (await call(`/api/lms/submissions?${q}&assignmentId=${a.id}`)).data }); });
  const setQ = (i: number, patch: Partial<Question>) => setDraft((d) => d && { ...d, questions: d.questions.map((x, n) => (n === i ? { ...x, ...patch } : x)) });

  const shown = rows.filter((r) => !course || r.courseId === course);
  const toMark = rows.reduce((sum, r) => sum + r.toMark, 0);
  return (
    <div className="min-h-screen space-y-6 bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div><h1 className="text-2xl font-extrabold">Quizzes &amp; Assignments</h1><p className="text-sm text-slate-500 dark:text-slate-400">{toMark > 0 ? `${toMark} piece${toMark === 1 ? "" : "s"} of work to mark` : "Nothing is waiting to be marked"}</p></div>
        {canEdit && <button type="button" className={SOLID} disabled={courses.length === 0} onClick={() => { setMarking(null); setDraft({ id: "", courseId: course || courses[0]?.id || "", title: "", description: "", type: "QUIZ", dueDate: null, maxGrade: 100, published: false, questions: [newQuestion()] }); }}>New quiz or assignment</button>}
      </div>
      {note && <div role={note.bad ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm font-semibold ${note.bad ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200" : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"}`}>{note.text}</div>}

      {draft && (
        <form className={`${CARD} space-y-4`} onSubmit={(e) => { e.preventDefault(); save(draft.published); }}>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-xs font-bold">Title<input required className={FIELD} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
            <label className="text-xs font-bold">Course<select className={FIELD} value={draft.courseId} disabled={Boolean(draft.id)} onChange={(e) => setDraft({ ...draft, courseId: e.target.value })}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
            <label className="text-xs font-bold">Kind<select className={FIELD} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as Draft["type"], questions: e.target.value === "QUIZ" && draft.questions.length === 0 ? [newQuestion()] : draft.questions })}><option value="QUIZ">Quiz (must be passed to finish the course)</option><option value="PROJECT">Assignment</option></select></label>
            <div className="grid grid-cols-2 gap-4">
              <label className="text-xs font-bold">Highest mark<input type="number" min={1} required className={FIELD} value={draft.maxGrade} onChange={(e) => setDraft({ ...draft, maxGrade: Number(e.target.value) })} /></label>
              <label className="text-xs font-bold">Due (optional)<input type="datetime-local" className={FIELD} value={localTime(draft.dueDate)} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>
            </div>
          </div>
          <label className="block text-xs font-bold">Instructions<textarea rows={3} className={FIELD} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
          {draft.type === "PROJECT" && draft.questions.length === 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Learners write an answer or send a link to their work, and you mark it.</p>}
          {draft.questions.map((x, i) => (
            <fieldset key={i} className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <legend className="px-1 text-xs font-bold">Question {i + 1}</legend>
              <textarea required rows={2} aria-label={`Question ${i + 1}`} className={FIELD} value={x.questionText} onChange={(e) => setQ(i, { questionText: e.target.value })} />
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs font-bold">Answer type<select className={FIELD} value={x.questionType} onChange={(e) => setQ(i, { questionType: e.target.value, correctAnswer: "", options: e.target.value === "MULTIPLE_CHOICE" ? ["", ""] : [] })}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <label className="w-24 text-xs font-bold">Points<input type="number" min={1} className={FIELD} value={x.points} onChange={(e) => setQ(i, { points: Number(e.target.value) })} /></label>
                <button type="button" className="pb-2 text-xs font-bold text-rose-600" onClick={() => setDraft({ ...draft, questions: draft.questions.filter((_, n) => n !== i) })}>Remove</button>
              </div>
              {x.questionType === "MULTIPLE_CHOICE" && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Select the right answer.</p>
                  {x.options.map((o, n) => (
                    <div key={n} className="flex items-center gap-2">
                      <input type="radio" name={`right-${i}`} aria-label={`Choice ${n + 1} is right`} checked={Boolean(o) && x.correctAnswer === o} onChange={() => setQ(i, { correctAnswer: o })} />
                      <input aria-label={`Choice ${n + 1}`} className={FIELD.replace("mt-1 ", "")} value={o} onChange={(e) => setQ(i, { options: x.options.map((p, k) => (k === n ? e.target.value : p)), ...(x.correctAnswer === o ? { correctAnswer: e.target.value } : {}) })} />
                    </div>
                  ))}
                  {x.options.length < 10 && <button type="button" className="text-xs font-bold text-purple-600 dark:text-purple-400" onClick={() => setQ(i, { options: [...x.options, ""] })}>Add a choice</button>}
                </div>
              )}
              {x.questionType === "TRUE_FALSE" && <label className="text-xs font-bold">Right answer<select required className={FIELD} value={x.correctAnswer} onChange={(e) => setQ(i, { correctAnswer: e.target.value })}><option value="">Choose</option><option>True</option><option>False</option></select></label>}
              {x.questionType === "SHORT_ANSWER" && <label className="text-xs font-bold">Right answer (leave empty to mark it yourself)<input className={FIELD} value={x.correctAnswer} onChange={(e) => setQ(i, { correctAnswer: e.target.value })} /></label>}
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={LINE} onClick={() => setDraft({ ...draft, questions: [...draft.questions, newQuestion()] })}>Add a question</button>
            <span className="flex-1" />
            <button type="button" className={LINE} onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className={LINE} disabled={busy || !draft.title.trim()} onClick={() => save(false)}>{draft.published ? "Unpublish and save" : "Save draft"}</button>
            <button type="button" className={SOLID} disabled={busy || !draft.title.trim()} onClick={() => save(true)}>{draft.published ? "Save" : "Publish"}</button>
          </div>
        </form>
      )}

      {marking && (
        <section className={`${CARD} space-y-4`}>
          <div className="flex justify-between gap-4"><h2 className="font-bold">{marking.of.title}: work handed in</h2><button type="button" className="text-xs font-bold underline" onClick={() => setMarking(null)}>Close</button></div>
          {marking.work.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Nobody has handed in work yet.</p>}
          {marking.work.map((w) => (
            <form key={w.id} className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700" onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(async () => {
                await call("/api/lms/submissions", { method: "PATCH", body: JSON.stringify({ companyId, id: w.id, grade: Number(f.get("grade")), feedback: String(f.get("feedback") || "") }) });
                setMarking({ of: marking.of, work: (await call(`/api/lms/submissions?${q}&assignmentId=${marking.of.id}`)).data });
                await reload();
                return `Mark saved. ${w.learner} has been told.`;
              });
            }}>
              <p className="font-bold">{w.learner} <span className="font-normal text-slate-500 dark:text-slate-400">{w.email} · {new Date(w.submittedAt).toLocaleString()}</span></p>
              {w.text && <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 dark:bg-slate-800">{w.text}</p>}
              {w.link && <a href={w.link} target="_blank" rel="noreferrer" className="block break-all font-semibold text-purple-600 underline dark:text-purple-400">{w.link}</a>}
              {w.answers.map((a: any, n: number) => <div key={n} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800"><p className="font-semibold">{a.question}</p><p className="mt-1 whitespace-pre-line">{a.answer || "No answer"}</p>{a.expected && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Right answer: {a.expected}</p>}</div>)}
              <div className="grid gap-3 sm:grid-cols-[8rem_1fr_auto] sm:items-end">
                <label className="text-xs font-bold">Mark of {marking.of.maxGrade}<input name="grade" type="number" min={0} max={marking.of.maxGrade} step="0.5" required defaultValue={w.grade ?? ""} disabled={!canEdit} className={FIELD} /></label>
                <label className="text-xs font-bold">Feedback<input name="feedback" defaultValue={w.feedback} disabled={!canEdit} className={FIELD} /></label>
                {canEdit && <button type="submit" disabled={busy} className={SOLID}>{w.grade == null ? "Save mark" : "Change mark"}</button>}
              </div>
            </form>
          ))}
        </section>
      )}

      <section className={`${CARD} space-y-4`}>
        <select aria-label="Course" className={`${FIELD} max-w-xs`} value={course} onChange={(e) => setCourse(e.target.value)}><option value="">All courses</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
        {shown.length === 0 ? <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{courses.length === 0 ? "Create a course first." : "No quizzes or assignments yet."}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500 dark:text-slate-400"><tr>{["Title", "Course", "Due", "Status", "Handed in", ""].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shown.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-3 font-bold">{a.title}<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{a.type === "QUIZ" ? `Quiz, ${a.questions.length} question${a.questions.length === 1 ? "" : "s"}` : "Assignment"}</span></td>
                    <td className="px-3 py-3">{a.courseTitle}</td>
                    <td className="px-3 py-3">{a.dueDate ? new Date(a.dueDate).toLocaleDateString() : "No deadline"}</td>
                    <td className="px-3 py-3">{a.published ? "Published" : "Draft"}</td>
                    <td className="px-3 py-3"><button type="button" className="font-bold text-purple-600 underline dark:text-purple-400" onClick={() => { setDraft(null); open(a); }}>{a.handedIn}{a.toMark > 0 && `, ${a.toMark} to mark`}</button></td>
                    <td className="space-x-3 whitespace-nowrap px-3 py-3 text-right text-xs font-bold">{canEdit && <>
                      <button type="button" onClick={() => { setMarking(null); setDraft({ ...a, questions: a.questions.map((x) => ({ ...x })) }); }}>Edit</button>
                      <button type="button" className="text-rose-600" onClick={() => confirm(`Delete "${a.title}"?`) && run(async () => { await call(`/api/lms/assessments?${q}&id=${a.id}`, { method: "DELETE" }); await reload(); return "Deleted."; })}>Delete</button>
                    </>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
