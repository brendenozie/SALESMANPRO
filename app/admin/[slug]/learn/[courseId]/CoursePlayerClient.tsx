"use client";

import React, { useState, useMemo, useEffect } from "react";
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
  SparklesIcon,
  ChatBubbleLeftRightIcon,
  LockClosedIcon,
} from "@heroicons/react/24/outline";
import ActivityRenderer from "@/components/learning/ActivityRenderer";
import { buildDefaultLessonActivities } from "@/lib/learning-engine/activityEngine";
import { hasDeadline } from "@/lib/lms/assessments";
import { LessonVideo, LessonText } from "@/components/site/courses/LessonMedia";

interface LessonItem {
  id: string;
  title: string;
  description: string;
  content: string;
  videoUrl: string;
  duration: number;
  order: number;
  isFreePreview: boolean;
  isLocked?: boolean;
  dripDays?: number;
  dripUnlockAt?: string | null;
  progressPercentage: number;
  activities?: any[];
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
  /** Set on the academy's website, where learners have their account. The admin leaves it out. */
  homeHref?: string;
  certificatesHref?: string;
  courseHref?: string;
  data: {
    isStaff?: boolean;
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
        type?: string;
        submission?: { grade: number | null; graded: boolean; feedback: string; submittedAt: string; text: string; link: string } | null;
        questions?: Array<{
          id: string;
          questionText: string;
          questionType: string;
          options: string[];
          points: number;
        }>;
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
  homeHref = `/admin/${slug}`,
  certificatesHref = `/admin/${slug}/certificates`,
  courseHref,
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
  const [status, setStatus] = useState<{ text: string; bad: boolean } | null>(null);
  const setStatusMsg = (text: string | null, bad = false) => setStatus(text ? { text, bad } : null);
  const statusMsg = status?.text;
  const [written, setWritten] = useState<Record<string, { text: string; link: string }>>({});
  const [handedIn, setHandedIn] = useState<Record<string, boolean>>({});
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [qaPosts, setQaPosts] = useState<Array<{ id: string; content: string; authorName: string; authorRole: string; createdAt: string }>>([]);
  const [qaInput, setQaInput] = useState("");
  const [qaPosting, setQaPosting] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, Record<string, string>>>({});
  const [quizResults, setQuizResults] = useState<Record<string, { scorePercent: number; passed: boolean; message: string }>>({});
  const [submittingQuizId, setSubmittingQuizId] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Array<{ id: string; rating: number; comment: string; reviewerName: string; createdAt: string }>>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  useEffect(() => {
    fetch(`/api/lms/reviews?companyId=${encodeURIComponent(companyId)}&courseId=${encodeURIComponent(data.course.id)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data)) setReviews(j.data);
      })
      .catch(() => {});
  }, [companyId, data.course.id]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewSubmitting(true);
    try {
      const res = await fetch("/api/lms/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: data.course.id,
          rating: reviewRating,
          comment: reviewComment.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        // One review each: a second one replaces the first.
        setReviews((prev) => [
          {
            id: json.data?.id || String(Date.now()),
            rating: reviewRating,
            comment: reviewComment.trim(),
            reviewerName: recipientName,
            createdAt: new Date().toISOString(),
          },
          ...prev.filter((r) => r.id !== json.data?.id),
        ]);
        setReviewComment("");
        setStatusMsg(json.message || "Thank you! Your course review has been submitted.");
      } else setStatusMsg(json.message || "Your review could not be saved.", true);
    } catch {
      setStatusMsg("Your review could not be saved. Check your connection.", true);
    } finally {
      setReviewSubmitting(false);
    }
  };

  const showCertificate = (c: any) => c?.id && setCertificate({ id: c.id, certificateNo: c.certificateNo, issuedAt: c.issuedAt });

  const handleQuizSubmit = async (assignmentId: string) => {
    setSubmittingQuizId(assignmentId);
    try {
      const res = await fetch("/api/lms/quizzes/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: data.course.id,
          assignmentId,
          answers: quizAnswers[assignmentId] || {},
          ...(written[assignmentId] || {}),
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setStatusMsg(json.message || "Your work could not be handed in.", true);
      } else if (json.data?.awaitingMarking) {
        setHandedIn((prev) => ({ ...prev, [assignmentId]: true }));
        setStatusMsg(json.message);
      } else if (json.data) {
        showCertificate(json.data.certificate);
        setQuizResults((prev) => ({
          ...prev,
          [assignmentId]: {
            scorePercent: json.data.scorePercent,
            passed: json.data.passed,
            message: json.message || (json.data.passed ? "Passed!" : "Retry available"),
          },
        }));
      }
    } catch {
      setStatusMsg("Your work could not be handed in. Check your connection and try again.", true);
    } finally {
      setSubmittingQuizId(null);
    }
  };

  useEffect(() => {
    fetch(`/api/lms/discussions?companyId=${encodeURIComponent(companyId)}&courseId=${encodeURIComponent(data.course.id)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data)) setQaPosts(j.data);
      })
      .catch(() => {});
  }, [companyId, data.course.id]);

  const handleAskAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuestion.trim()) return;
    setAiLoading(true);
    try {
      const res = await fetch("/api/lms/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "LEARNER_ASK",
          courseId: data.course.id,
          lessonId: activeLesson?.id,
          question: aiQuestion.trim(),
        }),
      });
      const json = await res.json();
      setAiAnswer(json.success ? json.data?.answer : json.message || "Unable to get AI response.");
    } catch {
      setAiAnswer("Network error reaching AI Course Tutor.");
    } finally {
      setAiLoading(false);
    }
  };

  const handlePostQA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaInput.trim()) return;
    setQaPosting(true);
    try {
      const res = await fetch("/api/lms/discussions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: data.course.id,
          content: qaInput.trim(),
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setQaPosts((prev) => [json.data, ...prev]);
        setQaInput("");
      } else setStatusMsg(json.message || "Your question could not be posted.", true);
    } catch {
      setStatusMsg("Your question could not be posted. Check your connection.", true);
    } finally {
      setQaPosting(false);
    }
  };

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
        setStatusMsg(json.message || "Could not record progress.", true);
        return;
      }
      setLessonProgress((prev) => ({ ...prev, [activeLesson.id]: 100 }));
      setOverallProgress(json.data?.overallProgress ?? overallProgress);
      showCertificate(json.data?.certificate);
      setStatusMsg(json.data?.certificate ? "You finished the course. Your certificate is ready." : json.data?.unpassedQuizzes?.length ? json.message : "Lesson marked as complete!");
      if (nextLesson) {
        setActiveLessonId(nextLesson.id);
      }
    } catch {
      setStatusMsg("Your progress could not be saved. Check your connection and try again.", true);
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
        setStatusMsg(json.message || "Complete all lessons before claiming your certificate.", true);
        return;
      }
      setCertificate({
        id: json.data.id,
        certificateNo: json.data.certificateNo,
        issuedAt: json.data.issuedAt,
      });
      setStatusMsg(`Certificate issued: ${json.data.certificateNo}`);
    } catch {
      setStatusMsg("Network error issuing certificate.", true);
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
            href={homeHref}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:underline"
          >
            <ArrowLeftIcon className="w-4 h-4" /> {courseHref ? "My Courses" : "Back to Dashboard"}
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
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={`/api/documents/CERTIFICATE/${certificate.id}/pdf?download=true&companyId=${encodeURIComponent(companyId)}`}
                    download={`${certificate.certificateNo}.pdf`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 underline"
                  >
                    <ArrowDownTrayIcon className="w-3.5 h-3.5" /> Download PDF
                  </a>
                  <Link
                    href={certificatesHref}
                    className="inline-block text-xs font-bold text-amber-700 dark:text-amber-200 underline"
                  >
                    Certificates Wallet &rarr;
                  </Link>
                </div>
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
                        {lesson.isLocked ? (
                          <LockClosedIcon className="w-4 h-4 flex-shrink-0 text-amber-500" />
                        ) : isDone ? (
                          <CheckCircleIcon className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-white" : "text-emerald-500"}`} />
                        ) : lesson.videoUrl ? (
                          <PlayCircleIcon className="w-4 h-4 flex-shrink-0 opacity-75" />
                        ) : (
                          <DocumentTextIcon className="w-4 h-4 flex-shrink-0 opacity-75" />
                        )}
                        <span className="truncate">{lesson.title}</span>
                      </span>
                      <span className="text-[10px] opacity-75 flex-shrink-0">
                        {lesson.isLocked && lesson.dripDays ? `Day ${lesson.dripDays}` : `${lesson.duration}m`}
                      </span>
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
          <div role={status?.bad ? "alert" : "status"} className={`p-3.5 rounded-xl border text-xs font-semibold ${status?.bad ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300" : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"}`}>
            {statusMsg}
          </div>
        )}

        {!activeLesson ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center">
            <p className="font-bold text-slate-700 dark:text-slate-200">No lessons published in this course yet.</p>
          </div>
        ) : activeLesson.isLocked ? (
          <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 rounded-3xl p-10 text-center space-y-3">
            <LockClosedIcon className="w-10 h-10 mx-auto text-amber-500" />
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{activeLesson.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {activeLesson.dripUnlockAt
                ? `This lesson is scheduled under drip release and unlocks on ${new Date(activeLesson.dripUnlockAt).toLocaleDateString()}.`
                : activeLesson.dripDays
                ? `This lesson unlocks ${activeLesson.dripDays} day(s) after your course enrolment.`
                : "Enrol in this course to unlock this lesson."}
            </p>
            {courseHref && !activeLesson.dripDays && !data.enrollment && (
              <Link href={courseHref} className="inline-block px-5 py-2.5 rounded-xl bg-purple-600 text-white text-xs font-bold">See the course and enrol</Link>
            )}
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

            {activeLesson.videoUrl && <LessonVideo key={activeLesson.id} src={activeLesson.videoUrl} title={activeLesson.title} />}

            <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
              <LessonText text={activeLesson.content || (activeLesson.videoUrl ? "" : "Review the attached materials below, then mark this lesson complete.")} />
            </div>

            {/* Interactive Practice & Concept Check */}
            <div className="space-y-4 pt-2">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Interactive Practice &amp; Reflection
              </h3>
              {(Array.isArray(activeLesson.activities) && activeLesson.activities.length > 0
                ? activeLesson.activities
                : buildDefaultLessonActivities({
                    id: activeLesson.id,
                    title: activeLesson.title,
                    description: activeLesson.description,
                  })
              ).map((act) => (
                <ActivityRenderer
                  key={act.id}
                  activity={act}
                  onComplete={async (evalRes, response) => {
                    try {
                      const res = await fetch("/api/learning/activity/submit", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          companyId,
                          contextType: "ONLINE_COURSE",
                          activity: act,
                          response,
                        }),
                      });
                      const json = await res.json();
                      if (json.success && json.data?.newlyEarnedBadges?.length > 0) {
                        setStatusMsg(
                          `Badge unlocked: ${json.data.newlyEarnedBadges.join(", ")}! (+${evalRes.earnedPoints} XP)`
                        );
                      }
                    } catch {}
                  }}
                />
              ))}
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
                <div className="space-y-3">
                  {data.course.assignments.map((a) => {
                    const qList = a.questions || [];
                    const qRes = quizResults[a.id];
                    return (
                      <div key={a.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 dark:text-white">{a.title}</p>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                            {a.type || "ASSIGNMENT"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {hasDeadline(a.dueDate) ? `Due ${new Date(a.dueDate).toLocaleDateString()}` : "No deadline"} &bull; Max {a.maxGrade} pts
                        </p>
                        {a.description && <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">{a.description}</p>}
                        {a.submission && !handedIn[a.id] && !quizResults[a.id] && (
                          <div className="rounded-lg bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-700 dark:text-slate-200">
                            <p className="font-bold">{a.submission.graded ? `Your mark: ${a.submission.grade} of ${a.maxGrade}` : "Handed in. Waiting for your instructor."}</p>
                            {a.submission.graded && a.submission.feedback && <p className="mt-1 whitespace-pre-line">{a.submission.feedback}</p>}
                          </div>
                        )}
                        {handedIn[a.id] && <p className="text-xs font-bold text-emerald-600">Handed in. Waiting for your instructor.</p>}
                        {qList.length === 0 && (
                          <form className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700" onSubmit={(e) => { e.preventDefault(); handleQuizSubmit(a.id); }}>
                            <textarea aria-label={`Your answer to ${a.title}`} rows={4} value={written[a.id]?.text ?? a.submission?.text ?? ""} onChange={(e) => setWritten((p) => ({ ...p, [a.id]: { link: p[a.id]?.link ?? a.submission?.link ?? "", text: e.target.value } }))} placeholder="Write your answer..." className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
                            <input aria-label="Link to your work" type="url" value={written[a.id]?.link ?? a.submission?.link ?? ""} onChange={(e) => setWritten((p) => ({ ...p, [a.id]: { text: p[a.id]?.text ?? a.submission?.text ?? "", link: e.target.value } }))} placeholder="Link to your work (optional)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
                            <button type="submit" disabled={submittingQuizId === a.id || !written[a.id]} className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold disabled:opacity-50">{submittingQuizId === a.id ? "Sending..." : a.submission ? "Hand In Again" : "Hand In"}</button>
                          </form>
                        )}

                        {qList.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                            {qList.map((q, qIdx) => (
                              <div key={q.id} className="space-y-1">
                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                  {qIdx + 1}. {q.questionText}
                                </p>
                                {q.options.length > 0 ? (
                                  <div className="space-y-1">
                                    {q.options.map((opt) => (
                                      <label key={opt} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                                        <input
                                          type="radio"
                                          name={`quiz-${a.id}-${q.id}`}
                                          value={opt}
                                          checked={(quizAnswers[a.id]?.[q.id] || "") === opt}
                                          onChange={() =>
                                            setQuizAnswers((prev) => ({
                                              ...prev,
                                              [a.id]: { ...(prev[a.id] || {}), [q.id]: opt },
                                            }))
                                          }
                                        />
                                        <span>{opt}</span>
                                      </label>
                                    ))}
                                  </div>
                                ) : (
                                  <input
                                    type="text"
                                    value={quizAnswers[a.id]?.[q.id] || ""}
                                    onChange={(e) =>
                                      setQuizAnswers((prev) => ({
                                        ...prev,
                                        [a.id]: { ...(prev[a.id] || {}), [q.id]: e.target.value },
                                      }))
                                    }
                                    placeholder="Your answer..."
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                                  />
                                )}
                              </div>
                            ))}

                            <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                disabled={submittingQuizId === a.id}
                                onClick={() => handleQuizSubmit(a.id)}
                                className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold disabled:opacity-50"
                              >
                                {submittingQuizId === a.id ? "Grading..." : "Submit Quiz"}
                              </button>
                              {qRes && (
                                <span className={`text-xs font-bold ${qRes.passed ? "text-emerald-600" : "text-amber-600"}`}>
                                  {qRes.scorePercent}% — {qRes.message}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
        {/* AI Course Tutor & Course Q&A */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <SparklesIcon className="w-4 h-4 text-purple-600" />
              AI Course Tutor
            </h3>
            <form onSubmit={handleAskAI} className="flex gap-2">
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Ask a question about this lesson..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {aiLoading ? "..." : "Ask"}
              </button>
            </form>
            {aiAnswer && (
              <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line">
                {aiAnswer}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <ChatBubbleLeftRightIcon className="w-4 h-4 text-indigo-600" />
              Course Q&amp;A ({qaPosts.length})
            </h3>
            <form onSubmit={handlePostQA} className="flex gap-2">
              <input
                type="text"
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                placeholder="Post a question for the instructor & peers..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <button
                type="submit"
                disabled={qaPosting}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {qaPosting ? "..." : "Post"}
              </button>
            </form>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {qaPosts.length === 0 ? (
                <p className="text-xs text-slate-400">No questions yet. Start the discussion!</p>
              ) : (
                qaPosts.map((p) => (
                  <div key={p.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400 font-bold">
                      <span>{p.authorName}</span>
                      <span>{new Date(p.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200">{p.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Course Reviews */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
            Course Reviews ({reviews.length})
          </h3>
          <form onSubmit={handleSubmitReview} className="flex flex-wrap items-center gap-2">
            <select
              value={reviewRating}
              onChange={(e) => setReviewRating(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n} Stars</option>
              ))}
            </select>
            <input
              type="text"
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share your feedback on this course..."
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <button
              type="submit"
              disabled={reviewSubmitting}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold disabled:opacity-50"
            >
              {reviewSubmitting ? "Submitting..." : "Submit Review"}
            </button>
          </form>
          {reviews.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2">
              {reviews.slice(0, 4).map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-slate-700 dark:text-slate-200">
                    <span>{r.reviewerName}</span>
                    <span className="text-amber-500">{r.rating}/5 ★</span>
                  </div>
                  {r.comment && <p className="text-slate-600 dark:text-slate-300">{r.comment}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
