"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AcademicCapIcon,
  PlayCircleIcon,
  CheckBadgeIcon,
  BookOpenIcon,
  SparklesIcon,
  ArrowRightIcon,
  ClockIcon,
  MapIcon,
  FlagIcon,
  ChatBubbleLeftRightIcon,
} from "@heroicons/react/24/outline";
import LearningCompanionCard from "@/components/learning/LearningCompanionCard";
import LearningProgressRing from "@/components/learning/LearningProgressRing";
import SubjectJourneyCard from "@/components/learning/SubjectJourneyCard";
import LearningEmptyState from "@/components/learning/LearningEmptyState";
import AdaptiveMasteryPanel from "@/components/learning/AdaptiveMasteryPanel";
import CollaborationPanel from "@/components/learning/CollaborationPanel";

export interface OnlineLearnerDashboardProps {
  slug: string;
  companyId: string;
  companyName?: string;
  learnerName?: string;
  data: {
    stats: {
      enrolledCount: number;
      completedCount: number;
      certificatesCount: number;
      averageProgress: number;
    };
    resumeTarget: {
      courseId: string;
      lessonId: string | null;
      lessonTitle: string;
      moduleTitle: string;
      courseTitle: string;
      lastAccessed: string;
    } | null;
    enrolledCourses: Array<{
      enrollmentId: string;
      courseId: string;
      title: string;
      description: string;
      imageUrl: string | null;
      instructor: string;
      progress: number;
      lessonsCompleted: number;
      totalLessons: number;
      status: string;
    }>;
    certificates: Array<{
      id: string;
      certificateNo: string;
      courseId: string;
      courseTitle: string;
      recipientName: string;
      issuedAt: string;
    }>;
    catalogCourses: Array<{
      id: string;
      title: string;
      description: string;
      price: number;
      imageUrl: string | null;
      instructor: string;
      totalModules: number;
      totalLessons: number;
    }>;
  };
}

