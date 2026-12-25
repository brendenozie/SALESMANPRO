"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AcademicCapIcon,
  CalendarDaysIcon,
  ClockIcon,
  CheckCircleIcon,
  ArrowLeftIcon,
  SparklesIcon,
  PlayCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import LearningEmptyState from "@/components/learning/LearningEmptyState";
import LearningProgressRing from "@/components/learning/LearningProgressRing";
import ActivityRenderer from "@/components/learning/ActivityRenderer";

export interface ExamQuestionItem {
  id: string;
  questionText: string;
  questionType: string;
  options: string[];
  correctAnswer?: string;
  points: number;
}

export interface RealStudentExamItem {
  id: string;
  title: string;
  courseId?: string | null;
  subject: string;
  category: string;
  examDate: string;
  durationMinutes: number;
  maxScore: number;
  isOnline: boolean;
  status: "Upcoming" | "Submitted" | "Graded" | "Completed";
  score: number | null;
  feedback: string | null;
  questions?: ExamQuestionItem[];
}

interface StudentExamsPageProps {
  slug: string;
  companyId?: string;
  studentId?: string;
  studentName: string;
  gradeLevel: string;
  exams: RealStudentExamItem[];
}

function buildWarmupQuestions(exam: RealStudentExamItem): ExamQuestionItem[] {
  if (exam.questions && exam.questions.length > 0) return exam.questions;
  return [
    {
      id: `${exam.id}-w1`,
      questionText: `In ${exam.subject} (${exam.title}), what is the best first step when solving a multi-step problem?`,
      questionType: "MULTIPLE_CHOICE",
      options: [
        "Identify the key given information and what the question is asking",
        "Skip reading the instructions and guess",
        "Leave the working blank",
        "Change the question numbers",
      ],
      correctAnswer: "Identify the key given information and what the question is asking",
      points: 10,
    },
    {
      id: `${exam.id}-w2`,
      questionText: `How do you verify your answer in ${exam.subject} before submitting?`,
      questionType: "MULTIPLE_CHOICE",
      options: [
        "Substitute or check each step against the core rule/concept",
        "Never review your work",
        "Erase the units",
        "Pick an option at random",
      ],
      correctAnswer: "Substitute or check each step against the core rule/concept",
      points: 10,
    },
  ];
}

