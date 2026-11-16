"use client";

import React, { useState } from "react";
import TutorDashboard from "./TutorDashboard";
import OnlineInstructorDashboard, { OnlineInstructorDashboardProps } from "./OnlineInstructorDashboard";
import { BuildingLibraryIcon, AcademicCapIcon } from "@heroicons/react/24/outline";

interface HybridTeacherDashboardClientProps {
  slug: string;
  companyId: string;
  companyName?: string;
  currentUserId: string;
  schoolTeacherData: any;
  lmsInstructorData: OnlineInstructorDashboardProps["data"];
}

export default function HybridTeacherDashboardClient({
  slug,
  companyId,
  companyName,
  currentUserId,
  schoolTeacherData,
  lmsInstructorData,
}: HybridTeacherDashboardClientProps) {
  const [activeTab, setActiveTab] = useState<"school" | "online-courses">("school");

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 mx-4 md:mx-8 mt-4">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
            HYBRID EDUCATOR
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
            Classroom Teaching (SMS)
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
            Online Course Studio (LMS)
          </button>
        </div>
      </div>

      {activeTab === "school" ? (
        <TutorDashboard
          data={schoolTeacherData}
          adminSlug={slug}
          companyId={companyId}
          currentUserId={currentUserId}
        />
      ) : (
        <OnlineInstructorDashboard
          slug={slug}
          companyId={companyId}
          companyName={companyName}
          data={lmsInstructorData}
        />
      )}
    </div>
  );
}