export default function OnlineLearnerDashboard({
  slug,
  companyId,
  companyName = "Online Learning Academy",
  learnerName = "Learner",
  data,
}: OnlineLearnerDashboardProps) {
  const router = useRouter();
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [enrollMessage, setEnrollMessage] = useState<string | null>(null);
  const [weeklyGoalLessons, setWeeklyGoalLessons] = useState<number>(5);
  const [editingGoal, setEditingGoal] = useState(false);

  const goalStorageKey = `salesman_lms_weekly_goal_${companyId}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(goalStorageKey);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (parsed >= 1 && parsed <= 50) setWeeklyGoalLessons(parsed);
      }
    } catch { }
  if (companyId) {
    fetch(
      `/api/learning/activity/submit?companyId=${encodeURIComponent(companyId)}&contextType=ONLINE_COURSE`
    )
      .then((r) => r.json())
      .then((j) => {
        if (j.success && typeof j.data?.weeklyGoalLessons === "number") {
          setWeeklyGoalLessons(j.data.weeklyGoalLessons);
        }
      })
      .catch(() => { });
  }
}, [goalStorageKey, companyId]);

const updateWeeklyGoal = (next: number) => {
  const clamped = Math.min(50, Math.max(1, next));
  setWeeklyGoalLessons(clamped);
  try {
    localStorage.setItem(goalStorageKey, String(clamped));
  } catch { }
  if (companyId) {
    fetch("/api/learning/activity/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId,
        contextType: "ONLINE_COURSE",
        action: "SET_WEEKLY_GOAL",
        weeklyGoalLessons: clamped,
      }),
    }).catch(() => { });
  }
};

const totalCompletedLessons = data.enrolledCourses.reduce(
  (sum, c) => sum + (c.lessonsCompleted || 0),
  0
);
const goalProgressPct = Math.min(
  100,
  Math.round((totalCompletedLessons / Math.max(1, weeklyGoalLessons)) * 100)
);

const handleEnroll = async (courseId: string) => {
  setEnrollingId(courseId);
  setEnrollMessage(null);
  try {
    const res = await fetch("/api/lms/enroll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, courseId }),
    });
    const json = await res.json();
    if (res.status === 402) {
      router.push(`/site/${slug}/courses/checkout?courseId=${courseId}`);
      return;
    }
    if (!res.ok || !json.success) {
      setEnrollMessage(json.message || "Unable to enrol in this course.");
      return;
    }
    router.push(`/admin/${slug}/learn/${courseId}`);
    router.refresh();
  } catch {
    setEnrollMessage("Network error while enrolling.");
  } finally {
    setEnrollingId(null);
  }
};

const resumeHref = data.resumeTarget
  ? `/admin/${slug}/learn/${data.resumeTarget.courseId}${data.resumeTarget.lessonId ? `?lessonId=${encodeURIComponent(data.resumeTarget.lessonId)}` : ""
  }`
  : data.enrolledCourses[0]
    ? `/admin/${slug}/learn/${data.enrolledCourses[0].courseId}`
    : `/site/${slug}/courses/profile?tab=sessions`;

return (
  <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. Personalized Header & Continue Where You Left Off */}
      <header className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300 border border-violet-200/70 dark:border-violet-800/60">
              <AcademicCapIcon className="w-4 h-4" />
              {companyName} &bull; Personal Learning Hub
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Welcome back, {learnerName.split(" ")[0]}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              Build practical skills at your own pace. Track your learning goals, continue active courses, and earn verified certificates.
            </p>
          </div>

          {data.resumeTarget ? (
            <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/60 bg-violet-50/70 dark:bg-violet-950/30 p-4 sm:p-5 max-w-md w-full space-y-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                <span>Continue Where You Left Off</span>
                <ClockIcon className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-white text-base line-clamp-1">
                  {data.resumeTarget.courseTitle}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1">
                  {data.resumeTarget.moduleTitle} &bull; {data.resumeTarget.lessonTitle}
                </p>
              </div>
              <Link
                href={resumeHref}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-sm transition"
              >
                <PlayCircleIcon className="w-4 h-4" />
                Resume Lesson
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href={`/site/${slug}/courses/profile?tab=sessions`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-sm transition"
              >
                <MapIcon className="w-4 h-4" />
                Explore Learning Pathways
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* 2. Personal Learning Goals & Skills Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <FlagIcon className="w-5 h-5 text-violet-600 dark:text-violet-400" />
              Personal Learning Goal
            </h2>
            <button
              type="button"
              onClick={() => setEditingGoal((v) => !v)}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {editingGoal ? "Done" : "Adjust Goal"}
            </button>
          </div>

          <div className="flex items-center gap-4">
            <LearningProgressRing
              value={goalProgressPct}
              size={74}
              strokeWidth={7}
              accentColor="violet"
              label={`${totalCompletedLessons} / ${weeklyGoalLessons} lessons`}
              sublabel="Milestone progress toward your target"
            />
          </div>

          {editingGoal && (
            <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label htmlFor="weekly-goal-input" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Target lessons:
              </label>
              <input
                id="weekly-goal-input"
                type="number"
                min={1}
                max={50}
                value={weeklyGoalLessons}
                onChange={(e) => updateWeeklyGoal(Number(e.target.value) || 1)}
                className="w-20 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              />
            </div>
          )}
        </section>

        <section className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Active Courses</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
              {data.stats.enrolledCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Self-paced</p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Completed</p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-2">
              {data.stats.completedCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Courses finished</p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Avg Progress</p>
            <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-2">
              {data.stats.averageProgress}%
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Across courses</p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Certificates</p>
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-2">
              {data.stats.certificatesCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Verified credentials</p>
          </div>
        </section>
      </div>

      {/* 3. Subtle AI Study Mentor */}
      <LearningCompanionCard
        mode="ONLINE_COURSE"
        learnerName={learnerName}
        headline={
          data.resumeTarget
            ? `Keep momentum on ${data.resumeTarget.courseTitle}`
            : "Choose your next skill pathway"
        }
        message="Your AI study mentor is available inside every course player to explain concepts, guide practical exercises, and help you prepare for assessments."
        ctaLabel={data.resumeTarget ? "Open Course Player" : "Browse Pathways"}
        ctaHref={resumeHref}
        secondaryLabel="Live Sessions & Paths"
        secondaryHref={`/site/${slug}/courses/profile?tab=sessions`}
      />

      {/* 3b. Missions & Adaptive Mastery */}
      <AdaptiveMasteryPanel
        companyId={companyId}
        contextType="ONLINE_COURSE"
        practiceHref={resumeHref}
      />

      {/* 4. Enrolled Courses */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <BookOpenIcon className="w-5 h-5 text-violet-600 dark:text-violet-400" />
            My Enrolled Courses
          </h2>
          <Link
            href={`/site/${slug}/courses/profile?tab=sessions`}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
          >
            Learning Pathways <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>

        {data.enrolledCourses.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.enrolledCourses.map((course, idx) => (
              <SubjectJourneyCard
                key={course.enrollmentId}
                index={idx}
                title={course.title}
                subtitle={course.instructor || "Academy Instructor"}
                badgeText={course.status === "COMPLETED" ? "Completed" : `${course.lessonsCompleted}/${course.totalLessons} lessons`}
                progress={course.progress}
                metaText={course.description || "Self-paced skill pathway"}
                href={`/admin/${slug}/learn/${course.courseId}`}
                ctaLabel={course.progress > 0 ? "Continue" : "Start"}
              />
            ))}
          </div>
        ) : (
          <LearningEmptyState
            title="You haven't enrolled in a course yet"
            description="Explore the catalog below to start your first skill pathway and track your progress toward a certificate."
          />
        )}
      </section>

      {/* 5. Certificates & Completed Courses + Community */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
              <CheckBadgeIcon className="w-5 h-5 text-amber-500" />
              Certificates &amp; Completed Courses
            </h2>
            <Link
              href={`/site/${slug}/courses/profile?tab=certificates`}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              All Certificates
            </Link>
          </div>

          {data.certificates.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="rounded-xl border border-amber-200/70 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-1.5"
                >
                  <p className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                    {cert.courseTitle}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                    No: {cert.certificateNo}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Issued {new Date(cert.issuedAt).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete all lessons and assessments in a course to unlock your verified certificate.
            </p>
          )}
        </section>

        <section className="lg:col-span-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-3">
          <h2 className="text-base font-bold flex items-center gap-2">
            <ChatBubbleLeftRightIcon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            Communities &amp; Live Sessions
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Join live instructor workshops, ask questions in course discussions, and follow structured learning pathways.
          </p>
          <div className="pt-1 flex flex-col gap-2">
            <Link
              href={`/site/${slug}/courses/profile?tab=sessions`}
              className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold transition"
            >
              <span>Live Sessions &amp; Pathways</span>
              <ArrowRightIcon className="w-3.5 h-3.5" />
            </Link>
            {data.enrolledCourses[0] && (
              <Link
                href={`/admin/${slug}/learn/${data.enrolledCourses[0].courseId}`}
                className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold transition"
              >
                <span>Course Q&amp;A Discussions</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </section>
      </div>

      {/* 6. Recommended Courses & Catalog */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <SparklesIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Recommended Courses &amp; Pathways
          </h2>
        </div>

        {enrollMessage && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {enrollMessage}
          </div>
        )}

        {data.catalogCourses.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.catalogCourses.map((course) => (
              <div
                key={course.id}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      {course.totalModules} Modules &bull; {course.totalLessons} Lessons
                    </span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {course.price > 0 ? `KSh ${course.price.toLocaleString()}` : "Free"}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                    {course.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {course.description || "Structured practical pathway with hands-on exercises and assessment."}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Instructor: {course.instructor}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={enrollingId === course.id}
                  onClick={() => handleEnroll(course.id)}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold transition"
                >
                  {enrollingId === course.id ? "Enrolling..." : "Enroll & Start Learning"}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <LearningEmptyState
            title="You are enrolled in all published courses"
            description="Check back soon for new courses and skill pathways from your academy."
          />
        )}
      </section>

      {/* 7. Course Community & Project Showcase */}
      <CollaborationPanel
        companyId={companyId}
        contextType="ONLINE_COURSE"
        defaultCourseId={data.enrolledCourses[0]?.courseId}
      />
    </div>
  </div>
);
}
