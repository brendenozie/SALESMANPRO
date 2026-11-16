"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AcademicCapIcon,
  ChartBarIcon,
  BookOpenIcon,
  SparklesIcon,
  MagnifyingGlassIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import type { CourseGradeData, DetailedGradeData, CourseInfo } from "./page";
import LearningEmptyState from "@/components/learning/LearningEmptyState";
import LearningProgressRing from "@/components/learning/LearningProgressRing";

interface StudentGradesPageClientProps {
  studentName: string;
  studentGradeLevel: string;
  overallGPA: string;
  overallAverage: string;
  initialCourseGrades: CourseGradeData[];
  initialDetailedGrades: DetailedGradeData[];
  studentId: string;
  companyId: string;
  courseInfo?: CourseInfo;
}

export default function StudentGradesPageClient({
  studentName,
  studentGradeLevel,
  overallGPA,
  overallAverage,
  initialCourseGrades,
  initialDetailedGrades,
  companyId,
  courseInfo,
}: StudentGradesPageClientProps) {
  const params = useParams();
  const adminSlug = typeof params?.slug === "string" ? params.slug : companyId;

  const [courseGrades, setCourseGrades] = useState<CourseGradeData[]>(initialCourseGrades);
  const [detailedGrades, setDetailedGrades] = useState<DetailedGradeData[]>(initialDetailedGrades);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCourse, setFilterCourse] = useState(courseInfo?.title || "All");
  const [filterType, setFilterType] = useState("All");

  useEffect(() => {
    setCourseGrades(initialCourseGrades);
    setDetailedGrades(initialDetailedGrades);
    if (courseInfo?.title) {
      setFilterCourse(courseInfo.title);
    }
  }, [initialCourseGrades, initialDetailedGrades, courseInfo]);

  const numericAvg = parseInt(String(overallAverage || "0").replace("%", ""), 10) || 0;

  const allClassesForFilter = useMemo(() => {
    const classes = new Set<string>();
    detailedGrades.forEach((g) => classes.add(g.courseName));
    return Array.from(classes);
  }, [detailedGrades]);

  const allItemTypesForFilter = useMemo(() => {
    const types = new Set<string>();
    detailedGrades.forEach((g) => types.add(g.itemType));
    return Array.from(types);
  }, [detailedGrades]);

  const filteredDetailedGrades = useMemo(() => {
    return detailedGrades
      .filter((g) => {
        const matchesSearch =
          g.itemName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          g.courseName.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCourse = filterCourse === "All" || g.courseName === filterCourse;
        const matchesType = filterType === "All" || g.itemType === filterType;
        return matchesSearch && matchesCourse && matchesType;
      })
      .sort((a, b) => new Date(b.gradedDate).getTime() - new Date(a.gradedDate).getTime());
  }, [detailedGrades, searchTerm, filterCourse, filterType]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <Link
              href={`/admin/${adminSlug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mb-2"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              Back to Learning Home
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Academic Performance &amp; Progress
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {studentName} &bull; {studentGradeLevel}
            </p>
          </div>
          <Link
            href={`/admin/${adminSlug}?tab=coach`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition self-start sm:self-auto"
          >
            <SparklesIcon className="w-4 h-4" />
            Practice Weak Topics with AI Coach
          </Link>
        </header>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-4 shadow-sm">
            <LearningProgressRing
              value={numericAvg}
              size={64}
              strokeWidth={6}
              accentColor="emerald"
              label={overallAverage || "N/A"}
              sublabel="Overall Average"
            />
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <AcademicCapIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Standing / GPA</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{overallGPA}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400">
              <ChartBarIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Recorded Assessments</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{detailedGrades.length}</p>
            </div>
          </div>
        </div>

        {/* Subject Averages */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <BookOpenIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Subject Mastery Summary
          </h2>
          {courseGrades.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {courseGrades.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{c.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Teacher: {c.teacher}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      {c.finalNumericGrade !== null ? `${c.finalNumericGrade}% (${c.finalLetterGrade})` : c.finalLetterGrade}
                    </span>
                  </div>
                  <Link
                    href={`/admin/${adminSlug}?tab=coach&subject=${encodeURIComponent(c.name)}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline pt-2 border-t border-slate-100 dark:border-slate-800"
                  >
                    <SparklesIcon className="w-3.5 h-3.5" />
                    Revise {c.name} with AI Coach →
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <LearningEmptyState
              title="No subject summaries yet"
              description="As your teachers record assessment grades, your subject mastery averages will appear here."
            />
          )}
        </section>

        {/* Detailed Assessment History */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <h2 className="text-lg font-bold">Assessment History</h2>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search assessments..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <select
                value={filterCourse}
                onChange={(e) => setFilterCourse(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="All">All Subjects</option>
                {allClassesForFilter.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="All">All Types</option>
                {allItemTypesForFilter.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredDetailedGrades.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredDetailedGrades.map((g) => (
                  <div
                    key={g.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{g.itemName}</p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {g.courseName} &bull; {g.itemType} &bull; {new Date(g.gradedDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                        {g.score}{g.totalPoints ? ` / ${g.totalPoints}` : "%"} {g.gradeValue ? `(${g.gradeValue})` : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <LearningEmptyState
              title="No graded assessments match your filter"
              description="Completed quizzes, assignments, and exams will appear here once graded."
            />
          )}
        </section>
      </div>
    </div>
  );
}