export default function StudentExamsPage({
  slug,
  companyId,
  studentId,
  studentName,
  gradeLevel,
  exams: initialExams,
}: StudentExamsPageProps) {
  const [exams, setExams] = useState<RealStudentExamItem[]>(initialExams);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  // Interactive Exam / Warm-Up Runner state
  const [activeExam, setActiveExam] = useState<RealStudentExamItem | null>(null);
  const [activeStep, setActiveStep] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [examResult, setExamResult] = useState<{
    percentage: number;
    cbcRating?: { code: string; label: string };
    xpEarned?: number;
    results?: Array<{
      questionText: string;
      studentAnswer: string;
      correctAnswer: string;
      isCorrect: boolean;
      explanation: string;
    }>;
  } | null>(null);

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      const matchesStatus = filterStatus === "ALL" || ex.status === filterStatus;
      const matchesSearch =
        !search.trim() ||
        ex.title.toLowerCase().includes(search.toLowerCase()) ||
        ex.subject.toLowerCase().includes(search.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [exams, filterStatus, search]);

  const upcomingCount = exams.filter((e) => e.status === "Upcoming").length;
  const gradedCount = exams.filter((e) => e.status === "Graded").length;

  const startExamSession = (ex: RealStudentExamItem) => {
    setSubmitError(null);
    setNotice(null);
    setActiveExam(ex);
    setActiveStep(0);
    setAnswers({});
    setExamResult(null);
  };

  const handleSubmitInteractiveExam = async () => {
    if (!activeExam) return;
    const questions = buildWarmupQuestions(activeExam);
    const isRealOnlineExam = Boolean(activeExam.isOnline && activeExam.questions && activeExam.questions.length > 0);

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`/api/school/${slug}/student-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "COMPLETE_ASSESSMENT",
          companyId,
          studentId,
          assessmentType: isRealOnlineExam ? "ONLINE_EXAM" : "LESSON_TOPIC_QUIZ",
          examId: isRealOnlineExam ? activeExam.id : undefined,
          courseId: activeExam.courseId || undefined,
          subject: activeExam.subject,
          topic: activeExam.title,
          questions,
          studentAnswers: answers,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setSubmitError(json.error || "Your answers could not be saved. Please try again.");
      } else if (json.needsTeacherReview) {
        setExams((prev) => prev.map((e) => (e.id === activeExam.id ? { ...e, status: "Submitted" } : e)));
        setActiveExam(null);
        setNotice("Your exam was submitted. Your teacher will mark the written answers.");
      } else {
        setExamResult({
          percentage: json.percentage ?? 0,
          cbcRating: json.cbcRating,
          xpEarned: json.xpEarned,
          results: json.results,
        });
        if (isRealOnlineExam) {
          setExams((prev) =>
            prev.map((e) =>
              e.id === activeExam.id
                ? { ...e, status: "Graded", score: Math.round((json.percentage / 100) * e.maxScore * 100) / 100 }
                : e
            )
          );
        }
      }
    } catch {
      setSubmitError("Your answers could not be sent. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeQuestions = activeExam ? buildWarmupQuestions(activeExam) : [];
  const currentQ = activeQuestions[activeStep];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 space-y-6 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href={`/admin/${slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mb-2"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              Back to Learning Home
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Examinations &amp; Interactive Assessments
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {studentName} &bull; {gradeLevel}
            </p>
          </div>

          <Link
            href={`/admin/${slug}?tab=coach`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition self-start sm:self-auto"
          >
            <SparklesIcon className="w-4 h-4" />
            Revise with AI Study Coach
          </Link>
        </div>

        {notice && (
          <p role="status" className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{notice}</p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Exams</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{exams.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Upcoming</p>
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">{upcomingCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Graded Results</p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{gradedCount}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex flex-wrap gap-2">
            {["ALL", "Upcoming", "Submitted", "Graded", "Completed"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${filterStatus === st
                    ? "bg-indigo-600 text-white"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
              >
                {st === "ALL" ? "All" : st}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by exam or subject..."
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {filteredExams.length === 0 ? (
          <LearningEmptyState
            title="No examinations match this view"
            description="Your scheduled exams and assessment results will appear here once published by your teachers."
            ctaLabel="Open AI Study Coach"
            ctaHref={`/admin/${slug}?tab=coach`}
            icon={<AcademicCapIcon className="w-5 h-5" />}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredExams.map((ex) => {
              const formattedDate = new Date(ex.examDate).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
              });
              const statusBadge =
                ex.status === "Graded"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : ex.status === "Upcoming"
                    ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                    : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300";

              const hasQuestions = Boolean(ex.questions && ex.questions.length > 0);

              return (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {ex.subject} &bull; {ex.category}
                        </span>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                          {ex.title}
                        </h2>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusBadge}`}>
                        {ex.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDaysIcon className="w-4 h-4" />
                        {formattedDate}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="w-4 h-4" />
                        {ex.durationMinutes} mins
                      </span>
                      {ex.score !== null && (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircleIcon className="w-4 h-4" />
                          Score: {ex.score} / {ex.maxScore}
                        </span>
                      )}
                    </div>

                    {ex.feedback && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3">
                        <span className="font-semibold">Teacher Feedback:</span> {ex.feedback}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => startExamSession(ex)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
                    >
                      <PlayCircleIcon className="w-4 h-4" />
                      {ex.isOnline && hasQuestions && ex.status === "Upcoming"
                        ? `Start Online Exam (${ex.questions?.length} Qs)`
                        : "Take Interactive Warm-Up Quiz"}
                    </button>

                    <Link
                      href={`/admin/${slug}?tab=coach&subject=${encodeURIComponent(ex.subject)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <SparklesIcon className="w-3.5 h-3.5" />
                      AI Coach Revision
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Exam / Warm-Up Runner Modal */}
      {activeExam && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-2xl p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {activeExam.subject} &bull; {activeExam.isOnline && activeExam.questions?.length ? "Official Online Exam" : "Interactive Warm-Up Quiz"}
                </span>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {activeExam.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveExam(null)}
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {examResult ? (
              <div className="space-y-5">
                <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-5 flex items-center justify-between gap-4">
                  <LearningProgressRing
                    value={examResult.percentage}
                    size={76}
                    strokeWidth={7}
                    accentColor="emerald"
                    label={`Score: ${examResult.percentage}%`}
                    sublabel={
                      examResult.cbcRating
                        ? `CBC Rating: ${examResult.cbcRating.code} (${examResult.cbcRating.label})`
                        : "Assessment Completed"
                    }
                  />
                  <div className="text-right">
                    <span className="px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                      +{examResult.xpEarned || 30} XP
                    </span>
                  </div>
                </div>

                {examResult.results && examResult.results.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Question Breakdown &amp; Explanations
                    </h3>
                    {examResult.results.map((r, i) => (
                      <div
                        key={i}
                        className={`rounded-xl border p-3.5 text-xs space-y-1 ${r.isCorrect
                            ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20"
                            : "border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20"
                          }`}
                      >
                        <p className="font-bold text-slate-900 dark:text-white">
                          Q{i + 1}: {r.questionText}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300">
                          Your answer: <strong>{r.studentAnswer || "None"}</strong> &bull; Correct: <strong>{r.correctAnswer}</strong>
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">{r.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveExam(null)}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : currentQ ? (
              <div className="space-y-5">
                {/* Step Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-slate-500">
                    <span>
                      Question {activeStep + 1} of {activeQuestions.length}
                    </span>
                    <span>{currentQ.points} pts</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all"
                      style={{ width: `${Math.round(((activeStep + 1) / activeQuestions.length) * 100)}%` }}
                    />
                  </div>
                </div>

                <p className="text-base font-bold text-slate-900 dark:text-white">
                  {currentQ.questionText}
                </p>

                {currentQ.options && currentQ.options.length > 0 && activeExam.isOnline && activeExam.questions?.length ? (
                  /* A real exam keeps the answer and says nothing about it. The practice player marks each question at once. */
                  <div className="space-y-2" role="radiogroup" aria-label={currentQ.questionText}>
                    {currentQ.options.map((option) => {
                      const chosen = answers[currentQ.id] === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          role="radio"
                          aria-checked={chosen}
                          onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: option }))}
                          className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition ${
                            chosen
                              ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-100"
                              : "border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-indigo-400"
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                ) : currentQ.options && currentQ.options.length > 0 ? (
                  <ActivityRenderer
                    key={currentQ.id}
                    activity={{
                      id: `${activeExam.id}-${currentQ.id}`,
                      title: `Question ${activeStep + 1}`,
                      topic: activeExam.subject,
                      type: "MULTIPLE_CHOICE",
                      points: currentQ.points,
                      payload: {
                        question: currentQ.questionText,
                        options: currentQ.options,
                        correctIndex: currentQ.correctAnswer
                          ? Math.max(0, currentQ.options.indexOf(currentQ.correctAnswer))
                          : 0,
                        explanation: "Answer saved for your exam submission.",
                      },
                    }}
                    initialResponse={
                      answers[currentQ.id] && currentQ.options.includes(answers[currentQ.id])
                        ? { selectedIndex: currentQ.options.indexOf(answers[currentQ.id]) }
                        : undefined
                    }
                    onComplete={(_res, resp) => {
                      const chosen =
                        typeof resp?.selectedIndex === "number"
                          ? currentQ.options[resp.selectedIndex]
                          : "";
                      if (chosen) {
                        setAnswers((prev) => ({ ...prev, [currentQ.id]: chosen }));
                      }
                    }}
                  />
                ) : (
                  <input
                    type="text"
                    value={answers[currentQ.id] || ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))
                    }
                    placeholder="Type your answer..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                )}

                {submitError && (
                  <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{submitError}</p>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={activeStep === 0}
                    onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 disabled:opacity-40 text-xs font-semibold"
                  >
                    Previous
                  </button>

                  {activeStep < activeQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setActiveStep((s) => s + 1)}
                      className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                    >
                      Next Question →
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSubmitInteractiveExam}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                    >
                      {submitting ? "Grading..." : "Submit & Check Results"}
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
