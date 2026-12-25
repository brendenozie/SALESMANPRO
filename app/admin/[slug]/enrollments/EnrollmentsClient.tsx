"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  UsersIcon,
  ArrowLeftIcon,
  PlusCircleIcon,
  ArrowDownTrayIcon,
  MagnifyingGlassIcon,
  BellAlertIcon,
  ArrowPathIcon,
  TrashIcon,
  CheckCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export interface EnrollmentRow {
  id: string;
  courseId: string;
  courseTitle: string;
  courseCode: string;
  coursePrice: number;
  userId: string | null;
  learnerName: string;
  learnerEmail: string;
  progress: number;
  lessonsCompleted: number;
  status: string;
  enrolledAt: string;
  orderId: string | null;
  paymentStatus: string;
  orderAmount: number;
}

interface Props {
  slug: string;
  companyId: string;
  companyName: string;
  currency: string;
  initialEnrollments: EnrollmentRow[];
  courses: Array<{ id: string; title: string; code: string }>;
}

export default function EnrollmentsClient({
  slug,
  companyId,
  companyName,
  currency,
  initialEnrollments,
  courses,
}: Props) {
  const [rows, setRows] = useState<EnrollmentRow[]>(initialEnrollments);
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [progressBand, setProgressBand] = useState("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [enrolCourseId, setEnrolCourseId] = useState(courses[0]?.id || "");
  const [enrolEmail, setEnrolEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [runningAutoNudge, setRunningAutoNudge] = useState(false);

  const handleRunAutoNudge = async () => {
    setRunningAutoNudge(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/cron/lms-inactivity-nudge?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: "err", text: json.error || "Auto-nudge failed." });
        return;
      }
      setBanner({
        type: "ok",
        text: `Auto-nudge complete: scanned ${json.data?.scanned ?? 0} inactive enrolments, sent ${json.data?.nudged ?? 0} reminders.`,
      });
    } catch {
      setBanner({ type: "err", text: "Network error running auto-nudge." });
    } finally {
      setRunningAutoNudge(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q) {
        const hit =
          r.learnerName.toLowerCase().includes(q) ||
          r.learnerEmail.toLowerCase().includes(q) ||
          r.courseTitle.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (courseFilter !== "ALL" && r.courseId !== courseFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (progressBand === "STUCK" && !(r.progress < 10 && !["COMPLETED", "DROPPED"].includes(r.status))) return false;
      if (progressBand === "MID" && !(r.progress >= 10 && r.progress <= 50)) return false;
      if (progressBand === "NEAR" && !(r.progress > 50 && r.progress < 100)) return false;
      if (progressBand === "COMPLETE" && r.progress < 100) return false;
      return true;
    });
  }, [rows, search, courseFilter, statusFilter, progressBand]);

  const stats = useMemo(() => {
    return {
      total: rows.length,
      active: rows.filter((r) => r.status === "ENROLLED" || r.status === "IN_PROGRESS").length,
      completed: rows.filter((r) => r.status === "COMPLETED").length,
      stuck: rows.filter((r) => !["COMPLETED", "DROPPED"].includes(r.status) && r.progress < 10).length,
    };
  }, [rows]);

  const refreshList = async () => {
    const res = await fetch(`/api/lms/enrollments?companyId=${encodeURIComponent(companyId)}`);
    const json = await res.json();
    if (res.ok && json.success && Array.isArray(json.data)) {
      setRows(json.data);
    }
  };

  const handleManualEnrol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrolCourseId || !enrolEmail.trim()) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/lms/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: enrolCourseId,
          email: enrolEmail.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: "err", text: json.message || "Could not enrol learner." });
        return;
      }
      await refreshList();
      setEnrolEmail("");
      setShowModal(false);
      setBanner({ type: "ok", text: json.message || "Learner enrolled." });
    } catch {
      setBanner({ type: "err", text: "Network error enrolling learner." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (
    id: string,
    payload: { status?: string; resetProgress?: boolean; nudge?: boolean },
    successMsg: string
  ) => {
    setBusyId(id);
    setBanner(null);
    try {
      const res = await fetch("/api/lms/enrollments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, companyId, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: "err", text: json.message || "Action failed." });
        return;
      }
      if (!payload.nudge) {
        setRows((prev) =>
          prev.map((r) => {
            if (r.id !== id) return r;
            if (payload.resetProgress) return { ...r, progress: 0, lessonsCompleted: 0, status: "ENROLLED" };
            if (payload.status === "COMPLETED") return { ...r, status: "COMPLETED", progress: 100 };
            if (payload.status) return { ...r, status: payload.status };
            return r;
          })
        );
      }
      setBanner({ type: "ok", text: successMsg });
    } catch {
      setBanner({ type: "err", text: "Network error performing action." });
    } finally {
      setBusyId(null);
    }
  };

  const handleUnenrol = async (row: EnrollmentRow) => {
    if (!confirm(`Un-enrol ${row.learnerName} from "${row.courseTitle}"?`)) return;
    setBusyId(row.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/lms/enrollments?id=${encodeURIComponent(row.id)}&companyId=${encodeURIComponent(companyId)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({ type: "err", text: json.message || "Could not un-enrol learner." });
        return;
      }
      setRows((prev) => (json.data?.kept ? prev.map((r) => (r.id === row.id ? { ...r, status: "DROPPED" } : r)) : prev.filter((r) => r.id !== row.id)));
      setBanner({ type: "ok", text: `${row.learnerName} un-enrolled.` });
    } catch {
      setBanner({ type: "err", text: "Network error removing enrolment." });
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = () => {
    const header = ["Learner", "Email", "Course", "Progress %", "Status", "Payment", "Enrolled At"];
    const lines = filtered.map((r) => [
      `"${r.learnerName.replace(/"/g, '""')}"`,
      `"${r.learnerEmail.replace(/"/g, '""')}"`,
      `"${r.courseTitle.replace(/"/g, '""')}"`,
      r.progress,
      r.status,
      r.paymentStatus,
      new Date(r.enrolledAt).toISOString().slice(0, 10),
    ]);
    const csv = [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-enrollments.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 space-y-6 font-sans transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div>
          <Link
            href={`/admin/${slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline mb-2"
          >
            <ArrowLeftIcon className="w-4 h-4" /> Back to Dashboard
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <UsersIcon className="w-7 h-7 text-blue-600 dark:text-blue-400" />
            Enrolments &amp; Learner Progress
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{companyName}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={runningAutoNudge}
            onClick={handleRunAutoNudge}
            className="px-4 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 flex items-center gap-1.5 disabled:opacity-50"
          >
            <BellAlertIcon className="w-4 h-4" />
            {runningAutoNudge ? "Nudging..." : "Run Auto-Nudge (7d/14d)"}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5"
          >
            <ArrowDownTrayIcon className="w-4 h-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <PlusCircleIcon className="w-4 h-4" /> Manual Enrol
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between ${
            banner.type === "ok"
              ? "bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Enrolments", value: stats.total, cls: "text-slate-900 dark:text-white" },
          { label: "Active Learners", value: stats.active, cls: "text-blue-600 dark:text-blue-400" },
          { label: "Completed", value: stats.completed, cls: "text-emerald-600 dark:text-emerald-400" },
          { label: "Low Progress (<10%)", value: stats.stuck, cls: "text-amber-600 dark:text-amber-400" },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {k.label}
            </p>
            <p className={`text-2xl font-extrabold mt-1 ${k.cls}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative">
            <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search learner or course..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          >
            <option value="ALL">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="ENROLLED">Enrolled (Not started)</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="DROPPED">Dropped</option>
          </select>
          <select
            value={progressBand}
            onChange={(e) => setProgressBand(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          >
            <option value="ALL">All Progress Bands</option>
            <option value="STUCK">&lt; 10% (Needs Attention)</option>
            <option value="MID">10% – 50%</option>
            <option value="NEAR">51% – 99%</option>
            <option value="COMPLETE">100% Completed</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Learner</th>
                <th className="py-3 px-4 font-semibold">Course</th>
                <th className="py-3 px-4 font-semibold">Progress</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Payment</th>
                <th className="py-3 px-4 font-semibold">Enrolled</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No enrolments match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900 dark:text-white">{r.learnerName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.learnerEmail || "No email"}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">{r.courseTitle}</p>
                      <p className="text-[11px] text-slate-400">{r.courseCode}</p>
                    </td>
                    <td className="py-3 px-4 min-w-[130px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-purple-600 dark:bg-purple-500 rounded-full"
                            style={{ width: `${Math.min(100, Math.max(0, r.progress))}%` }}
                          />
                        </div>
                        <span className="font-bold text-slate-800 dark:text-slate-200 w-9 text-right">
                          {r.progress}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                            : r.status === "DROPPED"
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                            : "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {r.orderAmount > 0 ? `${currency} ${r.orderAmount.toLocaleString()} (${r.paymentStatus})` : r.paymentStatus}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                      {new Date(r.enrolledAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleAction(r.id, { nudge: true }, `Re-engagement reminder sent to ${r.learnerName}`)}
                          className="p-1.5 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/30"
                          title="Send Re-engagement Reminder"
                        >
                          <BellAlertIcon className="w-4 h-4" />
                        </button>
                        {r.status !== "COMPLETED" && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleAction(r.id, { status: "COMPLETED" }, `${r.learnerName} marked as completed`)}
                            className="p-1.5 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30"
                            title="Mark Completed"
                          >
                            <CheckCircleIcon className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleAction(r.id, { resetProgress: true }, `Progress reset for ${r.learnerName}`)}
                          className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30"
                          title="Reset Progress"
                        >
                          <ArrowPathIcon className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleUnenrol(r)}
                          className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                          title="Un-enrol Learner"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Enrol Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Manual Learner Enrolment</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                <XMarkIcon className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleManualEnrol} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Course</label>
                <select
                  value={enrolCourseId}
                  onChange={(e) => setEnrolCourseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  required
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Learner Email (registered user)
                </label>
                <input
                  type="email"
                  value={enrolEmail}
                  onChange={(e) => setEnrolEmail(e.target.value)}
                  placeholder="learner@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {submitting ? "Enrolling..." : "Enrol Learner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
