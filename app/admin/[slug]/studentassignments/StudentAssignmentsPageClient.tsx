"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ClipboardDocumentListIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  EyeIcon,
  ArrowUpTrayIcon,
  ExclamationCircleIcon,
  LinkIcon,
  MagnifyingGlassIcon,
  ArrowLeftIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import type { AssignmentData, CourseInfo } from "./page";
import LearningEmptyState from "@/components/learning/LearningEmptyState";
import ActivityRenderer from "@/components/learning/ActivityRenderer";
import { buildDefaultLessonActivities } from "@/lib/learning-engine/activityEngine";

interface StudentAssignmentsPageClientProps {
  studentName: string;
  studentGradeLevel: string;
  initialAssignments: AssignmentData[];
  studentId: string;
  companyId: string;
  courseInfo?: CourseInfo;
}

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function StudentAssignmentsPageClient({
  studentName,
  studentGradeLevel,
  initialAssignments,
  studentId,
  companyId,
  courseInfo,
}: StudentAssignmentsPageClientProps) {
  const params = useParams();
  const adminSlug = typeof params?.slug === "string" ? params.slug : companyId;

  const [assignments, setAssignments] = useState<AssignmentData[]>(initialAssignments);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterClass, setFilterClass] = useState(courseInfo?.id || "All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<AssignmentData | null>(null);
  const [practiceAssignment, setPracticeAssignment] = useState<AssignmentData | null>(null);
  const [showSubmissionModal, setShowSubmissionModal] = useState(false);
  const [submissionUrlInput, setSubmissionUrlInput] = useState("");
  const [submissionContentInput, setSubmissionContentInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    setAssignments(initialAssignments);
    if (courseInfo?.id) {
      setFilterClass(courseInfo.id);
    }
  }, [initialAssignments, courseInfo]);

  const showStatus = useCallback((type: "success" | "error", message: string) => {
    setStatusMessage({ type, message });
    setTimeout(() => setStatusMessage(null), 3500);
  }, []);

  const getStatusBadge = useCallback((status: string) => {
    switch (status) {
      case "Pending Submission":
        return "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300";
      case "Submitted":
        return "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300";
      case "Graded":
        return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300";
      case "Overdue":
      case "Not Submitted":
        return "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    }
  }, []);

  const allClassesForFilter = useMemo(() => {
    const classes = new Map<string, string>();
    initialAssignments.forEach((a) => classes.set(a.classId, a.className));
    return Array.from(classes.entries()).map(([id, name]) => ({ id, name }));
  }, [initialAssignments]);

  const filteredAssignments = useMemo(() => {
    return assignments
      .filter((a) => {
        const matchesSearch =
          a.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          a.className.toLowerCase().includes(searchTerm.toLowerCase()) ||
          a.teacher.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesClass = filterClass === "All" || a.classId === filterClass;
        const matchesStatus = filterStatus === "All" || a.status === filterStatus;
        return matchesSearch && matchesClass && matchesStatus;
      })
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [assignments, searchTerm, filterClass, filterStatus]);

  const totalAssignments = assignments.length;
  const upcomingCount = assignments.filter(
    (a) => a.status === "Pending Submission" && new Date(a.dueDate) >= new Date()
  ).length;
  const overdueCount = assignments.filter(
    (a) => a.status === "Overdue" || (a.status === "Not Submitted" && new Date(a.dueDate) < new Date())
  ).length;
  const gradedCount = assignments.filter((a) => a.status === "Graded").length;

  const handleOpenSubmissionModal = useCallback((assignment: AssignmentData) => {
    setSelectedAssignment(assignment);
    setSubmissionUrlInput(assignment.submissionUrl || "");
    setSubmissionContentInput(assignment.submissionContent || "");
    setShowSubmissionModal(true);
    setShowDetailModal(false);
  }, []);

  const handleSubmitAssignment = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (loading || !selectedAssignment) return;

      const payload = {
        studentId,
        assignmentId: selectedAssignment.id,
        submissionUrl: submissionUrlInput.trim() || null,
        submissionContent: submissionContentInput.trim() || null,
        companyId,
      };

      if (!payload.submissionUrl && !payload.submissionContent) {
        showStatus("error", "Please provide either a URL or text for your submission.");
        return;
      }

      setLoading(true);
      setStatusMessage(null);
      try {
        const res = await fetch(`${apiBaseUrl}/student/submit-assignment`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const responseData = await res.json();
          const submitted = responseData.submission || {};
          setAssignments((prev) =>
            prev.map((a) =>
              a.id === selectedAssignment.id
                ? {
                  ...a,
                  status: "Submitted",
                  submissionUrl: submitted.submissionUrl ?? payload.submissionUrl,
                  submissionContent: submitted.submissionContent ?? payload.submissionContent,
                  submittedAt: submitted.submittedAt ?? new Date().toISOString(),
                }
                : a
            )
          );
          showStatus("success", `Assignment "${selectedAssignment.name}" submitted!`);
          setShowSubmissionModal(false);
          setSelectedAssignment(null);
        } else {
          const errData = await res.json().catch(() => ({}));
          showStatus("error", errData.message || "Failed to submit assignment.");
        }
      } catch (err: any) {
        showStatus("error", `Network error: ${err.message}`);
      } finally {
        setLoading(false);
      }
    },
    [loading, selectedAssignment, studentId, companyId, submissionUrlInput, submissionContentInput, showStatus]
  );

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
              Homework &amp; Assignments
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
            Ask AI Study Coach for Hints
          </Link>
        </header>

        {statusMessage && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-semibold border ${statusMessage.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                : "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              }`}
          >
            {statusMessage.message}
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total</p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{totalAssignments}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Upcoming</p>
            <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">{upcomingCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Graded</p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{gradedCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Needs Attention</p>
            <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">{overdueCount}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search homework by title, subject, or teacher..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="All">All Subjects</option>
              {allClassesForFilter.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="All">All Statuses</option>
              <option value="Pending Submission">Pending Submission</option>
              <option value="Submitted">Submitted</option>
              <option value="Graded">Graded</option>
              <option value="Overdue">Overdue</option>
            </select>
          </div>
        </div>

        {/* Assignments Grid */}
        {filteredAssignments.length === 0 ? (
          <LearningEmptyState
            title="No assignments match your filter"
            description="When your teachers assign homework or projects, they will appear here with submission tools and guided AI hints."
            ctaLabel="Return to Learning Home"
            ctaHref={`/admin/${adminSlug}`}
            icon={<ClipboardDocumentListIcon className="w-5 h-5" />}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredAssignments.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        {a.className} &bull; {a.type}
                      </span>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                        {a.name}
                      </h2>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${getStatusBadge(a.status)}`}>
                      {a.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Teacher: {a.teacher} &bull; Due {new Date(a.dueDate).toLocaleDateString()} &bull; Max {a.totalPoints} pts
                  </p>
                  {a.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {a.description}
                    </p>
                  )}
                  {a.status === "Graded" && (
                    <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 p-3 text-xs space-y-1">
                      <p className="font-bold text-emerald-800 dark:text-emerald-300">
                        Grade: {a.grade} / {a.totalPoints}
                      </p>
                      {a.feedback && <p className="text-slate-600 dark:text-slate-300">{a.feedback}</p>}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPracticeAssignment(a)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 text-xs font-bold"
                    >
                      <SparklesIcon className="w-3.5 h-3.5" />
                      Interactive Warm-Up
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAssignment(a);
                        setShowDetailModal(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold"
                    >
                      <EyeIcon className="w-3.5 h-3.5" />
                      Details
                    </button>
                    {a.status !== "Graded" && (
                      <button
                        type="button"
                        onClick={() => handleOpenSubmissionModal(a)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                      >
                        <ArrowUpTrayIcon className="w-3.5 h-3.5" />
                        {a.status === "Submitted" ? "Update Submission" : "Submit Work"}
                      </button>
                    )}
                  </div>
                  <Link
                    href={`/admin/${adminSlug}?tab=coach&subject=${encodeURIComponent(a.className)}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <SparklesIcon className="w-3.5 h-3.5" />
                    Get Hint
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {showDetailModal && selectedAssignment && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setShowDetailModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 w-full max-w-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {selectedAssignment.name}
            </h2>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p><strong>Subject:</strong> {selectedAssignment.className}</p>
              <p><strong>Teacher:</strong> {selectedAssignment.teacher}</p>
              <p><strong>Due:</strong> {new Date(selectedAssignment.dueDate).toLocaleString()}</p>
              <p><strong>Description:</strong> {selectedAssignment.description || "No description provided."}</p>
              {selectedAssignment.submissionUrl && (
                <p>
                  <a
                    href={selectedAssignment.submissionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 underline"
                  >
                    <LinkIcon className="w-3.5 h-3.5" /> View Submitted File
                  </a>
                </p>
              )}
              {selectedAssignment.submissionContent && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 whitespace-pre-wrap">
                  {selectedAssignment.submissionContent}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submission Modal */}
      {showSubmissionModal && selectedAssignment && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setShowSubmissionModal(false)}
        >
          <form
            onSubmit={handleSubmitAssignment}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 w-full max-w-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Submit: {selectedAssignment.name}
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Written Answer / Notes
                </label>
                <textarea
                  rows={4}
                  value={submissionContentInput}
                  onChange={(e) => setSubmissionContentInput(e.target.value)}
                  placeholder="Write your solution or explanation here..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Attachment / Document Link (Optional)
                </label>
                <input
                  type="url"
                  value={submissionUrlInput}
                  onChange={(e) => setSubmissionUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSubmissionModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
              >
                {loading ? "Submitting..." : "Submit Assignment"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Interactive Assignment Warm-Up & Practice Modal */}
      {practiceAssignment && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setPracticeAssignment(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {practiceAssignment.className} &bull; Interactive Warm-Up
                </span>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {practiceAssignment.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPracticeAssignment(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Close
              </button>
            </div>

            {buildDefaultLessonActivities({
              id: practiceAssignment.id,
              title: `${practiceAssignment.className}: ${practiceAssignment.name}`,
              description: practiceAssignment.description,
            }).map((act) => (
              <ActivityRenderer
                key={act.id}
                activity={act}
                onComplete={async (evalRes, response) => {
                  try {
                    await fetch("/api/learning/activity/submit", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        companyId,
                        contextType: "SCHOOL",
                        activity: act,
                        response,
                      }),
                    });
                    if (evalRes.passed) {
                      showStatus("success", `Warm-up completed! +${evalRes.earnedPoints} XP earned.`);
                    }
                  } catch {}
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
