"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  CheckCircleIcon,
  PlayCircleIcon,
  DocumentTextIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckBadgeIcon,
  ArrowDownTrayIcon,
  ClipboardDocumentListIcon,
} from "@heroicons/react/24/outline";

interface LessonItem {
  id: string;
  title: string;
  description: string;
  content: string;
  videoUrl: string;
  duration: number;
  order: number;
  isFreePreview: boolean;
  progressPercentage: number;
}

interface ModuleItem {
  id: string;
  title: string;
  description: string;
  order: number;
  lessons: LessonItem[];
}

export interface CoursePlayerClientProps {
  slug: string;
  companyId: string;
  recipientName: string;
  initialLessonId?: string;
  data: {
    course: {
      id: string;
      title: string;
      description: string;
      instructor: string;
      modules: ModuleItem[];
      materials: Array<{
        id: string;
        title: string;
        type: string;
        fileUrl: string;
        description: string;
      }>;
      assignments: Array<{
        id: string;
        title: string;
        description: string;
        dueDate: string;
        maxGrade: number;
      }>;
    };
    enrollment: {
      id: string;
      progress: number;
      lessonsCompleted: number;
      status: string;
    } | null;
    certificate: {
      id: string;
      certificateNo: string;
      issuedAt: string;
    } | null;
  };
}

