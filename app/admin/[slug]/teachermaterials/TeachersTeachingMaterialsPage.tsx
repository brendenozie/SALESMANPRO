"use client";

import React, { useState } from "react";
import { ArrowTopRightOnSquareIcon, DocumentIcon, LinkIcon, PhotoIcon, PlayCircleIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { uploadFiles } from "../course-materials/MaterialFormModal";
import type { TeachingMaterial } from "@/lib/school/teacherPages";

const ICONS: Record<string, typeof DocumentIcon> = { VIDEO: PlayCircleIcon, AUDIO: PlayCircleIcon, IMAGE: PhotoIcon, LINK: LinkIcon };
const field =
  "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";

const typeOf = (file: File) =>
  file.type.startsWith("image/") ? "IMAGE" : file.type.startsWith("video/") ? "VIDEO" : file.type.startsWith("audio/") ? "AUDIO" : "DOCUMENT";

export default function TeachersTeachingMaterialsPage({ companyId, educatorId, courses = [], materials: initial = [], initialCourseId }: {
  companyId: string;
  educatorId: string | null;
  courses: Array<{ id: string; title: string }>;
  materials: TeachingMaterial[];
  initialCourseId?: string;
}) {
  const [materials, setMaterials] = useState(initial);
  const [courseId, setCourseId] = useState(initialCourseId || "All");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", courseId: initialCourseId || courses[0]?.id || "", link: "" });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);

  const shown = materials.filter(
    (m) => (courseId === "All" || m.courseId === courseId) && `${m.title} ${m.description || ""} ${m.courseTitle}`.toLowerCase().includes(search.toLowerCase()),
  );

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file && !form.link.trim()) return setError("Choose a file or add a link.");
    setBusy(true);
    setError(null);
    try {
      const uploaded = file ? (await uploadFiles("/api", [file], file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : "book"))[0] : null;
      const res = await fetch("/api/admin/course-materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: form.courseId,
          title: form.title.trim(),
          description: form.description.trim(),
          type: file ? typeOf(file) : "LINK",
          ...(uploaded ? { fileUrl: uploaded.url } : { linkUrl: form.link.trim() }),
          ...(educatorId ? { uploadedById: educatorId } : {}),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || "The material could not be saved.");
      const course = courses.find((c) => c.id === form.courseId);
      setMaterials((prev) => [
        { id: json.data.id, title: json.data.title, description: json.data.description, type: json.data.type, url: json.data.fileUrl || json.data.linkUrl, courseId: form.courseId, courseTitle: course?.title || "", addedAt: new Date().toISOString() },
        ...prev,
      ]);
      setForm((f) => ({ ...f, title: "", description: "", link: "" }));
      setFile(null);
      setOpen(false);
    } catch (err: any) {
      setError(err?.message || "The material could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/course-materials/${id}?companyId=${encodeURIComponent(companyId)}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({ success: res.ok }));
      if (!res.ok || json.success === false) throw new Error(json.message);
      setMaterials((prev) => prev.filter((m) => m.id !== id));
    } catch (err: any) {
      setError(err?.message || "The material could not be deleted.");
    } finally {
      setToDelete(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto min-h-screen">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Teaching Materials</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Pupils and parents see these under Resources.</p>
        </div>
        {courses.length > 0 && (
          <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition w-fit">
            <PlusIcon className="h-5 w-5" /> Add material
          </button>
        )}
      </div>

      {error && <p role="alert" className="rounded-xl bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}

      {open && (
        <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1">
            <span>Title</span>
            <input required maxLength={200} className={field} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1">
            <span>Subject</span>
            <select required className={field} value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className="md:col-span-2 text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1">
            <span>Description</span>
            <textarea rows={2} className={field} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1">
            <span>File</span>
            <input type="file" className={field} onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 space-y-1">
            <span>Or a link</span>
            <input type="url" placeholder="https://" disabled={Boolean(file)} className={`${field} disabled:opacity-50`} value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
          </label>
          <div className="md:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300">Cancel</button>
            <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <input type="search" aria-label="Search materials" placeholder="Search materials" className={field} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Subject" className={`${field} sm:w-64`} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="All">All subjects</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {courses.length === 0 ? "No subjects are assigned to you yet. Ask the school office to assign them." : materials.length === 0 ? "You have not added any materials yet." : "Nothing matches your search."}
        </p>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {shown.map((m) => {
            const Icon = ICONS[m.type] || DocumentIcon;
            return (
              <li key={m.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <Icon className="h-6 w-6 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white break-words">{m.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{m.courseTitle}{m.addedAt ? ` • ${new Date(m.addedAt).toLocaleDateString("en-GB")}` : ""}</p>
                  </div>
                </div>
                {m.description && <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-3">{m.description}</p>}
                <div className="mt-auto flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  {m.url ? (
                    <a href={m.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                      Open <ArrowTopRightOnSquareIcon className="h-4 w-4" />
                    </a>
                  ) : <span className="text-xs text-slate-400">No file</span>}
                  {toDelete === m.id ? (
                    <span className="flex gap-3 text-sm font-semibold">
                      <button type="button" onClick={() => remove(m.id)} className="text-rose-600 dark:text-rose-400">Delete</button>
                      <button type="button" onClick={() => setToDelete(null)} className="text-slate-500 dark:text-slate-400">Keep</button>
                    </span>
                  ) : (
                    <button type="button" aria-label={`Delete ${m.title}`} onClick={() => setToDelete(m.id)} className="p-1.5 text-slate-400 hover:text-rose-600"><TrashIcon className="h-5 w-5" /></button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
