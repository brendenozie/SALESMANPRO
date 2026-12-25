"use client";

import React, { useState } from "react";
import Link from "next/link";
import { VideoCameraIcon, MapIcon, ArrowLeftIcon, TrashIcon } from "@heroicons/react/24/outline";

interface LiveSessionItem {
  id: string;
  title: string;
  courseId: string | null;
  scheduledAt: string;
  meetingUrl: string;
  hostName: string;
}

interface LearningPathItem {
  id: string;
  title: string;
  description: string;
  courseIds: string[];
}

export default function LearningPathsClient({
  slug,
  companyId,
  companyName,
  canCreate,
  courses,
  initialSessions,
  initialPaths,
}: {
  slug: string;
  companyId: string;
  companyName: string;
  canCreate: boolean;
  courses: Array<{ id: string; title: string }>;
  initialSessions: LiveSessionItem[];
  initialPaths: LearningPathItem[];
}) {
  const [sessions, setSessions] = useState<LiveSessionItem[]>(initialSessions);
  const [paths, setPaths] = useState<LearningPathItem[]>(initialPaths);

  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionCourseId, setSessionCourseId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");

  const [pathTitle, setPathTitle] = useState("");
  const [pathDesc, setPathDesc] = useState("");
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const courseTitleMap = new Map(courses.map((c) => [c.id, c.title]));

  const handleScheduleSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionTitle.trim() || !scheduledAt) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/lms/sessions-paths", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "CREATE_LIVE_SESSION",
          title: sessionTitle.trim(),
          courseId: sessionCourseId || null,
          scheduledAt: new Date(scheduledAt).toISOString(),
          meetingUrl: meetingUrl.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || "Failed to schedule live session.");
        return;
      }
      if (json.data) {
        setSessions((prev) => [
          {
            id: json.data.id,
            title: sessionTitle.trim(),
            courseId: sessionCourseId || null,
            scheduledAt,
            meetingUrl: meetingUrl.trim(),
            hostName: "You",
          },
          ...prev,
        ]);
        setSessionTitle("");
        setMeetingUrl("");
      }
    } catch {
      setErrorMsg("Network error scheduling live session.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathTitle.trim() || selectedCourseIds.length === 0) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/lms/sessions-paths", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "CREATE_LEARNING_PATH",
          title: pathTitle.trim(),
          description: pathDesc.trim(),
          courseIds: selectedCourseIds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || "Failed to create learning path.");
        return;
      }
      if (json.data) {
        setPaths((prev) => [
          {
            id: json.data.id,
            title: pathTitle.trim(),
            description: pathDesc.trim(),
            courseIds: selectedCourseIds,
          },
          ...prev,
        ]);
        setPathTitle("");
        setPathDesc("");
        setSelectedCourseIds([]);
      }
    } catch {
      setErrorMsg("Network error creating learning path.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (id: string, kind: "session" | "path") => {
    if (!confirm(`Delete this ${kind === "session" ? "live session" : "learning path"}?`)) return;
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/lms/sessions-paths?id=${encodeURIComponent(id)}&companyId=${encodeURIComponent(companyId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || "Failed to delete item.");
        return;
      }
      if (kind === "session") {
        setSessions((prev) => prev.filter((s) => s.id !== id));
      } else {
        setPaths((prev) => prev.filter((p) => p.id !== id));
      }
    } catch {
      setErrorMsg("Network error deleting item.");
    }
  };

  const toggleCourse = (id: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-8 max-w-6xl mx-auto space-y-8 font-sans">
      <div>
        <Link href={`/admin/${slug}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:underline mb-2">
          <ArrowLeftIcon className="w-4 h-4" /> Back to Dashboard
        </Link>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <MapIcon className="w-7 h-7 text-purple-600" />
          Live Learning Sessions &amp; Structured Paths
        </h1>
        <p className="text-sm text-slate-500">{companyName}</p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {canCreate && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleScheduleSession} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
            <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm">
              <VideoCameraIcon className="w-5 h-5 text-indigo-600" /> Schedule Live Session
            </h2>
            <input
              type="text"
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder="Session Title (e.g. Live Q&A & Capstone Review)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              required
            />
            <select
              value={sessionCourseId}
              onChange={(e) => setSessionCourseId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              <option value="">All Academy Learners (or select course)</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                required
              />
              <input
                type="url"
                value={meetingUrl}
                onChange={(e) => setMeetingUrl(e.target.value)}
                placeholder="Meeting URL (Zoom/Meet)"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <button type="submit" disabled={saving} className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
              Schedule Session
            </button>
          </form>

          <form onSubmit={handleCreatePath} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
            <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm">
              <MapIcon className="w-5 h-5 text-purple-600" /> Create Learning Path
            </h2>
            <input
              type="text"
              value={pathTitle}
              onChange={(e) => setPathTitle(e.target.value)}
              placeholder="Path Title (e.g. Full-Stack Web Developer Track)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              required
            />
            <input
              type="text"
              value={pathDesc}
              onChange={(e) => setPathDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="max-h-28 overflow-y-auto space-y-1 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              {courses.length === 0 ? (
                <p className="text-[11px] text-slate-400">Publish courses first to add them to a path.</p>
              ) : (
                courses.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedCourseIds.includes(c.id)}
                      onChange={() => toggleCourse(c.id)}
                    />
                    <span>{c.title}</span>
                  </label>
                ))
              )}
            </div>
            <button type="submit" disabled={saving || selectedCourseIds.length === 0} className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold">
              Save Learning Path
            </button>
          </form>
        </div>
      )}

      {/* Display Live Sessions & Paths */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
          <h3 className="font-bold text-slate-900 dark:text-white text-sm">Upcoming Live Sessions ({sessions.length})</h3>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-400">No live sessions scheduled yet.</p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{s.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {s.scheduledAt ? new Date(s.scheduledAt).toLocaleString() : "TBD"} &bull; Host: {s.hostName}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {s.meetingUrl && (
                    <a
                      href={s.meetingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold flex-shrink-0"
                    >
                      Join
                    </a>
                  )}
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(s.id, "session")}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Delete session"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
          <h3 className="font-bold text-slate-900 dark:text-white text-sm">Structured Learning Paths ({paths.length})</h3>
          {paths.length === 0 ? (
            <p className="text-xs text-slate-400">No learning paths published yet.</p>
          ) : (
            paths.map((p) => (
              <div key={p.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{p.title}</p>
                    {p.description && <p className="text-[11px] text-slate-500">{p.description}</p>}
                  </div>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(p.id, "path")}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                      title="Delete learning path"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.courseIds.map((cid, idx) => (
                    <Link
                      key={cid}
                      href={`/admin/${slug}/learn/${cid}`}
                      className="px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 text-[11px] font-semibold hover:underline"
                    >
                      {idx + 1}. {courseTitleMap.get(cid) || "Course"}
                    </Link>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