export default function CoursePlayerClient({
  slug,
  companyId,
  recipientName,
  initialLessonId,
  data,
}: CoursePlayerClientProps) {
  const flatLessons = useMemo(
    () => data.course.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleTitle: m.title }))),
    [data.course.modules]
  );

  const [activeLessonId, setActiveLessonId] = useState<string>(
    initialLessonId && flatLessons.some((l) => l.id === initialLessonId)
      ? initialLessonId
      : flatLessons[0]?.id || ""
  );
  const [lessonProgress, setLessonProgress] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const l of flatLessons) map[l.id] = l.progressPercentage;
    return map;
  });
  const [overallProgress, setOverallProgress] = useState<number>(data.enrollment?.progress ?? 0);
  const [certificate, setCertificate] = useState(data.certificate);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const activeIndex = flatLessons.findIndex((l) => l.id === activeLessonId);
  const activeLesson = activeIndex >= 0 ? flatLessons[activeIndex] : null;
  const prevLesson = activeIndex > 0 ? flatLessons[activeIndex - 1] : null;
  const nextLesson = activeIndex >= 0 && activeIndex < flatLessons.length - 1 ? flatLessons[activeIndex + 1] : null;

  const handleMarkComplete = async () => {
    if (!activeLesson) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/lms/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonId: activeLesson.id,
          courseId: data.course.id,
          companyId,
          progressPercentage: 100,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setStatusMsg(json.message || "Could not record progress.");
        return;
      }
      setLessonProgress((prev) => ({ ...prev, [activeLesson.id]: 100 }));
      setOverallProgress(json.data?.overallProgress ?? overallProgress);
      setStatusMsg("Lesson marked as complete!");
      if (nextLesson) {
        setActiveLessonId(nextLesson.id);
      }
    } catch {
      setStatusMsg("Network error saving progress.");
    } finally {
      setSaving(false);
    }
  };

  const handleClaimCertificate = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/lms/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: data.course.id,
          enrollmentId: data.enrollment?.id,
          recipientName,
          courseTitle: data.course.title,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setStatusMsg(json.message || "Complete all lessons before claiming your certificate.");
        return;
      }
      setCertificate({
        id: json.data.id,
        certificateNo: json.data.certificateNo,
        issuedAt: json.data.issuedAt,
      });
      setStatusMsg(`Certificate issued: ${json.data.certificateNo}`);
    } catch {
      setStatusMsg("Network error issuing certificate.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row font-sans">
      {/* Left Sidebar: Course Curriculum */}
      <aside className="w-full lg:w-80 xl:w-96 bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-5 space-y-5 flex-shrink-0">
        <div className="space-y-2">
          <Link
            href={`/admin/${slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:underline"
          >
            <ArrowLeftIcon className="w-4 h-4" /> Back to Dashboard
          </Link>
          <h1 className="font-extrabold text-lg text-slate-900 dark:text-white leading-snug">
            {data.course.title}
          </h1>
          <p className="text-xs text-slate-500">Instructor: {data.course.instructor}</p>

          <div className="pt-2">
            <div className="flex justify-between text-xs font-bold mb-1">
              <span className="text-slate-500">Course Progress</span>
              <span className="text-purple-600 dark:text-purple-400">{overallProgress}%</span>
            </div>
            <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-purple-600 rounded-full transition-all" style={{ width: `${overallProgress}%` }} />
            </div>
          </div>
        </div>

        {/* Certificate Action */}
        {overallProgress >= 100 && (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
            {certificate ? (
              <>
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <CheckBadgeIcon className="w-4 h-4" />
                  Certificate Earned ({certificate.certificateNo})
                </p>
                <Link
                  href={`/admin/${slug}/certificates`}
                  className="inline-block text-xs font-bold text-amber-700 dark:text-amber-200 underline"
                >
                  View in Certificates Wallet &rarr;
                </Link>
              </>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleClaimCertificate}
                className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition"
              >
                Claim Completion Certificate
              </button>
            )}
          </div>
        )}

        {/* Modules & Lessons */}
        <div className="space-y-4">
          {data.course.modules.map((mod, mIdx) => (
            <div key={mod.id} className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Module {mIdx + 1}: {mod.title}
              </p>
              <div className="space-y-1">
                {mod.lessons.map((lesson) => {
                  const isActive = lesson.id === activeLessonId;
                  const isDone = (lessonProgress[lesson.id] ?? 0) >= 100;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => setActiveLessonId(lesson.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition ${
                        isActive
                          ? "bg-purple-600 text-white shadow-sm"
                          : "bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isDone ? (
                          <CheckCircleIcon className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-white" : "text-emerald-500"}`} />
                        ) : lesson.videoUrl ? (
                          <PlayCircleIcon className="w-4 h-4 flex-shrink-0 opacity-75" />
                        ) : (
                          <DocumentTextIcon className="w-4 h-4 flex-shrink-0 opacity-75" />
                        )}
                        <span className="truncate">{lesson.title}</span>
                      </span>
                      <span className="text-[10px] opacity-75 flex-shrink-0">{lesson.duration}m</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Main Lesson Stage */}
      <main className="flex-1 p-6 md:p-10 space-y-6 max-w-4xl">
        {statusMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}

        {!activeLesson ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center">
            <p className="font-bold text-slate-700 dark:text-slate-200">No lessons published in this course yet.</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                {activeLesson.moduleTitle}
              </p>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">{activeLesson.title}</h2>
              {activeLesson.description && (
                <p className="text-sm text-slate-500 dark:text-slate-400">{activeLesson.description}</p>
              )}
            </div>

            {activeLesson.videoUrl && (
              <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-800">
                <video src={activeLesson.videoUrl} controls className="w-full h-full object-contain" />
              </div>
            )}

            <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
              {activeLesson.content || "Review the lesson video and attached materials below, then mark this lesson complete."}
            </div>

            {/* Navigation & Completion Controls */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={!prevLesson}
                onClick={() => prevLesson && setActiveLessonId(prevLesson.id)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <ArrowLeftIcon className="w-4 h-4" /> Previous
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleMarkComplete}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 shadow"
              >
                <CheckCircleIcon className="w-4 h-4" />
                {(lessonProgress[activeLesson.id] ?? 0) >= 100
                  ? nextLesson
                    ? "Completed — Next Lesson"
                    : "Completed"
                  : saving
                  ? "Saving..."
                  : "Mark Complete & Continue"}
                {nextLesson && <ArrowRightIcon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* Materials & Assignments */}
        {(data.course.materials.length > 0 || data.course.assignments.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {data.course.materials.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <ArrowDownTrayIcon className="w-4 h-4 text-indigo-600" />
                  Downloadable Resources
                </h3>
                <div className="space-y-2">
                  {data.course.materials.map((m) => (
                    <a
                      key={m.id}
                      href={m.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      {m.title} ({m.type})
                    </a>
                  ))}
                </div>
              </div>
            )}

            {data.course.assignments.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <ClipboardDocumentListIcon className="w-4 h-4 text-purple-600" />
                  Course Assignments
                </h3>
                <div className="space-y-2">
                  {data.course.assignments.map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{a.title}</p>
                      <p className="text-[11px] text-slate-500">
                        Due {new Date(a.dueDate).toLocaleDateString()} &bull; Max {a.maxGrade} pts
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
