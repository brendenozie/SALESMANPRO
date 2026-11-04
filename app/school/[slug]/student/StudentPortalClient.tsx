"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import TimetableScheduleView from "@/components/school/TimetableScheduleView";
import {
  HiAcademicCap,
  HiClipboardDocumentList,
  HiCalendarDays,
  HiCheckCircle,
  HiClock,
  HiExclamationCircle,
  HiBookOpen,
  HiShieldCheck,
  HiBuildingOffice2,
  HiArrowUpTray,
  HiPaperAirplane,
  HiXMark,
} from "react-icons/hi2";

export interface StudentPortalData {
  school: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
    contactPhone?: string | null;
    contactEmail?: string | null;
    currency?: string | null;
    address?: string | null;
    logo?: string | null;
    phone?: string | null;
    email?: string | null;
  };
  student: {
    id: string;
    name: string;
    firstName: string;
    lastName: string;
    admissionNumber: string;
    currentClass: string;
    academicLevel?: string | null;
    loginCode: string;
  };
  attendance: {
    rate: number;
    totalDays: number;
    presentDays: number;
    recent: Array<{
      id: string;
      date: string;
      status: string;
    }>;
  };
  feeClearance: {
    isCleared: boolean;
    balance: number;
    status: string;
  };
  grades: Array<{
    id: string;
    subject: string;
    score?: number | null;
    letterGrade: string;
    cbcRating: string;
    date: any;
  }>;
  courses: Array<{
    id: string;
    title: string;
    code: string;
    assignments: Array<{
      id: string;
      title: string;
      dueDate?: any;
    }>;
  }>;
}

