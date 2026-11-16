"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BookOpenIcon,
  ArrowTopRightOnSquareIcon,
  SparklesIcon,
  PlayCircleIcon,
  ArrowLeftIcon,
  AcademicCapIcon,
} from "@heroicons/react/24/outline";
import ActivityRenderer from "@/components/learning/ActivityRenderer";
import { buildDefaultLessonActivities, LearningActivityDefinition } from "@/lib/learning-engine/activityEngine";
import LearningEmptyState from "@/components/learning/LearningEmptyState";

export interface TeacherLessonResourceItem {
  id: string;
  title: string;
  description: string | null;
  content: string | null;
  videoUrl: string | null;
  objectives: string[];
  courseId: string;
  courseTitle: string;
  moduleTitle: string;
  activities?: LearningActivityDefinition[];
}

export interface CourseMaterialResourceItem {
  id: string;
  title: string;
  description: string | null;
  type: string;
  fileUrl: string | null;
  linkUrl: string | null;
  courseTitle: string;
}

interface StudentResourcesClientProps {
  slug: string;
  companyId: string;
  schoolName: string;
  studentId?: string;
  gradeLevel?: string;
  lessons: TeacherLessonResourceItem[];
  materials: CourseMaterialResourceItem[];
}

export default function StudentResourcesClient({
  slug,
  companyId,
  schoolName,
  studentId,
  gradeLevel = "Grade 5",
  lessons,
  materials,
}: StudentResourcesClientProps) {
  const [selectedLesson, setSelectedLesson] = useState<TeacherLessonResourceItem | null>(
    lessons[0] || null
  );
  const [generatingNotes, setGeneratingNotes] = useState(false);
  const [aiStudyNotes, setAiStudyNotes] = useState<any | null>(null);
  const [xpBanner, setXpBanner] = useState<string | null>(null);

  const handleGenerateStudyNotes = async (lesson: TeacherLessonResourceItem) => {
    setGeneratingNotes(true);
    setAiStudyNotes(null);
    try {
      const res = await fetch(`/api/school/${slug}/student-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "GENERATE_TOPIC_NOTES",
          companyId,
          studentId,
          courseId: lesson.courseId,
          lessonId: lesson.id,
          subject: lesson.courseTitle,
          topic: lesson.title,
          gradeLevel,
        }),
      });
      const json = await res.json();
      if (json.success && json.studentNotes) {
        setAiStudyNotes(json.studentNotes);
      }
    } finally {
      setGeneratingNotes(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <Link
              href={`/admin/${slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mb-2"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              Back to Learning Home
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpenIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
              Interactive Lessons &amp; Teacher Resources
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{schoolName}</p>
          </div>
          <Link
            href={`/admin/${slug}?tab=coach`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition self-start sm:self-auto"
          >
            <SparklesIcon className="w-4 h-4" />
            Open AI Study Coach
          </Link>
        </header>

        {xpBanner && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-bold text-emerald-800 dark:text-emerald-200">
            {xpBanner}
          </div>
        )}

        {/* Section 1: Interactive Teacher Lessons */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <AcademicCapIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Teacher Lessons &amp; Interactive Practice ({lessons.length})
          </h2>

          {lessons.length === 0 ? (
            <LearningEmptyState
              title="No teacher lessons published yet"
              description="As your teachers publish subject modules and lessons, you can study them interactively with flashcards, quizzes, and AI study notes right here."
              ctaLabel="Practice with AI Study Coach"
              ctaHref={`/admin/${slug}?tab=coach`}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Lesson Selector List */}
              <div className="lg:col-span-4 space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                {lessons.map((l) => {
                  const active = selectedLesson?.id === l.id;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        setSelectedLesson(l);
                        setAiStudyNotes(null);
                      }}
                      className={`w-full text-left rounded-2xl border p-4 transition ${
                        active
                          ? "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 dark:border-indigo-500"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        {l.courseTitle} &bull; {l.moduleTitle}
                      </span>
                      <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 line-clamp-1">
                        {l.title}
                      </p>
                      {l.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {l.description}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active Lesson Interactive Stage */}
              <div className="lg:col-span-8">
                {selectedLesson && (
                  <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {selectedLesson.courseTitle} &bull; {selectedLesson.moduleTitle}
                        </span>
                        <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                          {selectedLesson.title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        disabled={generatingNotes}
                        onClick={() => handleGenerateStudyNotes(selectedLesson)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition shrink-0"
                      >
                        <SparklesIcon className="w-4 h-4" />
                        {generatingNotes ? "Building Study Guide..." : "Generate AI Study Guide & Quiz"}
                      </button>
                    </div>

                    {selectedLesson.videoUrl && (
                      <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-800">
                        <video
                          src={selectedLesson.videoUrl}
                          controls
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}

                    {selectedLesson.content && (
                      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                        {selectedLesson.content}
                      </div>
                    )}

                    {/* AI Generated Study Notes */}
                    {aiStudyNotes && (
                      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-5 space-y-3">
                        <h4 className="text-sm font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                          <SparklesIcon className="w-4 h-4" />
                          {aiStudyNotes.title || "Interactive Study Summary"}
                        </h4>
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          {aiStudyNotes.summary}
                        </p>
                        {Array.isArray(aiStudyNotes.keyPoints) && aiStudyNotes.keyPoints.length > 0 && (
                          <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                            {aiStudyNotes.keyPoints.map((kp: string, idx: number) => (
                              <li key={idx}>{kp}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    {/* Interactive Activities (Teacher-Authored or Auto-Generated) */}
                    <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        Interactive Practice Activities
                      </h4>
                      {(selectedLesson.activities && selectedLesson.activities.length > 0
                        ? selectedLesson.activities
                        : buildDefaultLessonActivities({
                            id: selectedLesson.id,
                            title: selectedLesson.title,
                            objectives: selectedLesson.objectives,
                            description: selectedLesson.description,
                          })
                      ).map((act) => (
                        <ActivityRenderer
                          key={act.id}
                          activity={act}
                          onComplete={async (evalRes, response) => {
                            try {
                              await fetch("/api/learning/activity/submit", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  companyId,
                                  contextType: "SCHOOL",
                                  activity: act,
                                  response,
                                }),
                              });
                              if (evalRes.passed) {
                                setXpBanner(
                                  `Completed "${act.title}" (+${evalRes.earnedPoints} XP recorded to your mastery profile!)`
                                );
                              }
                            } catch {}
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Section 2: Downloadable & External Materials */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <PlayCircleIcon className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            Handouts, Files &amp; Reference Links ({materials.length})
          </h2>

          {materials.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No downloadable attachments uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {materials.map((m) => {
                const targetUrl = m.fileUrl || m.linkUrl;
                return (
                  <div
                    key={m.id}
                    className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3 shadow-sm"
                  >
                    <div className="space-y-1.5">
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                        {m.courseTitle} &bull; {m.type}
                      </span>
                      <h3 className="font-bold text-slate-900 dark:text-white text-sm">{m.title}</h3>
                      {m.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {m.description}
                        </p>
                      )}
                    </div>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      {targetUrl ? (
                        <a
                          href={targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Open Resource <ArrowTopRightOnSquareIcon className="w-4 h-4" />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">Reference Note</span>
                      )}
                      <Link
                        href={`/admin/${slug}?tab=coach&subject=${encodeURIComponent(m.courseTitle)}`}
                        className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                      >
                        Practice with AI →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
