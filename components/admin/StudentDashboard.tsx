"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AcademicCapIcon,
  ClipboardDocumentListIcon,
  CalendarDaysIcon,
  MegaphoneIcon,
  BookOpenIcon,
  ClockIcon,
  ChatBubbleLeftEllipsisIcon,
  TrophyIcon,
  ArrowRightIcon,
  PlayCircleIcon,
  SparklesIcon,
  HomeIcon,
} from "@heroicons/react/24/outline";
import LearningCompanionCard from "@/components/learning/LearningCompanionCard";
import LearningProgressRing from "@/components/learning/LearningProgressRing";
import SubjectJourneyCard from "@/components/learning/SubjectJourneyCard";
import LearningEmptyState from "@/components/learning/LearningEmptyState";
import AdaptiveMasteryPanel from "@/components/learning/AdaptiveMasteryPanel";
import CollaborationPanel from "@/components/learning/CollaborationPanel";
import StudentLearningCompanion from "@/components/school/ai/StudentLearningCompanion";
import DailyReviewCard from "@/components/learning/DailyReviewCard";

export type StudentStat = {
  title: string;
  value: string;
  description: string;
  color: string;
};

export type DashboardAssignment = {
  id: string;
  title: string;
  class: string;
  dueDate: string;
  status: string;
};

export type DashboardCourse = {
  id: string;
  name: string;
  teacher: string;
  schedule: string;
  currentGrade: string;
  progress?: number;
};

export type DashboardGrade = {
  id: string;
  assignment: string;
  subject: string;
  grade: string;
  date: string;
};

export type DashboardTimetable = {
  time: string;
  event: string;
  location: string;
};

export type DashboardAnnouncement = {
  id: string;
  text: string;
  type: "info" | "warning";
};

export type NextLessonSummary = {
  courseId: string;
  title: string;
  topic: string;
  time: string;
  location: string;
  dayOfWeek: string;
};

export type UpcomingExamSummary = {
  id: string;
  title: string;
  subject: string;
  date: string;
  durationMinutes: number;
};

export type TeacherFeedbackSummary = {
  id: string;
  assignmentTitle: string;
  subject: string;
  grade: string;
  feedback: string;
};

export interface StudentDashboardData {
  studentId?: string;
  admissionNumber?: string;
  loginCode?: string;
  studentName: string;
  studentGradeLevel: string;
  academicTermLabel?: string;
  studentStats: StudentStat[];
  nextLesson?: NextLessonSummary | null;
  upcomingAssignments: DashboardAssignment[];
  upcomingExams?: UpcomingExamSummary[];
  myCourses: DashboardCourse[];
  recentGrades: DashboardGrade[];
  teacherFeedback?: TeacherFeedbackSummary[];
  personalTimetable: DashboardTimetable[];
  studentAnnouncements: DashboardAnnouncement[];
  learningAchievements?: {
    xp: number;
    level: number;
    badges: string[];
    completedGradesCount: number;
  };
}

interface StudentDashboardProps extends StudentDashboardData {
  adminSlug?: string;
  companyId: string;
  currentUserId: string;
}

