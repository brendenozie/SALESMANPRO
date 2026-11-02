"use client";

import CbcRemarkAssistant from "@/components/school/CbcRemarkAssistant";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  AcademicCapIcon,
  BookOpenIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ClipboardDocumentCheckIcon,
  PencilIcon,
  UsersIcon,
  PaperAirplaneIcon,
  ArrowPathIcon,
  SparklesIcon,
  ArrowDownTrayIcon,
  PrinterIcon,
} from "@heroicons/react/24/outline";

interface CourseItem {
  id: string;
  title: string;
  code?: string | null;
}

interface ClassroomItem {
  id: string;
  name: string;
}

interface AssessmentItem {
  id: string;
  name: string;
  type: "ASSIGNMENT" | "EXAM";
  maxScore: number;
}

interface StudentGradeRow {
  id: string;
  name: string;
  admissionNumber: string;
  currentClass: string;
  score: number | null;
  letterGrade: string | null;
  feedback: string;
  gradeId?: string | null;
}

interface TeachersGradesFeedbackPageProps {
  companyId: string;
  schoolSlug: string;
  companyName: string;
  teacherName: string;
}

export default function TeachersGradesFeedbackPage({
  companyId,
  schoolSlug,
  companyName,
  teacherName,
}: TeachersGradesFeedbackPageProps) {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomItem[]>([]);
  const [assessments, setAssessments] = useState<AssessmentItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [selectedClassId, setSelectedClassId] = useState<string>("All");
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>("");

  const [students, setStudents] = useState<StudentGradeRow[]>([]);
  const [marksheetState, setMarksheetState] = useState<
    Record<string, { score: string; feedback: string }>
  >({});

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Fetch live gradebook data
  const fetchGradebook = useCallback(async () => {
    if (!companyId) return;
    setIsLoading(true);

    try {
      const url = `/api/admin/grades?companyId=${encodeURIComponent(
        companyId,
      )}${
        selectedCourseId ? `&courseId=${encodeURIComponent(selectedCourseId)}` : ""
      }${
        selectedClassId && selectedClassId !== "All"
          ? `&classroomId=${encodeURIComponent(selectedClassId)}`
          : ""
      }${
        selectedAssessmentId
          ? `&assessmentId=${encodeURIComponent(selectedAssessmentId)}`
          : ""
      }`;

      const res = await fetch(url);
      const result = await res.json();

      if (result.success && result.data) {
        const data = result.data;
        setCourses(data.courses || []);
        setClassrooms(data.classrooms || []);
        setAssessments(data.assessments || []);

        // Set default course and assessment if not yet set
        if (!selectedCourseId && data.courses?.length > 0) {
          setSelectedCourseId(data.courses[0].id);
        }
        if (!selectedAssessmentId && data.assessments?.length > 0) {
          setSelectedAssessmentId(data.assessments[0].id);
        }

        const roster: StudentGradeRow[] = data.students || [];
        setStudents(roster);

        // Prepopulate marksheet inputs
        const initialInputs: Record<string, { score: string; feedback: string }> = {};
        roster.forEach((s) => {
          initialInputs[s.id] = {
            score: s.score !== null && s.score !== undefined ? String(s.score) : "",
            feedback: s.feedback || "",
          };
        });
        setMarksheetState(initialInputs);
      } else {
        toast.error(result.message || "Failed to load gradebook data.");
      }
    } catch (err: any) {
      console.error("[TEACHER_GRADES_FETCH_ERROR]", err);
      toast.error("Failed to load grades.");
    } finally {
      setIsLoading(false);
    }
  }, [companyId, selectedCourseId, selectedClassId, selectedAssessmentId]);

  useEffect(() => {
    fetchGradebook();
  }, [fetchGradebook]);

  // Handle score input change
  const handleScoreChange = (studentId: string, value: string) => {
    setMarksheetState((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { feedback: "" }),
        score: value,
      },
    }));
  };

  // Handle feedback text change
  const handleFeedbackChange = (studentId: string, value: string) => {
    setMarksheetState((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { score: "" }),
        feedback: value,
      },
    }));
  };

  // Auto-compute letter descriptor for UI badge
  const getScoreBadge = (scoreStr: string) => {
    if (!scoreStr || scoreStr.trim() === "") return { label: "Pending", color: "bg-slate-800 text-slate-400" };
    const num = parseFloat(scoreStr);
    if (isNaN(num)) return { label: "Invalid", color: "bg-rose-900/50 text-rose-300" };
    if (num >= 90) return { label: "A (Exceeding)", color: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" };
    if (num >= 80) return { label: "B (Meeting)", color: "bg-teal-500/20 text-teal-300 border border-teal-500/40" };
    if (num >= 70) return { label: "C (Approaching)", color: "bg-blue-500/20 text-blue-300 border border-blue-500/40" };
    if (num >= 50) return { label: "D (Pass)", color: "bg-amber-500/20 text-amber-300 border border-amber-500/40" };
    return { label: "E (Below)", color: "bg-rose-500/20 text-rose-300 border border-rose-500/40" };
  };

  // Real-time Marks Analytics
  const stats = useMemo(() => {
    let totalGraded = 0;
    let totalScoreSum = 0;

    students.forEach((s) => {
      const scoreVal = marksheetState[s.id]?.score;
      if (scoreVal && scoreVal.trim() !== "") {
        const num = parseFloat(scoreVal);
        if (!isNaN(num)) {
          totalGraded++;
          totalScoreSum += num;
        }
      }
    });

    const average = totalGraded > 0 ? (totalScoreSum / totalGraded).toFixed(1) : "—";
    const pending = Math.max(0, students.length - totalGraded);
    const completionRate = students.length > 0 ? Math.round((totalGraded / students.length) * 100) : 0;

    return { total: students.length, totalGraded, average, pending, completionRate };
  }, [students, marksheetState]);

  // Save all entered marks to the live database via POST /api/admin/grades
  const handleSaveMarks = async () => {
    if (!selectedCourseId) {
      toast.error("Please select a course first.");
      return;
    }

    setIsSaving(true);
    const toastId = toast.loading("Saving grades to database...");

    try {
      const recordsToSave = students
        .map((s) => {
          const entry = marksheetState[s.id];
          if (!entry || entry.score === "" || isNaN(parseFloat(entry.score))) {
            return null;
          }
          return {
            studentId: s.id,
            score: parseFloat(entry.score),
            comments: entry.feedback || undefined,
          };
        })
        .filter(Boolean);

      if (recordsToSave.length === 0) {
        toast.error("No valid scores entered to save.", { id: toastId });
        setIsSaving(false);
        return;
      }

      const activeAssessment = assessments.find((a) => a.id === selectedAssessmentId);

      const res = await fetch("/api/admin/grades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: selectedCourseId,
          assessmentId: selectedAssessmentId || undefined,
          assessmentType: activeAssessment?.type || "ASSIGNMENT",
          records: recordsToSave,
        }),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || "Failed to save grades.");
      }

      toast.success(
        `Successfully saved marks for ${recordsToSave.length} students!`,
        { id: toastId },
      );
      await fetchGradebook();
    } catch (err: any) {
      console.error("[SAVE_GRADES_ERROR]", err);
      toast.error(err.message || "Failed to save grades.", { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  const selectedAssessment = assessments.find((a) => a.id === selectedAssessmentId);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-900 text-slate-100 min-h-screen font-sans">
      <Toaster position="top-right" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-800/40 p-6 rounded-3xl border border-slate-700/60 backdrop-blur-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="h-2 w-8 bg-indigo-500 rounded-full" />
            <span className="text-indigo-400 text-xs font-bold uppercase tracking-widest">
              Live Classroom Marksheet & Grading
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Academic <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">Grades & Assessment</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {companyName} • Educator: <span className="font-semibold text-slate-200">{teacherName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Export Broadsheet CSV */}
          <button
            onClick={() => {
              const url = `/api/admin/cbc/broadsheet?companyId=${encodeURIComponent(
                companyId
              )}&class=${encodeURIComponent(selectedClassId)}&format=csv`;
              window.open(url, "_blank");
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-600 transition"
            title="Download Official Classroom CBC Broadsheet (CSV)"
          >
            <ArrowDownTrayIcon className="h-4 w-4 text-emerald-400" />
            Broadsheet CSV
          </button>

          {/* Batch Print All Report Cards */}
          <a
            href={`/school/${schoolSlug}/report-card/class/${encodeURIComponent(
              selectedClassId !== "All" ? selectedClassId : "All"
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-600 transition"
            title="Print All Report Cards for this class stream"
          >
            <PrinterIcon className="h-4 w-4 text-purple-400" />
            Batch Print Cards
          </a>

          <button
            onClick={fetchGradebook}
            disabled={isLoading}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl border border-slate-600 transition"
          >
            <ArrowPathIcon className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={handleSaveMarks}
            disabled={isSaving}
            className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-500/20 transition disabled:opacity-50"
          >
            <PaperAirplaneIcon className="h-4 w-4" />
            {isSaving ? "Saving..." : "Save All Marks"}
          </button>
        </div>
      </div>

      {/* Control Selector Bar: Course, Classroom, Assessment */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-800/60 p-4 rounded-2xl border border-slate-700">
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <BookOpenIcon className="h-4 w-4 text-indigo-400" /> Learning Area / Course
          </label>
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
          >
            {courses.length === 0 ? (
              <option value="">No courses created</option>
            ) : (
              courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title} {course.code ? `(${course.code})` : ""}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <UsersIcon className="h-4 w-4 text-emerald-400" /> Class / Roster
          </label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
          >
            <option value="All">All Students in School</option>
            {classrooms.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <ClipboardDocumentCheckIcon className="h-4 w-4 text-purple-400" /> Assessment / Task
          </label>
          <select
            value={selectedAssessmentId}
            onChange={(e) => setSelectedAssessmentId(e.target.value)}
            className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
          >
            {assessments.length === 0 ? (
              <option value="">Standard Term Assessment</option>
            ) : (
              assessments.map((ass) => (
                <option key={ass.id} value={ass.id}>
                  [{ass.type}] {ass.name} (Max: {ass.maxScore})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700 flex items-center gap-3">
          <div className="p-3 bg-indigo-500/10 text-indigo-400 rounded-xl">
            <UsersIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Total Students</p>
            <p className="text-2xl font-black text-white">{stats.total}</p>
          </div>
        </div>

        <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700 flex items-center gap-3">
          <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl">
            <CheckCircleIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Graded Marks</p>
            <p className="text-2xl font-black text-emerald-400">{stats.totalGraded}</p>
          </div>
        </div>

        <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700 flex items-center gap-3">
          <div className="p-3 bg-purple-500/10 text-purple-400 rounded-xl">
            <ChartBarIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Class Average</p>
            <p className="text-2xl font-black text-purple-400">{stats.average}%</p>
          </div>
        </div>

        <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700 flex items-center gap-3">
          <div className="p-3 bg-amber-500/10 text-amber-400 rounded-xl">
            <PencilIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Completion</p>
            <p className="text-2xl font-black text-amber-400">{stats.completionRate}%</p>
          </div>
        </div>
      </div>

      {/* Marksheet Table */}
      <div className="bg-slate-800/40 rounded-3xl border border-slate-700 overflow-hidden shadow-2xl">
        {isLoading ? (
          <div className="p-12 text-center text-slate-400">
            <ArrowPathIcon className="h-8 w-8 animate-spin mx-auto text-indigo-400 mb-2" />
            <p className="text-sm font-semibold">Loading student marksheet from database...</p>
          </div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <AcademicCapIcon className="h-10 w-10 mx-auto text-slate-600 mb-2" />
            <p className="text-lg font-bold text-slate-300">No students found</p>
            <p className="text-xs text-slate-500 mt-1">
              Select another class or ensure students are assigned to this school.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-800/80 border-b border-slate-700 text-slate-400 text-xs font-bold uppercase tracking-wider">
                  <th className="py-4 px-6">#</th>
                  <th className="py-4 px-6">Student Name</th>
                  <th className="py-4 px-6">Adm No.</th>
                  <th className="py-4 px-6">Class</th>
                  <th className="py-4 px-6 w-48">Score ({selectedAssessment?.maxScore || 100}) & Rubric</th>
                  <th className="py-4 px-6 text-center">Grade / Level</th>
                  <th className="py-4 px-6">Teacher Comments / Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60 text-sm">
                {students.map((student, idx) => {
                  const currentScore = marksheetState[student.id]?.score || "";
                  const badge = getScoreBadge(currentScore);

                  return (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-4 px-6 text-slate-500 font-mono text-xs">
                        {idx + 1}
                      </td>
                      <td className="py-4 px-6 font-semibold text-white">
                        {student.name}
                      </td>
                      <td className="py-4 px-6 text-slate-400 font-mono text-xs">
                        {student.admissionNumber}
                      </td>
                      <td className="py-4 px-6 text-slate-300 text-xs">
                        {student.currentClass}
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex flex-col gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max={selectedAssessment?.maxScore || 100}
                            placeholder="—"
                            value={currentScore}
                            onChange={(e) => handleScoreChange(student.id, e.target.value)}
                            className="w-24 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-center font-bold text-white outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          {/* 1-Touch CBC Rubric Fast-Grading Chips */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Level 4: Exceeding Expectation (90%)"
                              onClick={() => {
                                handleScoreChange(student.id, "90");
                                if (!marksheetState[student.id]?.feedback) {
                                  handleFeedbackChange(student.id, "Consistently exceeds curriculum learning expectations.");
                                }
                              }}
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950/80 hover:bg-emerald-700 text-emerald-300 border border-emerald-600/50 transition cursor-pointer"
                            >
                              EE 90%
                            </button>
                            <button
                              type="button"
                              title="Level 3: Meeting Expectation (75%)"
                              onClick={() => {
                                handleScoreChange(student.id, "75");
                                if (!marksheetState[student.id]?.feedback) {
                                  handleFeedbackChange(student.id, "Meets expected competency benchmarks.");
                                }
                              }}
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-950/80 hover:bg-blue-700 text-blue-300 border border-blue-600/50 transition cursor-pointer"
                            >
                              ME 75%
                            </button>
                            <button
                              type="button"
                              title="Level 2: Approaching Expectation (55%)"
                              onClick={() => {
                                handleScoreChange(student.id, "55");
                                if (!marksheetState[student.id]?.feedback) {
                                  handleFeedbackChange(student.id, "Approaching standard; needs guided practice.");
                                }
                              }}
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-950/80 hover:bg-amber-700 text-amber-300 border border-amber-600/50 transition cursor-pointer"
                            >
                              AE 55%
                            </button>
                            <button
                              type="button"
                              title="Level 1: Below Expectation (40%)"
                              onClick={() => {
                                handleScoreChange(student.id, "40");
                                if (!marksheetState[student.id]?.feedback) {
                                  handleFeedbackChange(student.id, "Needs targeted remedial revision.");
                                }
                              }}
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-950/80 hover:bg-rose-700 text-rose-300 border border-rose-600/50 transition cursor-pointer"
                            >
                              BE 40%
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6 text-center">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${badge.color}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Feedback or competency notes..."
                            value={marksheetState[student.id]?.feedback || ""}
                            onChange={(e) => handleFeedbackChange(student.id, e.target.value)}
                            className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-slate-200 outline-none focus:border-indigo-500"
                          />
                          <CbcRemarkAssistant
                            scoreNum={numScore}
                            currentFeedback={marksheetState[student.id]?.feedback || ""}
                            onSelectRemark={(remark) => handleFeedbackChange(student.id, remark)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
