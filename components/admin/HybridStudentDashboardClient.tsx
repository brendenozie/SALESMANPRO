"use client";

import React, { useState } from "react";
import StudentDashboard from "./StudentDashboard";
import OnlineLearnerDashboard, { OnlineLearnerDashboardProps } from "./OnlineLearnerDashboard";
import { BuildingLibraryIcon, AcademicCapIcon } from "@heroicons/react/24/outline";

interface HybridStudentDashboardClientProps {
  slug: string;
  companyId: string;
  companyName?: string;
  currentUserId: string;
  learnerName?: string;
  schoolStudentData: any;
  lmsLearnerData: OnlineLearnerDashboardProps["data"];
}

export default function HybridStudentDashboardClient({
  slug,
  companyId,
  companyName,
  currentUserId,
  learnerName,
  schoolStudentData,
  lmsLearnerData,
}: HybridStudentDashboardClientProps) {
  const [activeTab, setActiveTab] = useState<"school" | "online-courses">("school");

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 mx-4 md:mx-8 mt-4">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
            HYBRID LEARNER
          </span>
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            {companyName || "Hybrid Institution"}
          </span>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab("school")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              activeTab === "school"
                ? "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <BuildingLibraryIcon className="w-4 h-4" />
            School Day (SMS)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("online-courses")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              activeTab === "online-courses"
                ? "bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-sm"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <AcademicCapIcon className="w-4 h-4" />
            Online Courses (LMS)
          </button>
        </div>
      </div>

      {activeTab === "school" ? (
        <StudentDashboard
          {...schoolStudentData}
          adminSlug={slug}
          companyId={companyId}
          currentUserId={currentUserId}
        />
      ) : (
        <OnlineLearnerDashboard
          slug={slug}
          companyId={companyId}
          companyName={companyName}
          learnerName={learnerName}
          data={lmsLearnerData}
        />
      )}
    </div>
  );
}