export default function StudentDashboard({
  adminSlug,
  studentId,
  admissionNumber,
  loginCode,
  studentName = "Student",
  studentGradeLevel = "Enrolled",
  academicTermLabel,
  studentStats = [],
  nextLesson = null,
  upcomingAssignments = [],
  upcomingExams = [],
  myCourses = [],
  recentGrades = [],
  teacherFeedback = [],
  personalTimetable = [],
  studentAnnouncements = [],
  learningAchievements,
  companyId,
}: StudentDashboardProps) {
  const searchParams = useSearchParams();
  const initialTab = searchParams?.get("tab") === "coach" ? "coach" : "overview";
  const selectedSubjectParam = searchParams?.get("subject") || undefined;
  const [activeView, setActiveView] = useState<"overview" | "coach">(initialTab);
  const [activeSubject, setActiveSubject] = useState<string | undefined>(selectedSubjectParam);

  useEffect(() => {
    if (searchParams?.get("tab") === "coach") setActiveView("coach");
    const subj = searchParams?.get("subject");
    if (subj) setActiveSubject(subj);
  }, [searchParams]);

  const base = adminSlug ? `/admin/${adminSlug}` : "";
  const todayLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const cbcStat = studentStats.find((s) => s.title === "CBC Standing");
  const attendanceStat = studentStats.find((s) => s.title === "Attendance");
  const attendancePct = parseInt(String(attendanceStat?.value || "100").replace("%", ""), 10) || 100;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* 1. Personalized Welcome & Identity */}
        <header className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                  {studentGradeLevel}
                </span>
                {academicTermLabel && (
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {academicTermLabel}
                  </span>
                )}
                <span className="text-slate-500 dark:text-slate-400">{todayLabel}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Welcome back, {studentName.split(" ")[0]}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                Here is your school day at a glance—upcoming lessons, pending work, and your subject learning journeys.
              </p>
            </div>

            {base && (
              <nav aria-label="Student quick navigation" className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setActiveView("overview")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeView === "overview"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-600 dark:text-slate-300"
                      }`}
                  >
                    <HomeIcon className="w-3.5 h-3.5" />
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("coach")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeView === "coach"
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-600 dark:text-slate-300"
                      }`}
                  >
                    <SparklesIcon className="w-3.5 h-3.5" />
                    AI Study Coach
                  </button>
                </div>
                <Link
                  href={`${base}/studentassignments`}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                >
                  Assignments
                </Link>
                <Link
                  href={`${base}/student-exams`}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                >
                  Exams
                </Link>
                <Link
                  href={`${base}/studentschedule`}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                >
                  Timetable
                </Link>
              </nav>
            )}
          </div>
        </header>

        {activeView === "coach" && adminSlug ? (
          <StudentLearningCompanion
            slug={adminSlug}
            companyId={companyId}
            studentId={studentId}
            admissionNumber={admissionNumber}
            loginCode={loginCode}
            studentName={studentName}
            gradeLevel={studentGradeLevel}
            defaultSubject={activeSubject || nextLesson?.title || myCourses[0]?.name}
            defaultTopic={nextLesson?.topic}
          />
        ) : (
          <>
            {companyId && (
              <DailyReviewCard
                companyId={companyId}
                contextType="SCHOOL"
                fallbackTopics={myCourses.map((c) => c.name).slice(0, 3)}
              />
            )}

            {/* 2. Functional Learning Companion */}
            {base && (
              <LearningCompanionCard
                mode="SCHOOL"
                learnerName={studentName}
                headline={
                  nextLesson
                    ? `Next up: ${nextLesson.title} at ${nextLesson.time}`
                    : upcomingAssignments.length > 0
                      ? `You have ${upcomingAssignments.length} pending assignment${upcomingAssignments.length > 1 ? "s" : ""}`
                      : `Ready to explore a subject today, ${studentName.split(" ")[0]}?`
                }
                message={
                  nextLesson
                    ? `Warm up for ${nextLesson.title} (${nextLesson.topic}) with a quick concept check or ask your study coach for a visual explanation.`
                    : "Practice difficult topics with guided hints, flashcards, and step-by-step explanations."
                }
                ctaLabel={nextLesson ? "Warm Up & Prepare" : "Open Study Coach"}
                ctaHref={`${base}?tab=coach`}
                secondaryLabel="Study Resources"
                secondaryHref={`${base}/studentresources`}
                xp={learningAchievements?.xp ?? 0}
                level={learningAchievements?.level ?? 1}
              />
            )}

            {/* 2b. Missions & Adaptive Mastery */}
            {base && companyId && (
              <AdaptiveMasteryPanel
                companyId={companyId}
                contextType="SCHOOL"
                practiceHref={`${base}?tab=coach`}
              />
            )}

            {/* 3. Next Upcoming Lesson + Today's Timetable + Academic Snapshot */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Next Lesson & Today's Timetable */}
              <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <CalendarDaysIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    Today&apos;s Timetable &amp; Next Lesson
                  </h2>
                  {base && (
                    <Link
                      href={`${base}/studentschedule`}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                    >
                      View Week <ArrowRightIcon className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {nextLesson && (
                  <div className="rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                        <ClockIcon className="w-3.5 h-3.5" />
                        Next Class &bull; {nextLesson.time}
                      </span>
                      <p className="text-base font-bold text-slate-900 dark:text-white">
                        {nextLesson.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {nextLesson.topic} &bull; {nextLesson.location}
                      </p>
                    </div>
                    {base && (
                      <Link
                        href={`${base}?tab=coach&subject=${encodeURIComponent(nextLesson.title)}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0 self-start sm:self-center transition"
                      >
                        <PlayCircleIcon className="w-4 h-4" />
                        Continue Learning
                      </Link>
                    )}
                  </div>
                )}

                {personalTimetable.length > 0 ? (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {personalTimetable.map((slot, idx) => (
                      <li key={idx} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0">
                            {slot.time}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {slot.event}
                          </span>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                          {slot.location}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <LearningEmptyState
                    title="No classes scheduled for today"
                    description="Use this open time to revise a subject, complete pending assignments, or explore a topic with your study coach."
                  />
                )}
              </section>

              {/* Academic Performance & Progress */}
              <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <AcademicCapIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    Academic Progress
                  </h2>
                  {base && (
                    <Link
                      href={`${base}/studentgrades`}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                    >
                      Full Report <ArrowRightIcon className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 flex items-center gap-3">
                    <LearningProgressRing
                      value={attendancePct}
                      size={58}
                      strokeWidth={6}
                      accentColor="emerald"
                    />
                    <div>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Attendance</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {attendanceStat?.description || "Current term"}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 flex flex-col justify-center">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">CBC Standing</p>
                    <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
                      {cbcStat?.value || "ME"}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {cbcStat?.description || "Meeting Expectation"}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Recent Assessments
                  </h3>
                  {recentGrades.length > 0 ? (
                    <ul className="space-y-2">
                      {recentGrades.slice(0, 4).map((g) => (
                        <li
                          key={g.id}
                          className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {g.subject}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400">{g.date}</p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold shrink-0">
                            {g.grade}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                      No graded assessments recorded yet this term.
                    </p>
                  )}
                </div>
              </section>
            </div>

            {/* 4. Subject Learning Journeys */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <BookOpenIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  Subject Learning Journeys
                </h2>
                {base && (
                  <Link
                    href={`${base}/studentclasses`}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                  >
                    All Subjects <ArrowRightIcon className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>

              {myCourses.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {myCourses.map((course, idx) => (
                    <SubjectJourneyCard
                      key={course.id}
                      index={idx}
                      title={course.name}
                      subtitle={course.teacher}
                      badgeText={course.currentGrade}
                      progress={course.progress}
                      metaText={course.schedule}
                      href={base ? `${base}?tab=coach&subject=${encodeURIComponent(course.name)}` : "#"}
                      ctaLabel="Practice & Learn"
                    />
                  ))}
                </div>
              ) : (
                <LearningEmptyState
                  title="Your subjects are being set up"
                  description="Once your class subjects are assigned, each subject will appear here as an interactive learning journey."
                  ctaLabel={base ? "Open Study Coach" : undefined}
                  ctaHref={base ? `${base}?tab=coach` : undefined}
                />
              )}
            </section>

            {/* 5. Pending Assignments & Upcoming Examinations */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <ClipboardDocumentListIcon className="w-5 h-5 text-amber-500" />
                    Pending Assignments
                  </h2>
                  {base && (
                    <Link
                      href={`${base}/studentassignments`}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      View All
                    </Link>
                  )}
                </div>

                {upcomingAssignments.length > 0 ? (
                  <ul className="space-y-2.5">
                    {upcomingAssignments.map((a) => (
                      <li
                        key={a.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {a.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {a.class} &bull; Due {a.dueDate}
                          </p>
                        </div>
                        <Link
                          href={base ? `${base}/studentassignments` : "#"}
                          className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-xs font-bold shrink-0 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition"
                        >
                          {a.status}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <LearningEmptyState
                    title="All caught up on assignments"
                    description="You have no pending homework right now. Great job staying on top of your work!"
                  />
                )}
              </section>

              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <AcademicCapIcon className="w-5 h-5 text-violet-600 dark:text-violet-400" />
                    Upcoming Examinations
                  </h2>
                  {base && (
                    <Link
                      href={`${base}/student-exams`}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      All Exams
                    </Link>
                  )}
                </div>

                {upcomingExams.length > 0 ? (
                  <ul className="space-y-2.5">
                    {upcomingExams.map((ex) => (
                      <li
                        key={ex.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {ex.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {ex.subject} &bull; {ex.date} &bull; {ex.durationMinutes}m
                          </p>
                        </div>
                        <Link
                          href={base ? `${base}/student-portal` : "#"}
                          className="px-3 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 text-xs font-bold shrink-0 hover:bg-violet-100 dark:hover:bg-violet-900/50 transition"
                        >
                          Revise
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <LearningEmptyState
                    title="No upcoming exams scheduled"
                    description="When teachers publish term assessments or quizzes, they will appear here with revision links."
                  />
                )}
              </section>
            </div>

            {/* 6. Teacher Feedback, Announcements & Learning Achievements */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <ChatBubbleLeftEllipsisIcon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                  Teacher Feedback
                </h2>
                {teacherFeedback.length > 0 ? (
                  <ul className="space-y-2.5">
                    {teacherFeedback.map((fb) => (
                      <li
                        key={fb.id}
                        className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                          <span className="truncate">{fb.assignmentTitle}</span>
                          <span className="text-sky-600 dark:text-sky-400 shrink-0">{fb.grade}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 line-clamp-2">{fb.feedback}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Feedback from your teachers on submitted work will appear here.
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <MegaphoneIcon className="w-5 h-5 text-rose-500" />
                    School Announcements
                  </h2>
                  {base && (
                    <Link
                      href={`${base}/studentmessages`}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      All
                    </Link>
                  )}
                </div>
                {studentAnnouncements.length > 0 ? (
                  <ul className="space-y-2">
                    {studentAnnouncements.map((ann) => (
                      <li
                        key={ann.id}
                        className={`rounded-xl p-3 text-xs font-medium border ${ann.type === "warning"
                          ? "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-800/50 text-amber-900 dark:text-amber-200"
                          : "bg-slate-50 dark:bg-slate-800/50 border-slate-200/60 dark:border-slate-800 text-slate-700 dark:text-slate-200"
                          }`}
                      >
                        {ann.text}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No new school announcements right now.
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <TrophyIcon className="w-5 h-5 text-amber-500" />
                  Learning Achievements
                </h2>
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/50 p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Level {learningAchievements?.level ?? 1} Explorer
                    </p>
                    <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {learningAchievements?.xp ?? 0} XP
                    </p>
                  </div>
                  <SparklesIcon className="w-8 h-8 text-amber-500" />
                </div>
                {learningAchievements?.badges && learningAchievements.badges.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {learningAchievements.badges.map((b) => (
                      <span
                        key={b}
                        className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Complete practice missions and master topics in the Learning Portal to earn achievement badges.
                  </p>
                )}
              </section>
            </div>

            {/* 7. Teacher-Moderated Collaborative Learning */}
            {companyId && (
              <CollaborationPanel companyId={companyId} contextType="SCHOOL" />
            )}
          </>
        )}
      </div>
    </div>
  );
}
