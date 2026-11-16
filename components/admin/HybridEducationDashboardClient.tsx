"use client";

import React, { useState } from "react";
import PrincipalDashboard from "./PrincipalDashboard";
import EducationDashboardClient from "./EducationDashboardClient";
import { BuildingLibraryIcon, AcademicCapIcon } from "@heroicons/react/24/outline";

interface HybridEducationDashboardClientProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  schoolData?: any;
  metrics?: {
    totalCourses: number;
    totalStudents: number;
    totalInstructors: number;
    revenueThisMonth: number;
  };
  tasks?: {
    id: string;
    name: string;
    dueDate: string;
    dueTime: string;
  }[];
}

export default function HybridEducationDashboardClient({
  slug,
  companyId,
  companyName,
  schoolData,
  metrics,
  tasks,
}: HybridEducationDashboardClientProps) {
  const [activeModule, setActiveModule] = useState<"school" | "online-courses">("school");

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 mx-4 md:mx-8 mt-4">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
            HYBRID EDUCATION
          </span>
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            {companyName || "Hybrid Institution"}
          </span>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveModule("school")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              activeModule === "school"
                ? "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <BuildingLibraryIcon className="w-4 h-4" />
            School Management (SMS)
          </button>
          <button
            type="button"
            onClick={() => setActiveModule("online-courses")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              activeModule === "online-courses"
                ? "bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <AcademicCapIcon className="w-4 h-4" />
            Online Courses (LMS)
          </button>
        </div>
      </div>

      {activeModule === "school" ? (
        <PrincipalDashboard data={schoolData} adminSlug={slug} />
      ) : (
        <EducationDashboardClient
          slug={slug}
          companyId={companyId}
          companyName={companyName}
          metrics={metrics}
          tasks={tasks}
        />
      )}
    </div>
  );
}
