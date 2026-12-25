"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ClipboardDocumentListIcon,
  CalendarDaysIcon,
  MegaphoneIcon,
  BookOpenIcon,
  ClockIcon,
  UserGroupIcon,
  BellAlertIcon,
SparklesIcon,
  HomeIcon,
  BanknotesIcon,
} from "@heroicons/react/24/outline";
import SharedFamilyCalendar from "./components/SharedFamilyCalendar";
import ChildSwitcher from "./components/ChildSwitcher";
import ParentAIAssistant from "@/components/school/ai/ParentAIAssistant";

interface ParentDashboardProps {
  rawApiData: {
    stats: {
      totalChildren: number;
      familyPendingTasks: number;
      attendanceAlerts: number;
      announcements: any[];
    };
    children: any[];
  };
  adminSlug: string;
}

export default function ParentDashboardClient({ rawApiData, adminSlug }: ParentDashboardProps) {
  const safeData = rawApiData || {
    stats: { totalChildren: 0, familyPendingTasks: 0, attendanceAlerts: 0, announcements: [] },
    children: [],
  };
  const safeChildren = safeData.children || [];
  const safeStats = safeData.stats || {
    totalChildren: 0,
    familyPendingTasks: 0,
    attendanceAlerts: 0,
    announcements: [],
  };

  const [activeChild, setActiveChild] = useState(safeChildren[0] || null);
  const [activeTab, setActiveTab] = useState<"overview" | "ai">("overview");

    const today = new Date().toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });

    const mappedChildrenForAI = safeChildren.map((c: any) => {
      const parts = String(c.name || "Student").split(" ");
      return {
        id: String(c.id || ""),
        firstName: parts[0] || "Student",
        lastName: parts.slice(1).join(" "),
        admissionNumber: String(c.admissionNumber || ""),
        gradeLevel: String(c.gradeLevel || "Enrolled"),
      };
    });

    return(
          <div className="p-4 sm:p-6 lg:p-8 space-y-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-screen font-sans">
            {/* HEADER: Welcome, Workspace Switcher & Date */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm">
              <div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Family Learning &amp; Welfare Hub
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                    Monitoring {safeStats.totalChildren ?? safeChildren.length} student(s) &bull; {today}
                  </p>
              </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab("overview")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === "overview"
                          ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                          : "text-slate-600 dark:text-slate-300"
                        }`}
                    >
                      <HomeIcon className="w-3.5 h-3.5" />
                      Family Overview
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("ai")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === "ai"
                          ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                          : "text-slate-600 dark:text-slate-300"
                        }`}
                    >
                      <SparklesIcon className="w-3.5 h-3.5" />
                      Parent AI Advisor
                    </button>
                  </div>

                  {adminSlug && (
                    <>
                      <Link
                        href={`/admin/${adminSlug}/parent-portal`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition"
                      >
                        <BanknotesIcon className="w-4 h-4" />
                        Fees &amp; M-Pesa Pay
                      </Link>
                      <Link
                        href={`/admin/${adminSlug}/parentchildren`}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition"
                      >
                        Children &amp; Grades
                      </Link>
                    </>
                  )}
                </div>
              </div>

              {activeTab === "ai" && adminSlug ? (
                <ParentAIAssistant slug={adminSlug} childrenList={mappedChildrenForAI} />
              ) : (
        <>
                  {/* SECTION 1: Family Pulse Stats */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <StatCard
                      icon={<UserGroupIcon className="h-6 w-6" />}
                      label="Total Children"
                      value={safeStats.totalChildren ?? safeChildren.length}
                      color="bg-indigo-600"
                    />
                    <StatCard
                      icon={<ClipboardDocumentListIcon className="h-6 w-6" />}
                      label="Household Tasks"
                      value={safeStats.familyPendingTasks ?? 0}
                      color="bg-amber-500"
                    />
                    <StatCard
                      icon={<BellAlertIcon className="h-6 w-6" />}
                      label="Attendance Alerts"
                      value={safeStats.attendanceAlerts ?? 0}
                      color={(safeStats.attendanceAlerts ?? 0) > 0 ? "bg-rose-500" : "bg-emerald-500"}
                      isAlert={(safeStats.attendanceAlerts ?? 0) > 0}
                    />
                  </div>

                              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                                {/* SECTION 2: Focused Child View (Left Column) */}
                                <div className="xl:col-span-8 space-y-6">
                                  {!activeChild ? (
                                    <div className="bg-white dark:bg-slate-900 p-10 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 text-center">
                                      <UserGroupIcon className="h-12 w-12 text-slate-400 mx-auto mb-3" />
                                      <h3 className="font-bold text-slate-900 dark:text-white text-lg">No Students Linked</h3>
                                      <p className="text-slate-500 dark:text-slate-400 text-xs mt-1">
                                        No student profiles are currently linked to this parent account.
                                      </p>
                                    </div>
                                        ) : (
                                        <>
                                          {/* Child Selector Bar */}
                                          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-4">
                                            <div className="flex items-center gap-3 pl-1">
                                              <div className="h-10 w-10 bg-indigo-50 dark:bg-indigo-950/60 rounded-xl flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold">
                                                {activeChild.name?.charAt(0) || "S"}
                                              </div>
                                              <div>
                                                <h3 className="font-extrabold text-slate-900 dark:text-white leading-none">
                                                  {activeChild.name || "Student"}
                                                </h3>
                                                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                                  {activeChild.gradeLevel || "Enrolled"}
                                                </span>
                                              </div>
                                            </div>
                                            {safeChildren.length > 1 && (
                                              <ChildSwitcher
                                                childrenList={safeChildren}
                                                selectedChild={activeChild}
                                                onChildChange={setActiveChild}
                                              />
                                            )}
                                          </div>

                                            {/* Child Specific Insights */}
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                              <div className="bg-indigo-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
                                                <div className="relative z-10">
                                                  <p className="text-[10px] font-bold text-indigo-300 uppercase tracking-widest mb-1">
                                                    Right Now
                                                  </p>
                                                  <h4 className="text-xl font-bold">{activeChild.currentStatus || "Enrolled"}</h4>
                                                  <div className="mt-4 flex items-center gap-2 text-xs text-indigo-200">
                                                    <ClockIcon className="h-4 w-4" />
                                                    <span>Room: {activeChild.roomName || "Assigned Class"}</span>
                                                  </div>
                                                </div>
                                                <BookOpenIcon className="absolute -right-4 -bottom-4 h-28 w-28 text-indigo-800 opacity-50" />
                                              </div>

                                              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
                                                <div>
                                                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">
                                                    Academic Standing
                                                  </p>
                                                  <h4 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                                    {activeChild.recentGrade || "—"}
                                                  </h4>
                                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                                    {activeChild.recentGrade ? "Latest released mark" : "No marks released yet"}
                                                  </p>
                                                </div>
                                                {adminSlug && (
                                                  <Link
                                                    href={`/admin/${adminSlug}/parentgrades`}
                                                    className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold"
                                                  >
                                                    View Report →
                                                  </Link>
                                                )}
                                              </div>
                                            </div>

                                                {/* Priority Tasks Table */}
                                                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                                                  <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                                                    <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                                      <ClipboardDocumentListIcon className="h-5 w-5 text-indigo-500" /> Pending Assignments
                                                    </h3>
                                                    {adminSlug && (
                                                      <Link
                                                        href={`/admin/${adminSlug}/parentchildren`}
                                                        className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                      >
                                                        View Details →
                                                      </Link>
                                                    )}
                                                  </div>
                                                  <div className="p-5 text-xs text-slate-600 dark:text-slate-300">
                                                    {(activeChild.totalPendingTasks ?? 0) > 0 ? (
                        <p className="font-semibold">
                          {activeChild.name} has <strong>{activeChild.totalPendingTasks}</strong> pending homework task(s).
                        </p>
                                                    ) : (
                        <p className="text-slate-500 dark:text-slate-400">
                          No pending homework tasks for {activeChild.name || "this student"} right now.
                        </p>
                                                    )}
                                    </div>
                                  </div>
                                </>
              )}
                              </div>

                                {/* SECTION 3: Global Family Feed (Right Column) */}
                                <div className="xl:col-span-4 space-y-6">
                                  <SharedFamilyCalendar childrenData={safeChildren} />

                                          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
                                            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                                              <MegaphoneIcon className="h-5 w-5 text-rose-500" /> School Bulletins
                                            </h3>
                                            <div className="space-y-2.5">
                                              {safeStats.announcements?.length ? (
                                                safeStats.announcements.map((msg: any, i: number) => (
                                                  <div
                                                    key={i}
                                                    className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-800"
                                                  >
                                                    <p className="text-xs font-bold text-slate-900 dark:text-white">{msg.title}</p>
                                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                                                      {msg.content}
                                                    </p>
                                                  </div>
                                                ))
                                              ) : (
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                  No school announcements at this time.
                                                </p>
                                              )}
                                            </div>
                                          </div>
                                        </div>
          </div>
                              </>
      )}
                            </div>
                            );
}

                            function StatCard({icon, label, value, color, isAlert}: any) {
  return (
                              <div
                                className={`p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4 ${isAlert ? "ring-2 ring-rose-200 dark:ring-rose-900/50" : ""
                                  }`}
                              >
                                <div className={`${color} p-3 rounded-xl text-white shadow-sm`}>{icon}</div>
                                <div>
                                  <h4 className="text-2xl font-extrabold text-slate-900 dark:text-white leading-none">{value}</h4>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider mt-1">
                                    {label}
                                  </p>
                                </div>
                              </div>
                              );
}
