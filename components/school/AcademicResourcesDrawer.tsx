"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  XMarkIcon,
  BookOpenIcon,
  DocumentTextIcon,
  AcademicCapIcon,
  PuzzlePieceIcon,
  ClipboardDocumentListIcon,
  CheckCircleIcon,
  ArrowDownTrayIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

interface AcademicResourcesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  slug: string;
  title: string;
  courseId?: string;
  academicLevelId?: string;
  classroomId?: string;
}

type ResourceTab = "lessons" | "schemes" | "exams" | "assignments" | "playgroup";

export default function AcademicResourcesDrawer({
  isOpen,
  onClose,
  companyId,
  slug,
  title,
  courseId,
  academicLevelId,
  classroomId,
}: AcademicResourcesDrawerProps) {
  const [activeTab, setActiveTab] = useState<ResourceTab>("lessons");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadResources = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ companyId, slug });
      if (courseId) qs.set("courseId", courseId);
      if (academicLevelId) qs.set("academicLevelId", academicLevelId);
      if (classroomId) qs.set("classroomId", classroomId);
      const res = await fetch(`/api/school/academic-resources?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      }
    } catch {
      // Ignore transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setStatusMsg(null);
      loadResources();
    }
  }, [isOpen, courseId, academicLevelId, classroomId]);

  const handleApprove = async (approvalId: string) => {
    try {
      const res = await fetch("/api/school/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPROVE_ACTION",
          companyId,
          slug,
          approvalId,
          decision: "APPROVED",
        }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg("Approved & published successfully!");
        loadResources();
      }
    } catch {}
  };

  const handleDownloadPdf = async (
    documentType: string,
    sourceId?: string,
    sampleData?: any
  ) => {
    try {
      const res = await fetch("/api/school/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "EXPORT_DOCUMENT_PDF",
          companyId,
          slug,
          documentType,
          sourceId,
          sampleData,
        }),
      });
      const json = await res.json();
      if (json.success && json.pdfBase64) {
        const link = document.createElement("a");
        link.href = `data:application/pdf;base64,${json.pdfBase64}`;
        link.download = json.fileName || `${documentType.toLowerCase()}.pdf`;
        link.click();
      }
    } catch {}
  };

  if (!isOpen) return null;

  const tabs: Array<{ id: ResourceTab; label: string; count: number }> = [
    { id: "lessons", label: "Lesson Plans", count: data?.lessonPlans?.length || 0 },
    { id: "schemes", label: "Schemes of Work", count: data?.schemesOfWork?.length || 0 },
    { id: "exams", label: "Exams & Marking", count: data?.exams?.length || 0 },
    { id: "assignments", label: "Remedial / Work", count: data?.assignments?.length || 0 },
    { id: "playgroup", label: "Playgroup Packs", count: data?.playgroupPacks?.length || 0 },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Contextual Academic Resources
            </p>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/admin/${slug}/ai-studio`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
            >
              <SparklesIcon className="w-4 h-4" />
              Open AI Studio
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                activeTab === t.id
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="mx-5 mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <p className="text-xs text-slate-500">Loading linked school resources...</p>
          ) : (
            <>
              {activeTab === "lessons" &&
                ((data?.lessonPlans || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No lesson plans linked yet.</p>
                ) : (
                  (data?.lessonPlans || []).map((lp: any) => (
                    <div
                      key={lp.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <BookOpenIcon className="w-4 h-4 text-indigo-600" />
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {lp.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              lp.isPublished
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {lp.isPublished ? "Published" : "Pending Approval"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {lp.courseTitle || "Course"} • {lp.duration || 40} mins
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {lp.courseId && (
                          <Link
                            href={`/admin/${slug}/courses/${lp.courseId}/courseCurriculum`}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                          >
                            Edit Lesson
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf("LESSON_PLAN", lp.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                        >
                          <ArrowDownTrayIcon className="w-3.5 h-3.5" />
                          PDF
                        </button>
                        {data?.canApprove && lp.approvalId && !lp.isPublished && (
                          <button
                            type="button"
                            onClick={() => handleApprove(lp.approvalId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                          >
                            <CheckCircleIcon className="w-3.5 h-3.5" />
                            Approve
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ))}

              {activeTab === "schemes" &&
                ((data?.schemesOfWork || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No schemes of work generated yet.</p>
                ) : (
                  (data?.schemesOfWork || []).map((sw: any) => (
                    <div
                      key={sw.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <DocumentTextIcon className="w-4 h-4 text-indigo-600" />
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {sw.title}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">
                            {sw.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Created {new Date(sw.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf("SCHEME_OF_WORK", undefined, sw.result)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                        >
                          <ArrowDownTrayIcon className="w-3.5 h-3.5" />
                          Scheme PDF
                        </button>
                        {data?.canApprove && sw.approvalId && (
                          <button
                            type="button"
                            onClick={() => handleApprove(sw.approvalId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                          >
                            <CheckCircleIcon className="w-3.5 h-3.5" />
                            Approve
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ))}

              {activeTab === "exams" &&
                ((data?.exams || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No examinations linked yet.</p>
                ) : (
                  (data?.exams || []).map((ex: any) => (
                    <div
                      key={ex.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <AcademicCapIcon className="w-4 h-4 text-indigo-600" />
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {ex.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              ex.isPublished
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {ex.isPublished ? "Published" : "Draft"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {ex.courseTitle || "Course"} • {ex.academicLevelName || "Grade"} •{" "}
                          {ex.questionCount} questions ({ex.totalPoints} pts)
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf("EXAM_PAPER", ex.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                        >
                          Paper PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf("MARKING_SCHEME", ex.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                        >
                          Marking PDF
                        </button>
                        {data?.canApprove && ex.approvalId && !ex.isPublished && (
                          <button
                            type="button"
                            onClick={() => handleApprove(ex.approvalId)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ))}

              {activeTab === "assignments" &&
                ((data?.assignments || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No assignments or remedial tasks linked yet.</p>
                ) : (
                  (data?.assignments || []).map((a: any) => (
                    <div
                      key={a.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <ClipboardDocumentListIcon className="w-4 h-4 text-indigo-600" />
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {a.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              a.status === "Published"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {a.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {a.courseTitle || "Course"} • {a.questionCount} questions • Max{" "}
                          {a.maxGrade} pts
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf("WORKSHEET", a.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                        >
                          Worksheet PDF
                        </button>
                        {a.approvalId && a.status !== "Published" && (
                          <button
                            type="button"
                            onClick={() => handleApprove(a.approvalId)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                          >
                            Publish
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ))}

              {activeTab === "playgroup" &&
                ((data?.playgroupPacks || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No playgroup activity packs linked yet.</p>
                ) : (
                  (data?.playgroupPacks || []).map((p: any) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <PuzzlePieceIcon className="w-4 h-4 text-indigo-600" />
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {p.typeIcon || "🎯"} {p.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {p.typeName || "Activity"} • {p.classroomName || "Class-wide"}
                        </p>
                      </div>
                      {p.activityId && (
                        <Link
                          href={`/admin/${slug}/play/activity/${p.activityId}`}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                        >
                          Open Interactive Player
                        </Link>
                      )}
                    </div>
                  ))
                ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
