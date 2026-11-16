"use client";

import React, { useState } from "react";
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
} from "@heroicons/react/24/outline";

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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Header & Resume Learning */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-indigo-950 via-purple-950 to-slate-900 text-white shadow-xl border border-purple-900/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-purple-500/20 text-purple-200 border border-purple-400/30">
              <AcademicCapIcon className="w-4 h-4" />
              {companyName} &bull; Learner Portal
            </span>
            <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight">
              Welcome back, {learnerName}
            </h1>
            <p className="text-slate-300 text-sm max-w-2xl">
              Track your course progress, resume where you left off, complete assessments, and download earned certificates.
            </p>
          </div>

          {data.resumeTarget ? (
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-5 max-w-md w-full space-y-3">
              <div className="flex items-center justify-between text-xs text-purple-200 font-semibold uppercase tracking-wider">
                <span>Continue Learning</span>
                <ClockIcon className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-white text-base line-clamp-1">{data.resumeTarget.courseTitle}</p>
                <p className="text-xs text-slate-300 mt-0.5 line-clamp-1">
                  {data.resumeTarget.moduleTitle} &bull; {data.resumeTarget.lessonTitle}
                </p>
              </div>
              <Link
                href={`/admin/${slug}/learn/${data.resumeTarget.courseId}${
                  data.resumeTarget.lessonId ? `?lessonId=${encodeURIComponent(data.resumeTarget.lessonId)}` : ""
                }`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition shadow-lg"
              >
                <PlayCircleIcon className="w-4 h-4" />
                Resume Lesson
              </Link>
            </div>
          ) : (
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-5 max-w-sm w-full">
              <p className="text-sm font-semibold text-white">Ready to start learning?</p>
              <p className="text-xs text-slate-300 mt-1">
                Browse the course catalogue below and enrol in your first course.
              </p>
            </div>
          )}
        </div>
      </header>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Enrolled Courses</p>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{data.stats.enrolledCount}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Avg Progress</p>
          <p className="text-3xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">{data.stats.averageProgress}%</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase">Completed</p>
          <p className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{data.stats.completedCount}</p>
        </div>
        <Link
          href={`/admin/${slug}/certificates`}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-amber-400 transition group"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase">Certificates</p>
            <CheckBadgeIcon className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-3xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">{data.stats.certificatesCount}</p>
        </Link>
      </section>

      {enrollMessage && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200">
          {enrollMessage}
        </div>
      )}

      {/* Enrolled Courses */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpenIcon className="w-6 h-6 text-purple-600" />
            My Enrolled Courses
          </h2>
          <Link href={`/admin/${slug}/certificates`} className="text-xs font-bold text-purple-600 hover:underline">
            View My Certificates &rarr;
          </Link>
        </div>

        {data.enrolledCourses.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center">
            <p className="font-semibold text-slate-700 dark:text-slate-200">You are not enrolled in any courses yet.</p>
            <p className="text-xs text-slate-500 mt-1">Explore the available courses below to begin.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {data.enrolledCourses.map((course) => (
              <div
                key={course.enrollmentId}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                      {course.status === "COMPLETED" || course.progress >= 100 ? "Completed" : "In Progress"}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {course.lessonsCompleted}/{course.totalLessons} lessons
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-lg line-clamp-2">{course.title}</h3>
                  <p className="text-xs text-slate-500">Instructor: {course.instructor}</p>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span className="text-slate-500">Progress</span>
                      <span className="text-purple-600 dark:text-purple-400">{course.progress}%</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-purple-600 rounded-full transition-all"
                        style={{ width: `${Math.min(100, course.progress)}%` }}
                      />
                    </div>
                  </div>

                  <Link
                    href={`/admin/${slug}/learn/${course.courseId}`}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-purple-600 hover:bg-slate-800 dark:hover:bg-purple-500 text-white text-xs font-bold transition"
                  >
                    <PlayCircleIcon className="w-4 h-4" />
                    {course.progress > 0 ? "Continue Course" : "Start Course"}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Course Discovery Catalogue */}
      {data.catalogCourses.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <SparklesIcon className="w-6 h-6 text-indigo-600" />
            Discover More Courses
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {data.catalogCourses.map((course) => (
              <div
                key={course.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {course.price > 0 ? `KES ${course.price.toLocaleString()}` : "Free"}
                    </span>
                    <span className="text-xs text-slate-400">
                      {course.totalModules} modules &bull; {course.totalLessons} lessons
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">{course.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2">{course.description || "Structured online course."}</p>
                  <p className="text-xs text-slate-400">By {course.instructor}</p>
                </div>

                <button
                  type="button"
                  disabled={enrollingId === course.id}
                  onClick={() => handleEnroll(course.id)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
                >
                  {enrollingId === course.id ? "Enrolling..." : course.price > 0 ? "Enrol (Paid)" : "Enrol Free"}
                  <ArrowRightIcon className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