export function StudentPortalClient({ initialData }: { initialData: StudentPortalData }) {
  const { school, student, attendance, feeClearance, grades, courses } = initialData;
  const [activeTab, setActiveTab] = useState<"courses" | "assignments" | "grades" | "attendance" | "timetable">("courses");
  const [activeSubmissionModal, setActiveSubmissionModal] = useState<{ assignmentId: string; assignmentTitle: string; courseId: string; courseTitle: string } | null>(null);
  const [submissionContent, setSubmissionContent] = useState("");
  const [submissionUrl, setSubmissionUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedMap, setSubmittedMap] = useState<Record<string, boolean>>({});

  const handleHomeworkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubmissionModal) return;

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/school/assignments/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          assignmentId: activeSubmissionModal.assignmentId,
          courseId: activeSubmissionModal.courseId,
          submissionContent,
          submissionUrl,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSubmittedMap((prev) => ({ ...prev, [activeSubmissionModal.assignmentId]: true }));
        setActiveSubmissionModal(null);
        setSubmissionContent("");
        setSubmissionUrl("");
      } else {
        alert(data.message || "Failed to submit assignment");
      }
    } catch (err) {
      console.error("Assignment submission error:", err);
      alert("An error occurred while submitting homework.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalAssignments = courses.flatMap((c) => c.assignments).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-16">
      {/* Top Header */}
      <header className="bg-slate-900/80 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {school.logoUrl || school.logo ? (
              <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-slate-700 bg-slate-800">
                <Image src={school.logoUrl || school.logo || ""} alt={school.name} fill className="object-cover" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                <HiAcademicCap className="w-5 h-5" />
              </div>
            )}
            <div>
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight leading-tight">
                {school.name}
              </h1>
              <p className="text-[11px] text-slate-400">Student Learning Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <HiShieldCheck className="w-3.5 h-3.5" />
              Learner Portal
            </span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Student Profile Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-500 flex items-center justify-center text-white text-2xl font-bold shadow-lg">
                {student.firstName.charAt(0)}
                {student.lastName.charAt(0)}
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {student.name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                  <span className="font-mono bg-slate-800 px-2 py-0.5 rounded-md text-slate-300">
                    ADM: {student.admissionNumber}
                  </span>
                  <span>•</span>
                  <span className="text-indigo-400 font-medium">{student.currentClass}</span>
                </div>
              </div>
            </div>

            {/* Clearance Pill */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 text-left sm:text-right min-w-[180px]">
              <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
                Exam Clearance
              </span>
              <span
                className={`text-sm font-bold inline-flex items-center gap-1.5 mt-1 ${
                  feeClearance.isCleared ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {feeClearance.isCleared ? (
                  <HiCheckCircle className="w-4 h-4" />
                ) : (
                  <HiExclamationCircle className="w-4 h-4" />
                )}
                {feeClearance.status}
              </span>
            </div>
          </div>

          {/* Quick Metrics Ribbon */}
          <div className="mt-6 pt-6 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-400 block">Attendance Rate</span>
              <span className="font-bold text-white text-base mt-0.5 font-mono">
                {attendance.rate}%
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Days Present</span>
              <span className="font-bold text-white text-base mt-0.5 font-mono">
                {attendance.presentDays} / {attendance.totalDays || 0}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Active Subjects</span>
              <span className="font-bold text-white text-base mt-0.5 font-mono">
                {courses.length} Learning Areas
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Assignments</span>
              <span className="font-bold text-white text-base mt-0.5 font-mono">
                {totalAssignments} Total
              </span>
            </div>
          </div>
        </div>

        {/* Early Learning & Pupil Play Hub Quick Launch Card */}
        <div className="bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 rounded-3xl p-6 sm:p-7 shadow-xl text-white flex flex-col sm:flex-row items-center justify-between gap-5 border border-white/20">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="text-5xl select-none">
              🎒⭐
            </div>
            <div>
              <div className="inline-block px-3 py-0.5 rounded-full bg-white/20 text-[10px] font-black tracking-widest uppercase mb-1">
                Pupil Play Hub • Early Learning
              </div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                Interactive Stories, Puzzles, Drawing & Sing-Alongs!
              </h2>
              <p className="text-xs text-purple-100 font-medium">
                Complete learning adventures, earn Stars for your Star Jar, and collect magical stickers!
              </p>
            </div>
          </div>
          <Link
            href={`/school/${school.slug}/student/play`}
            className="px-5 py-3 rounded-2xl bg-yellow-400 hover:bg-yellow-300 text-amber-950 font-black text-xs sm:text-sm shadow-lg hover:scale-105 active:scale-95 transition whitespace-nowrap flex items-center gap-2"
          >
            <span>Enter Pupil Play Hub 🌟</span>
            <span>➔</span>
          </Link>
        </div>

        {/* Navigation Tabs */}
        <div className="flex rounded-2xl bg-slate-900 p-1 border border-slate-800">
          <button
            onClick={() => setActiveTab("courses")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "courses"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <HiBookOpen className="w-4 h-4" />
            Learning Areas
          </button>
          <button
            onClick={() => setActiveTab("assignments")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "assignments"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <HiClipboardDocumentList className="w-4 h-4" />
            Assignments
          </button>
          <button
            onClick={() => setActiveTab("grades")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "grades"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <HiAcademicCap className="w-4 h-4" />
            Report Card & CBC
          </button>
          <button
            onClick={() => setActiveTab("attendance")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "attendance"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <HiCalendarDays className="w-4 h-4" />
            Attendance
          </button>
          <button
            onClick={() => setActiveTab("timetable")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "timetable"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <HiClock className="w-4 h-4" />
            Timetable
          </button>
        </div>

        {/* Tab 1: Learning Areas */}
        {activeTab === "courses" && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-white">Enrolled Learning Areas</h3>
            {courses.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {courses.map((c) => (
                  <div
                    key={c.id}
                    className="p-5 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-2 hover:border-slate-700 transition"
                  >
                    <div className="flex justify-between items-start">
                      <span className="font-bold text-white text-sm">{c.title}</span>
                      <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 font-mono text-[11px]">
                        {c.code}
                      </span>
                    </div>
                    <span className="text-slate-400 block text-[11px]">
                      {c.assignments?.length || 0} Assignments posted
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                No individual subject allocations found.
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Assignments */}
        {activeTab === "assignments" && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold text-white">Continuous Assessment Homework</h3>
                <p className="text-xs text-slate-400">Submit homework photos, PDFs, or writeups for teacher grading.</p>
              </div>
            </div>

            {courses.some((c) => c.assignments && c.assignments.length > 0) ? (
              <div className="space-y-3">
                {courses.flatMap((c) =>
                  c.assignments.map((a) => {
                    const isSubmitted = submittedMap[a.id];
                    return (
                      <div
                        key={a.id}
                        className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 hover:border-slate-700 transition"
                      >
                        <div>
                          <span className="font-semibold text-white block text-sm">{a.title}</span>
                          <span className="text-[11px] text-indigo-400 mt-0.5 block">{c.title} ({c.code})</span>
                        </div>

                        <div className="flex items-center gap-2">
                          {isSubmitted ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              <HiCheckCircle className="w-4 h-4" />
                              Submitted
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveSubmissionModal({
                                  assignmentId: a.id,
                                  assignmentTitle: a.title,
                                  courseId: c.id,
                                  courseTitle: c.title,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition shadow-md shadow-indigo-900/30"
                            >
                              <HiArrowUpTray className="w-3.5 h-3.5" />
                              Submit Work
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  }),
                )}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                No pending homework or assignments at this time.
              </div>
            )}
          </div>
        )}

        {/* Homework Submission Modal */}
        {activeSubmissionModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Submit Homework
                  </h3>
                  <p className="text-xs text-indigo-400 mt-0.5">
                    {activeSubmissionModal.courseTitle} • {activeSubmissionModal.assignmentTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSubmissionModal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white"
                >
                  <HiXMark className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleHomeworkSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Student Notes / Answer Text
                  </label>
                  <textarea
                    rows={4}
                    value={submissionContent}
                    onChange={(e) => setSubmissionContent(e.target.value)}
                    placeholder="Type your homework response or exercise notes here..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Document / Image URL (Google Drive, Cloud File, or Photo)
                  </label>
                  <input
                    type="url"
                    value={submissionUrl}
                    onChange={(e) => setSubmissionUrl(e.target.value)}
                    placeholder="https://drive.google.com/... or https://..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Optional: paste a link to your scanned notebook or PDF.</p>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveSubmissionModal(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition shadow-lg shadow-indigo-900/30 disabled:opacity-50"
                  >
                    <HiPaperAirplane className="w-4 h-4" />
                    {isSubmitting ? "Submitting..." : "Confirm & Send"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Tab 3: Grades & CBC */}
        {activeTab === "grades" && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-base font-bold text-white">Term Assessment Report</h3>
                <p className="text-xs text-slate-400">
                  CBC Competency Rating: EE (Exceeding), ME (Meeting), AE (Approaching), BE (Below).
                </p>
              </div>
              <a
                href={`/school/${school.slug}/report-card/${student.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-md shadow-indigo-900/30"
              >
                <HiAcademicCap className="w-4 h-4" />
                <span>View Full Term Report Card</span>
              </a>
            </div>

            {grades.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-3 font-semibold">Subject / Area</th>
                      <th className="py-3 font-semibold">Score</th>
                      <th className="py-3 font-semibold">CBC Performance Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {grades.map((g) => (
                      <tr key={g.id}>
                        <td className="py-3 font-medium text-white">{g.subject}</td>
                        <td className="py-3 font-mono text-slate-300">
                          {g.score !== null ? `${g.score}%` : g.letterGrade}
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold ${
                              g.cbcRating === "EE"
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                : g.cbcRating === "ME"
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                                : g.cbcRating === "AE"
                                ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                            }`}
                          >
                            {g.cbcRating}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                No term assessment grades have been recorded yet.
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Attendance */}
        {activeTab === "attendance" && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-white">Daily Attendance Log</h3>
            {attendance.recent && attendance.recent.length > 0 ? (
              <div className="divide-y divide-slate-800 text-xs">
                {attendance.recent.map((rec) => (
                  <div key={rec.id} className="py-3 flex justify-between items-center">
                    <span className="text-slate-300 font-medium">{rec.date}</span>
                    <span
                      className={`px-3 py-0.5 rounded-full text-xs font-semibold ${
                        rec.status === "PRESENT"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : rec.status === "LATE"
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                          : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                      }`}
                    >
                      {rec.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                No attendance roll call entries recorded.
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Weekly Timetable & Bell Schedule */}
        {activeTab === "timetable" && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
            <TimetableScheduleView
              companyId={school.id}
              currentClass={student.currentClass}
              schoolName={school.name}
            />
          </div>
        )}
      </main>
    </div>
  );
}

