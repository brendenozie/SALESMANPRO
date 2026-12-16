"use client";

import React, { useEffect, useState } from "react";
import { ClipboardDocumentCheckIcon, CheckCircleIcon, SparklesIcon } from "@heroicons/react/24/outline";

interface BulkMarkingWorkspaceProps {
  companyId: string;
  slug: string;
}

const COMPETENCY_OPTIONS: Array<{ category: "ACADEMIC" | "PRACTICAL" | "PERSONAL"; key: string }> = [
  { category: "ACADEMIC", key: "Numeracy & Problem-Solving" },
  { category: "ACADEMIC", key: "Reading & Comprehension" },
  { category: "ACADEMIC", key: "Critical Thinking" },
  { category: "PRACTICAL", key: "Creativity & Application" },
  { category: "PRACTICAL", key: "Collaboration & Research" },
  { category: "PERSONAL", key: "Responsibility & Leadership" },
  { category: "PERSONAL", key: "Teamwork & Participation" },
];

export default function BulkMarkingAndCompetencyWorkspace({
  companyId,
  slug,
}: BulkMarkingWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<"marks" | "competencies">("marks");
  const [courses, setCourses] = useState<any[]>([]);
  const [terms, setTerms] = useState<any[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedTermId, setSelectedTermId] = useState("");
  const [roster, setRoster] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<
    Record<string, { score: string; status: string; comments: string }>
  >({});
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Competency state
  const [compStudentId, setCompStudentId] = useState("");
  const [compKey, setCompKey] = useState(COMPETENCY_OPTIONS[0].key);
  const [compRating, setCompRating] = useState("ME");
  const [compEvidence, setCompEvidence] = useState("");

  const loadRoster = async (courseId?: string, termId?: string) => {
    const qs = new URLSearchParams({ companyId, slug });
    if (courseId) qs.set("courseId", courseId);
    if (termId) qs.set("termId", termId);
    const res = await fetch(`/api/school/grades/bulk?${qs.toString()}`);
    const json = await res.json();
    if (json.success) {
      const d = json.data;
      setCourses(d.courses || []);
      setTerms(d.terms || []);
      if (!courseId && d.courses?.[0]?.id) {
        setSelectedCourseId(d.courses[0].id);
      }
      if (!termId && d.terms?.[0]?.id) {
        setSelectedTermId(d.terms[0].id);
      }
      const rows = d.roster || [];
      setRoster(rows);
      if (!compStudentId && rows[0]?.studentId) {
        setCompStudentId(rows[0].studentId);
      }
      const nextDrafts: Record<string, { score: string; status: string; comments: string }> = {};
      for (const r of rows) {
        nextDrafts[r.studentId] = {
          score: r.grade ? String(r.grade.score) : "",
          status: r.grade?.assessmentStatus || "ASSESSED",
          comments: r.grade?.comments || "",
        };
      }
      setDrafts(nextDrafts);
    }
  };

  useEffect(() => {
    if (companyId) loadRoster(selectedCourseId || undefined, selectedTermId || undefined);
  }, [companyId, selectedCourseId, selectedTermId]);

  const handleSaveMarks = async () => {
    if (!selectedCourseId) return;
    const entries = roster
      .filter((r) => {
        const d = drafts[r.studentId];
        return d && (d.score !== "" || d.status !== "ASSESSED");
      })
      .map((r) => {
        const d = drafts[r.studentId];
        return {
          studentId: r.studentId,
          existingGradeId: r.grade?.id,
          score: Number(d.score || 0),
          maxScore: 100,
          assessmentStatus: d.status,
          comments: d.comments,
        };
      });

    if (entries.length === 0) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/school/grades/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          slug,
          courseId: selectedCourseId,
          termId: selectedTermId || undefined,
          entries,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg(json.message);
        await loadRoster(selectedCourseId, selectedTermId);
      } else {
        setStatusMsg(json.error || json.message || "Failed to save marks");
      }
    } catch {}
    setSaving(false);
  };

  const handleSaveCompetency = async () => {
    if (!compStudentId) return;
    const chosen = COMPETENCY_OPTIONS.find((o) => o.key === compKey) || COMPETENCY_OPTIONS[0];
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/school/competencies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          slug,
          studentId: compStudentId,
          termId: selectedTermId || undefined,
          category: chosen.category,
          competencyKey: chosen.key,
          rating: compRating,
          teacherEvidence: compEvidence,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg(`Recorded "${chosen.key}" (${compRating}) for student.`);
        setCompEvidence("");
      } else {
        setStatusMsg(json.error || json.message || "Failed to save competency");
      }
    } catch {}
    setSaving(false);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <ClipboardDocumentCheckIcon className="w-3.5 h-3.5" />
            Teacher Assessment Workspace
          </span>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Bulk Mark Entry & Competency Assessment
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("marks")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
              activeTab === "marks"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            Bulk Marks & Status
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("competencies")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
              activeTab === "competencies"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            Competencies
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircleIcon className="w-4 h-4 shrink-0" />
          {statusMsg}
        </div>
      )}

      {activeTab === "marks" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <select
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold"
            >
              <option value="">All / Current Term</option>
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.lifecycleStatus || "OPEN"})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={saving || roster.length === 0}
              onClick={handleSaveMarks}
              className="ml-auto px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
            >
              {saving ? "Saving..." : "Save Class Marks"}
            </button>
          </div>

          {roster.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No students assigned to this course/classroom yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="text-left py-2 pr-3 font-bold">Student</th>
                    <th className="text-left py-2 px-2 font-bold">Status</th>
                    <th className="text-left py-2 px-2 font-bold">Score (/100)</th>
                    <th className="text-left py-2 pl-2 font-bold">Teacher Comment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {roster.slice(0, 20).map((r) => {
                    const d = drafts[r.studentId] || {
                      score: "",
                      status: "ASSESSED",
                      comments: "",
                    };
                    return (
                      <tr key={r.studentId}>
                        <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {r.studentName}
                          {r.grade?.isPublished && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Published (Audited)
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={d.status}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [r.studentId]: { ...d, status: e.target.value },
                              }))
                            }
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                          >
                            <option value="ASSESSED">ASSESSED</option>
                            <option value="ABSENT">ABSENT</option>
                            <option value="EXEMPTED">EXEMPTED</option>
                            <option value="INCOMPLETE">INCOMPLETE</option>
                            <option value="NOT_ASSESSED">NOT_ASSESSED</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={d.status !== "ASSESSED"}
                            value={d.score}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [r.studentId]: { ...d, score: e.target.value },
                              }))
                            }
                            placeholder="0-100"
                            className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs disabled:opacity-40"
                          />
                        </td>
                        <td className="py-1.5 pl-2">
                          <input
                            type="text"
                            value={d.comments}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [r.studentId]: { ...d, comments: e.target.value },
                              }))
                            }
                            placeholder="Feedback or remark..."
                            className="w-full min-w-[160px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Student</label>
            <select
              value={compStudentId}
              onChange={(e) => setCompStudentId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              {roster.map((r) => (
                <option key={r.studentId} value={r.studentId}>
                  {r.studentName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Competency</label>
            <select
              value={compKey}
              onChange={(e) => setCompKey(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              {COMPETENCY_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  [{o.category}] {o.key}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Rating</label>
            <select
              value={compRating}
              onChange={(e) => setCompRating(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-bold"
            >
              <option value="EE">EE — Exceeding Expectation / Advanced</option>
              <option value="ME">ME — Meeting Expectation / Proficient</option>
              <option value="AE">AE — Approaching Expectation / Developing</option>
              <option value="BE">BE — Below Expectation / Emerging</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Teacher Evidence / Observation</label>
            <input
              type="text"
              value={compEvidence}
              onChange={(e) => setCompEvidence(e.target.value)}
              placeholder="e.g., Demonstrated fraction equivalence in group lab"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="button"
              disabled={saving || !compStudentId}
              onClick={handleSaveCompetency}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
            >
              <SparklesIcon className="w-4 h-4" />
              Save Verified Competency
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
