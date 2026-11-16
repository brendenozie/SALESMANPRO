"use client";

import React, { useEffect, useState } from "react";
import { UserGroupIcon, PaperAirplaneIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";

interface CollaborationPanelProps {
  companyId: string;
  contextType: "SCHOOL" | "ONLINE_COURSE";
  defaultCourseId?: string;
}

export default function CollaborationPanel({
  companyId,
  contextType,
  defaultCourseId,
}: CollaborationPanelProps) {
  const [items, setItems] = useState<any[]>([]);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadItems = () => {
    if (!companyId) return;
    fetch(
      `/api/learning/collaboration?companyId=${encodeURIComponent(companyId)}&contextType=${contextType}`
    )
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data?.items)) {
          setItems(j.data.items);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadItems();
  }, [companyId, contextType]);

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    if (contextType === "ONLINE_COURSE" && !defaultCourseId) return;

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/learning/collaboration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          contextType,
          courseId: defaultCourseId,
          challengeId: items[0]?.id,
          note: note.trim(),
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setNote("");
        setStatusMsg("Shared with your learning group!");
        loadItems();
      } else {
        setStatusMsg(json.message || "Could not post update.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Collaborative Learning"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-bold flex items-center gap-2 text-slate-900 dark:text-white">
          <UserGroupIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          {contextType === "SCHOOL"
            ? "Classroom Challenges & Group Projects"
            : "Course Community & Project Showcase"}
        </h2>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-0.5 rounded-full">
          <ShieldCheckIcon className="w-3.5 h-3.5" />
          Moderated &amp; Private
        </span>
      </div>

      {items.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.slice(0, 4).map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {contextType === "SCHOOL" ? item.subject : item.courseTitle}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {contextType === "SCHOOL"
                    ? `${item.updatesCount} updates`
                    : `By ${item.authorDisplay}`}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                {item.title}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                {contextType === "SCHOOL" ? item.description : item.content}
              </p>
              {contextType === "SCHOOL" && item.recentUpdates?.length > 0 && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 space-y-1">
                  {item.recentUpdates.map((u: any) => (
                    <p key={u.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">{u.authorDisplay}:</span> {u.note}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {contextType === "SCHOOL"
            ? "Share a quick reflection or project update with your class below."
            : "Start a discussion or share a project takeaway with fellow learners."}
        </p>
      )}

      {(contextType === "SCHOOL" || defaultCourseId) && (
        <form onSubmit={handleShare} className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              contextType === "SCHOOL"
                ? "Share a class project update or learning takeaway..."
                : "Share a project link, question, or takeaway..."
            }
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={submitting || !note.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition shrink-0"
          >
            <PaperAirplaneIcon className="w-4 h-4" />
            {submitting ? "Sharing..." : "Share Safely"}
          </button>
        </form>
      )}

      {statusMsg && (
        <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{statusMsg}</p>
      )}
    </section>
  );
}
