"use client";

import React from "react";
import { COURSE_LEVELS, type CourseInfo } from "@/lib/lms/courseInfo";

const FIELD = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
const LABEL = "block text-sm font-medium text-slate-700 dark:text-slate-300";

/** What the course page on the website tells visitors, besides the title and description. */
export default function CourseInfoFields({ info, onChange, duration, onDuration, categories }: { info: CourseInfo; onChange: (i: CourseInfo) => void; duration: string; onDuration: (d: string) => void; categories: Array<{ id: string; name: string }> }) {
  const list = (key: "outcomes" | "requirements", label: string) => (
    <label className={LABEL}>{label}<textarea rows={4} className={FIELD} value={info[key].join("\n")} onChange={(e) => onChange({ ...info, [key]: e.target.value.split("\n") })} /><span className="text-xs text-slate-500 dark:text-slate-400">One per line</span></label>
  );
  return (
    <div className="space-y-4 rounded-xl border border-slate-200 p-5 dark:border-slate-800">
      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">On your website</h3>
      <div className="grid gap-4 md:grid-cols-3">
        <label className={LABEL}>Level<select className={FIELD} value={info.level} onChange={(e) => onChange({ ...info, level: e.target.value })}><option value="">Not shown</option>{COURSE_LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
        <label className={LABEL}>Category<select className={FIELD} value={info.categoryId} onChange={(e) => onChange({ ...info, categoryId: e.target.value })}><option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className={LABEL}>Duration<input className={FIELD} value={duration} placeholder="Added up from lessons" onChange={(e) => onDuration(e.target.value)} /></label>
      </div>
      <label className={LABEL}>Who it is for<input className={FIELD} maxLength={300} value={info.audience} onChange={(e) => onChange({ ...info, audience: e.target.value })} /></label>
      <div className="grid gap-4 md:grid-cols-2">{list("outcomes", "What learners will be able to do")}{list("requirements", "What they need before starting")}</div>
      <div className="space-y-3">
        <p className={LABEL}>Questions and answers</p>
        {info.faqs.map((f, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[1fr_2fr_auto]">
            <input aria-label={`Question ${i + 1}`} placeholder="Question" className={FIELD} value={f.q} onChange={(e) => onChange({ ...info, faqs: info.faqs.map((x, n) => (n === i ? { ...x, q: e.target.value } : x)) })} />
            <input aria-label={`Answer ${i + 1}`} placeholder="Answer" className={FIELD} value={f.a} onChange={(e) => onChange({ ...info, faqs: info.faqs.map((x, n) => (n === i ? { ...x, a: e.target.value } : x)) })} />
            <button type="button" className="text-sm font-semibold text-rose-600" onClick={() => onChange({ ...info, faqs: info.faqs.filter((_, n) => n !== i) })}>Remove</button>
          </div>
        ))}
        <button type="button" className="text-sm font-semibold text-indigo-600 dark:text-indigo-400" onClick={() => onChange({ ...info, faqs: [...info.faqs, { q: "", a: "" }] })}>Add a question</button>
      </div>
    </div>
  );
}
