"use client";

import React, { useState, useEffect } from "react";
import {
  FiZap as Sparkles,
  FiBookOpen as BookOpen,
  FiCheckSquare as ClipboardCheck,
  FiFileText as FileText,
  FiCheckCircle as CheckCircle2,
  FiXCircle as XCircle,
  FiClock as Clock,
  FiAward as GraduationCap,
  FiCreditCard as Wallet,
  FiBell as Bell,
  FiBarChart2 as BarChart3,
  FiSend as Send,
  FiDownload as Download,
  FiLayers as Layers,
  FiUsers as Users,
  FiAlertTriangle as AlertTriangle,
  FiPlay as Play,
  FiRefreshCw as RefreshCw,
} from "react-icons/fi";
import { useAICredits } from "@/hooks/useAI";
import toast, { Toaster } from "react-hot-toast";
import Link from "next/link";
import StudentLearningCompanion from "@/components/school/ai/StudentLearningCompanion";
import ActivityRenderer from "@/components/learning/ActivityRenderer";
import LessonActivityAuthoringEditor from "@/components/learning/LessonActivityAuthoringEditor";
import { LearningActivityDefinition } from "@/lib/learning-engine/activityEngine";
import { buildDeterministicActivityFromObjective } from "@/lib/learning-engine/activityIntelligence";

interface Props {
  companyId: string;
  slug?: string;
  onSwitchToGeneralStudio?: () => void;
}

type CommandCentreTab =
  | "assistant"
  | "workspace"
  | "approvals"
  | "learning"
  | "insights";

type WorkspaceTool =
  | "lesson_plan"
  | "scheme_of_work"
  | "exam_paper"
  | "remedial_assignment"
  | "playgroup_activity"
  | "finance_invoices"
  | "parent_notification";

export default function SchoolAcademicAIStudio({
  companyId,
  slug = "school",
  onSwitchToGeneralStudio,
}: Props) {
  const [activeTab, setActiveTab] = useState<CommandCentreTab>("assistant");
  const [activeTool, setActiveTool] = useState<WorkspaceTool>("lesson_plan");
  const [loading, setLoading] = useState<boolean>(false);
  const [stateData, setStateData] = useState<any>(null);

  // Natural Language Assistant State
  const [commandInput, setCommandInput] = useState<string>("");
  const [assistantHistory, setAssistantHistory] = useState<
    Array<{
      role: "user" | "assistant";
      text: string;
      intent?: string;
      result?: any;
    }>
  >([]);

  // Workspace Form State
  const [subject, setSubject] = useState<string>("Science");
  const [gradeLevel, setGradeLevel] = useState<string>("Grade 5");
  const [topic, setTopic] = useState<string>("Photosynthesis and Plant Nutrition");
  const [durationMinutes, setDurationMinutes] = useState<number>(40);
  const [totalMarks, setTotalMarks] = useState<number>(30);
  const [termName, setTermName] = useState<string>("Term 1");
  const [weeksCount, setWeeksCount] = useState<number>(8);
  const [audienceType, setAudienceType] = useState<string>("ALL_PARENTS");
  const [playgroupCategory, setPlaygroupCategory] = useState<string>("weekly-pack");
  const [playgroupAgeGroup, setPlaygroupAgeGroup] = useState<string>("EARLY_YEARS");
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<string>("");
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [selectedAcademicLevelId, setSelectedAcademicLevelId] = useState<string>("");
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>("");
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [submitForApproval, setSubmitForApproval] = useState<boolean>(true);
  const [workspaceResult, setWorkspaceResult] = useState<any>(null);
  const [draftActivities, setDraftActivities] = useState<LearningActivityDefinition[]>([]);
  const [showLivePreview, setShowLivePreview] = useState<boolean>(true);
  const [savingLessonActivities, setSavingLessonActivities] = useState<boolean>(false);
  const [audiencePreview, setAudiencePreview] = useState<any>(null);

  // Interactive Concept Creator State
  const [conceptSubject, setConceptSubject] = useState<string>("");
  const [conceptGrade, setConceptGrade] = useState<string>("");
  const [conceptCourseId, setConceptCourseId] = useState<string>("");
  const [conceptAcademicLevelId, setConceptAcademicLevelId] = useState<string>("");
  const [conceptTopic, setConceptTopic] = useState<string>("Fractions & Equivalent Parts");
  const [conceptPackage, setConceptPackage] = useState<any>(null);

  const { data: creditsData } = useAICredits();

  useEffect(() => {
    loadCommandCentreState();
  }, [companyId, slug]);

  async function loadCommandCentreState() {
    try {
      const qs = new URLSearchParams();
      if (companyId) qs.set("companyId", companyId);
      if (slug) qs.set("slug", slug);
      const res = await fetch(`/api/school/ai/command?${qs.toString()}`);
      const data = await res.json();
      if (data.success) {
        setStateData(data);
        if (!selectedAcademicYearId && data.academicYears?.[0]?.id) {
          setSelectedAcademicYearId(data.academicYears[0].id);
        }
        if (!selectedTermId && data.terms?.[0]?.id) {
          setSelectedTermId(data.terms[0].id);
          setTermName(data.terms[0].name || "Term 1");
        }
        if (!selectedAcademicLevelId && data.academicLevels?.[0]?.id) {
          setSelectedAcademicLevelId(data.academicLevels[0].id);
          setGradeLevel(data.academicLevels[0].name || "");
        }
        if (!selectedClassroomId && data.classrooms?.[0]?.id) {
          setSelectedClassroomId(data.classrooms[0].id);
        }
        if (!selectedCourseId && data.courses?.[0]?.id) {
          setSelectedCourseId(data.courses[0].id);
          setSubject(data.courses[0].title || "");
        }
        if (!conceptAcademicLevelId && data.academicLevels?.[0]?.id) {
          setConceptAcademicLevelId(data.academicLevels[0].id);
          setConceptGrade(data.academicLevels[0].name || "");
        }
        if (!conceptCourseId && data.courses?.[0]?.id) {
          setConceptCourseId(data.courses[0].id);
          setConceptSubject(data.courses[0].title || "");
        }
      }
    } catch (e) {
      console.error("Failed to load School AI Command Centre state:", e);
    }
  }

  async function handleNaturalCommand(presetCommand?: string) {
    const instruction = (presetCommand || commandInput).trim();
    if (!instruction) return;

    setCommandInput("");
    setAssistantHistory((prev) => [...prev, { role: "user", text: instruction }]);
    setLoading(true);

    try {
      const res = await fetch("/api/school/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "NATURAL_COMMAND",
          companyId,
          slug,
          instruction,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || "Command execution failed");
        setAssistantHistory((prev) => [
          ...prev,
          { role: "assistant", text: `⚠️ Error: ${data.error || "Operation failed"}` },
        ]);
      } else {
        toast.success("AI instruction executed!");
        setAssistantHistory((prev) => [
          ...prev,
          {
            role: "assistant",
            text: data.reply,
            intent: data.intent,
            result: data.result,
          },
        ]);
        setWorkspaceResult(data.result);
        loadCommandCentreState();
      }
    } catch (err: any) {
      toast.error(err.message || "Network error");
    } finally {
      setLoading(false);
    }
  }

  async function handleWorkspaceAction() {
    setLoading(true);
    try {
      let payload: any = {
        companyId,
        slug,
        subject,
        gradeLevel,
        topic,
        academicYearId: selectedAcademicYearId || undefined,
        termId: selectedTermId || undefined,
        academicLevelId: selectedAcademicLevelId || undefined,
        classroomId: selectedClassroomId || undefined,
        courseId: selectedCourseId || undefined,
      };

      if (activeTool === "lesson_plan") {
        payload = {
          ...payload,
          action: "CREATE_LESSON_PLAN",
          duration: durationMinutes,
          saveToCourse: true,
          submitForApproval,
        };
      } else if (activeTool === "scheme_of_work") {
        payload = {
          ...payload,
          action: "CREATE_SCHEME_OF_WORK",
          term: termName,
          weeksCount,
          submitForApproval,
        };
      } else if (activeTool === "exam_paper") {
        payload = {
          ...payload,
          action: "CREATE_EXAM",
          durationMinutes,
          totalMarks,
        };
      } else if (activeTool === "remedial_assignment") {
        payload = {
          ...payload,
          action: "CREATE_REMEDIAL_ASSIGNMENT",
          examId: selectedExamId || undefined,
          thresholdPercentage: 50,
        };
      } else if (activeTool === "playgroup_activity") {
        payload = {
          companyId,
          slug,
          action: "CREATE_PLAYGROUP_ACTIVITY",
          theme: topic,
          activityCategory: playgroupCategory,
          ageGroup: playgroupAgeGroup,
          classroomId: selectedClassroomId || undefined,
          saveToDatabase: true,
          assignToTarget: true,
        };
      } else if (activeTool === "finance_invoices") {
        payload = {
          companyId,
          slug,
          action: "STAGE_FEE_INVOICES",
          termId: selectedTermId || undefined,
          academicLevelId: selectedAcademicLevelId || undefined,
          classroomId: selectedClassroomId || undefined,
        };
      } else if (activeTool === "parent_notification") {
        payload = {
          companyId,
          slug,
          action: "STAGE_COMMUNICATION",
          topic,
          audienceType,
          academicLevelId: selectedAcademicLevelId || undefined,
          classroomId: selectedClassroomId || undefined,
          channels: ["IN_APP", "WHATSAPP", "SMS"],
        };
      }

      const res = await fetch("/api/school/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || "Workspace generation failed");
      } else {
        setWorkspaceResult(data.result);
        const derived = buildDeterministicActivityFromObjective({
          title:
            data.result?.lessonPlan?.title ||
            data.result?.assessment?.title ||
            data.result?.assignment?.title ||
            data.result?.schemeOfWork?.title ||
            topic,
          subject,
          topic,
          gradeLevel,
          preferredType:
            activeTool === "exam_paper" || activeTool === "remedial_assignment"
              ? "MULTIPLE_CHOICE"
              : undefined,
        });
        setDraftActivities([derived]);
        toast.success(
          data.result?.requiresApproval
            ? "Generated and queued in Pending Approvals!"
            : "Generated and saved to school database!",
        );
        loadCommandCentreState();
      }
    } catch (e: any) {
      toast.error(e.message || "Error");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveActivitiesToLesson() {
    const targetLessonId = workspaceResult?.savedLessonId;
    if (!targetLessonId || draftActivities.length === 0) return;
    setSavingLessonActivities(true);
    try {
      const res = await fetch(`/api/admin/course-lessons/${targetLessonId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activities: draftActivities }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success("Interactive activities saved to lesson!");
      } else {
        toast.error(json.error || json.message || "Failed to save activities to lesson");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to save activities");
    } finally {
      setSavingLessonActivities(false);
    }
  }

  async function handleSaveActivitiesToAssessment(targetType: "EXAM" | "ASSIGNMENT", targetId: string) {
    if (!targetId || draftActivities.length === 0) return;
    setSavingLessonActivities(true);
    try {
      const res = await fetch("/api/school/academic-resources", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          slug,
          targetType,
          targetId,
          activities: draftActivities,
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(`Saved ${json.data?.questionCount ?? draftActivities.length} edited item(s) to ${targetType.toLowerCase()} draft!`);
      } else {
        toast.error(json.error || json.message || "Failed to update draft");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to update draft");
    } finally {
      setSavingLessonActivities(false);
    }
  }

  async function handlePreviewAudience(targetAud: string) {
    setAudienceType(targetAud);
    try {
      const res = await fetch("/api/school/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESOLVE_AUDIENCE",
          companyId,
          slug,
          audienceType: targetAud,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setAudiencePreview(data.result);
      }
    } catch {
      // Ignore preview error
    }
  }

  async function handleCreateInteractiveConcept() {
    if (!conceptCourseId || !conceptAcademicLevelId) {
      toast.error("Please select an existing Grade/Level and Course/Subject from the school system.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/school/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_INTERACTIVE_CONCEPT",
          companyId,
          slug,
          courseId: conceptCourseId,
          academicLevelId: conceptAcademicLevelId,
          subject: conceptSubject,
          gradeLevel: conceptGrade,
          topic: conceptTopic,
          publishToPlayHub: true,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || "Failed to create interactive concept");
      } else {
        setConceptPackage(data.result);
        toast.success("Interactive Concept Package created & published to Pupil Play Hub!");
        loadCommandCentreState();
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleApproveDecision(approvalId: string, decision: "APPROVED" | "REJECTED") {
    setLoading(true);
    try {
      const res = await fetch("/api/school/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPROVE_ACTION",
          companyId,
          slug,
          approvalId,
          decision,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || "Approval action failed");
      } else {
        toast.success(
          decision === "APPROVED"
            ? "Approved and published!"
            : "Rejected and cancelled.",
        );
        loadCommandCentreState();
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDownloadPdf(
    documentType:
      | "LESSON_PLAN"
      | "SCHEME_OF_WORK"
      | "EXAM_PAPER"
      | "MARKING_SCHEME"
      | "WORKSHEET"
      | "OFFICIAL_LETTER",
    sourceId?: string,
    sampleData?: any,
  ) {
    toast.loading(`Rendering official ${documentType.replace(/_/g, " ")} PDF...`, {
      id: "pdf-export",
    });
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
      const data = await res.json();
      if (!data.success || !data.pdfBase64) {
        toast.error(data.error || "PDF generation failed", { id: "pdf-export" });
        return;
      }

      const byteCharacters = atob(data.pdfBase64);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = data.fileName || `${documentType}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success(`Downloaded ${data.fileName}`, { id: "pdf-export" });
    } catch (err: any) {
      toast.error(err.message || "PDF export error", { id: "pdf-export" });
    }
  }

  const pendingApprovals = (stateData?.approvals || []).filter(
    (a: any) => a.status === "PENDING",
  );
  const teacherBrief = stateData?.teacherBriefing;
  const opsBrief = stateData?.operationsBrief;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Toaster position="top-right" />

      {/* Top Command Centre Header */}
      <div className="border-b border-slate-200 bg-white px-6 py-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-md">
              <GraduationCap className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  School AI Command Centre
                </span>
                {stateData?.actor && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    Role: {stateData.actor.role}
                  </span>
                )}
              </div>
              <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {stateData?.actor?.companyName || "Intelligent School Ecosystem"}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold dark:border-slate-800 dark:bg-slate-800">
              AI Credits:{" "}
              <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                {creditsData?.balance?.toLocaleString() ?? "Active"}
              </span>
            </div>

            {slug && (
              <Link
                href={`/admin/${slug}/activities`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                <Sparkles className="h-4 w-4" />
                Early Learning & Play Hub
              </Link>
            )}

            {onSwitchToGeneralStudio && (
              <button
                type="button"
                onClick={onSwitchToGeneralStudio}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Switch to General AI Studio
              </button>
            )}
          </div>
        </div>

        {/* 5 Principal Navigation Areas */}
        <div className="mx-auto mt-5 flex max-w-7xl flex-wrap gap-2">
          {[
            { id: "assistant", label: "1. AI Assistant & Daily Copilot", icon: Sparkles },
            { id: "workspace", label: "2. AI Workspace & PDF Studio", icon: FileText },
            {
              id: "approvals",
              label: `3. AI Tasks & Approvals (${pendingApprovals.length})`,
              icon: ClipboardCheck,
            },
            { id: "learning", label: "4. AI Learning & Concept Creator", icon: BookOpen },
            { id: "insights", label: "5. AI School Insights", icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as CommandCentreTab)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Container */}
      <div className="mx-auto max-w-7xl p-6">
        {/* ================================================================
            AREA 1: AI ASSISTANT, NATURAL LANGUAGE COMMANDS & DAILY COPILOT
           ================================================================ */}
        {activeTab === "assistant" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left 7 Cols: Natural Language Command Bar & Conversation */}
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Natural-Language School AI Assistant
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Issue instructions in plain English. AI gathers school context, validates permissions, prepares drafts, and queues sensitive operations for approval.
                </p>

                {/* Quick Example Instructions */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {[
                    "Prepare a lesson plan for Grade 5 Science covering photosynthesis.",
                    "Prepare a Mathematics examination based on the topics covered this term.",
                    "Generate assignments for students who performed poorly in the fractions assessment.",
                    "Generate invoices for all students with outstanding fees for this term.",
                    "Prepare a notification informing all parents about the upcoming school meeting.",
                  ].map((cmd, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleNaturalCommand(cmd)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300"
                    >
                      &ldquo;{cmd}&rdquo;
                    </button>
                  ))}
                </div>

                {/* Input Box */}
                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleNaturalCommand()}
                    placeholder="Type an instruction (e.g., Prepare a Grade 6 Science exam on Electricity)..."
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleNaturalCommand()}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {loading ? "Working..." : "Execute"}
                  </button>
                </div>

                {/* Conversation & Execution Stream */}
                <div className="mt-6 space-y-4">
                  {assistantHistory.map((item, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl p-4 text-sm ${
                        item.role === "user"
                          ? "ml-8 bg-indigo-600 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100"
                      }`}
                    >
                      <div className="whitespace-pre-line">{item.text}</div>
                      {item.result?.approvalId && (
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveTab("approvals")}
                            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
                          >
                            Review in Approvals Queue
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Teacher's Daily Copilot & School Operations Live Brief */}
            <div className="space-y-5 lg:col-span-5">
              {teacherBrief && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      🍎 Teacher&apos;s Daily Copilot ({teacherBrief.dayOfWeek})
                    </span>
                    <button
                      type="button"
                      onClick={loadCommandCentreState}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                      <div className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                        {teacherBrief.summaryMetrics?.assignedCoursesCount ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-500">Courses</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                      <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400">
                        {teacherBrief.summaryMetrics?.ungradedSubmissionsCount ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-500">To Grade</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                      <div className="text-xl font-extrabold text-rose-600 dark:text-rose-400">
                        {teacherBrief.summaryMetrics?.studentsNeedingSupportCount ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-500">Need Remedial</div>
                    </div>
                  </div>

                  {teacherBrief.studentsNeedingSupport?.length > 0 && (
                    <div className="mt-4">
                      <div className="text-xs font-bold uppercase text-slate-500">
                        Students Scoring Below 50%:
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {teacherBrief.studentsNeedingSupport.slice(0, 4).map((s: any, i: number) => (
                          <div
                            key={i}
                            className="flex items-center justify-between rounded-lg bg-rose-50/70 px-3 py-1.5 text-xs dark:bg-rose-950/30"
                          >
                            <span className="font-semibold">
                              {s.studentName} ({s.subject})
                            </span>
                            <span className="font-bold text-rose-600">{s.percentage}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {teacherBrief.actionableSuggestions?.length > 0 && (
                    <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div className="text-xs font-bold uppercase text-slate-500">
                        Recommended Actions Today:
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {teacherBrief.actionableSuggestions.map((sug: string, i: number) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => handleNaturalCommand(sug)}
                            className="block w-full rounded-lg bg-indigo-50/70 px-3 py-2 text-left text-xs font-medium text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-200"
                          >
                            ⚡ {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {opsBrief && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    🏫 School Operations & Finance Pulse
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                      <div className="text-slate-500">Enrolled Students</div>
                      <div className="text-lg font-extrabold">
                        {opsBrief.metrics?.studentCount ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                      <div className="text-slate-500">Attendance Rate</div>
                      <div className="text-lg font-extrabold text-emerald-600">
                        {opsBrief.metrics?.attendanceRatePercentage ?? 100}%
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                      <div className="text-slate-500">Fees Collected</div>
                      <div className="text-lg font-extrabold text-indigo-600">
                        KES {(opsBrief.metrics?.totalFeeCollected ?? 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                      <div className="text-slate-500">Outstanding Arrears</div>
                      <div className="text-lg font-extrabold text-rose-600">
                        KES {(opsBrief.metrics?.totalFeeArrears ?? 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================
            AREA 2: AI WORKSPACE & OFFICIAL BRANDED PDF STUDIO
           ================================================================ */}
        {activeTab === "workspace" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left 5 Cols: Tool Selector & Parameters */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
              <h2 className="text-base font-bold">Select Academic, Finance or Admin Workflow</h2>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "lesson_plan", label: "Lesson Plan + PDF", icon: BookOpen },
                  { id: "scheme_of_work", label: "Scheme of Work", icon: Layers },
                  { id: "exam_paper", label: "Exam + Marking Scheme", icon: FileText },
                  { id: "remedial_assignment", label: "Remedial Assignment", icon: Users },
                  { id: "playgroup_activity", label: "Playgroup Activity Pack", icon: Play },
                  { id: "finance_invoices", label: "Fee Arrears Invoices", icon: Wallet },
                  { id: "parent_notification", label: "Parent Notification", icon: Bell },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTool(t.id as WorkspaceTool)}
                      className={`flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-bold transition ${
                        activeTool === t.id
                          ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-white"
                          : "border-slate-200 hover:border-slate-300 dark:border-slate-800"
                      }`}
                    >
                      <Icon className="h-4 w-4 text-indigo-600" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Contextual School Academic Selectors */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Academic Year</label>
                  <select
                    value={selectedAcademicYearId}
                    onChange={(e) => setSelectedAcademicYearId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Current Year</option>
                    {(stateData?.academicYears || []).map((ay: any) => (
                      <option key={ay.id} value={ay.id}>
                        {ay.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Term</label>
                  <select
                    value={selectedTermId}
                    onChange={(e) => {
                      setSelectedTermId(e.target.value);
                      const found = (stateData?.terms || []).find((t: any) => t.id === e.target.value);
                      if (found) setTermName(found.name);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">All / Current Term</option>
                    {(stateData?.terms || []).map((tm: any) => (
                      <option key={tm.id} value={tm.id}>
                        {tm.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Grade / Level</label>
                  <select
                    value={selectedAcademicLevelId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedAcademicLevelId(nextId);
                      const lvl = (stateData?.academicLevels || []).find((l: any) => l.id === nextId);
                      if (lvl) setGradeLevel(lvl.name);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Select Grade / Level</option>
                    {(stateData?.academicLevels || []).map((lvl: any) => (
                      <option key={lvl.id} value={lvl.id}>
                        {lvl.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Course / Subject</label>
                  <select
                    value={selectedCourseId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedCourseId(nextId);
                      const crs = (stateData?.courses || []).find((c: any) => c.id === nextId);
                      if (crs) setSubject(crs.title);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Select Course / Subject</option>
                    {(stateData?.courses || []).map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activeTool !== "finance_invoices" && (
                <div className="space-y-3 pt-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      {activeTool === "parent_notification"
                        ? "Notification Subject / Event"
                        : "Topic / Strands Covered"}
                    </label>
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  {activeTool === "exam_paper" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Duration (Mins)</label>
                        <input
                          type="number"
                          value={durationMinutes}
                          onChange={(e) => setDurationMinutes(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Total Marks</label>
                        <input
                          type="number"
                          value={totalMarks}
                          onChange={(e) => setTotalMarks(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  )}

                  {activeTool === "playgroup_activity" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          Playgroup Scope / Type
                        </label>
                        <select
                          value={playgroupCategory}
                          onChange={(e) => setPlaygroupCategory(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="weekly-pack">👑 Weekly Pack (All 5 Activities)</option>
                          <option value="story-time">📚 Story Time Adventure</option>
                          <option value="puzzle-play">🧩 Word-to-Picture Puzzle</option>
                          <option value="drawing">🖍️ Drawing & Letter Tracing</option>
                          <option value="sing-along">🎵 Sing-Along Rhyme</option>
                          <option value="make-friends">🤝 Make Friends & Kindness</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Age Group</label>
                        <select
                          value={playgroupAgeGroup}
                          onChange={(e) => setPlaygroupAgeGroup(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="EARLY_YEARS">Playgroup & Nursery (3-5 yrs)</option>
                          <option value="PRE_PRIMARY_1">Pre-Primary 1 (PP1)</option>
                          <option value="PRE_PRIMARY_2">Pre-Primary 2 (PP2)</option>
                          <option value="LOWER_PRIMARY">Lower Primary (Grade 1-3)</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {activeTool === "parent_notification" && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Target Audience (Preview Recipient Count)
                      </label>
                      <select
                        value={audienceType}
                        onChange={(e) => handlePreviewAudience(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="ALL_PARENTS">All Parents & Guardians</option>
                        <option value="ARREARS_PARENTS">Parents with Outstanding Fee Arrears</option>
                        <option value="ALL_TEACHERS">All Teachers & Educators</option>
                        <option value="ALL_STAFF">All School Staff</option>
                        <option value="ALL_STUDENTS">All Enrolled Students</option>
                      </select>
                      {audiencePreview && (
                        <div className="mt-2 rounded-lg bg-indigo-50 p-2.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200">
                          Verified Audience: {audiencePreview.recipientCount} recipient(s) matched.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={handleWorkspaceAction}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? "Generating & Validating..." : "Generate & Save / Stage for Approval"}
              </button>
            </div>

            {/* Right 7 Cols: Live Preview & Official Branded PDF Export */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-bold">Document & Operation Preview</h3>
                  <p className="text-xs text-slate-500">
                    Review generated output and export official school-branded PDFs.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {workspaceResult?.lessonPlan && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadPdf(
                          "LESSON_PLAN",
                          workspaceResult.savedLessonId,
                          workspaceResult.lessonPlan,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Download className="h-4 w-4" />
                      Download Lesson Plan PDF
                    </button>
                  )}

                  {workspaceResult?.schemeOfWork && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadPdf(
                          "SCHEME_OF_WORK",
                          undefined,
                          workspaceResult.schemeOfWork,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Download className="h-4 w-4" />
                      Download Scheme of Work PDF
                    </button>
                  )}

                  {workspaceResult?.assessment && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadPdf(
                            "EXAM_PAPER",
                            workspaceResult.examId,
                            workspaceResult.assessment,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                      >
                        <Download className="h-4 w-4" />
                        Exam Question Paper PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadPdf(
                            "MARKING_SCHEME",
                            workspaceResult.examId,
                            workspaceResult.assessment,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        <Download className="h-4 w-4" />
                        Confidential Marking Scheme PDF
                      </button>
                    </>
                  )}

                  {workspaceResult?.assignment && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadPdf(
                          "WORKSHEET",
                          workspaceResult.assignmentId,
                          workspaceResult.assignment,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      <Download className="h-4 w-4" />
                      Download Worksheet PDF
                    </button>
                  )}

                  {workspaceResult?.announcementId && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadPdf("OFFICIAL_LETTER", workspaceResult.announcementId)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      <Download className="h-4 w-4" />
                      Download Official Circular PDF
                    </button>
                  )}
                </div>
              </div>

              {workspaceResult ? (
                <div className="mt-4 space-y-4">
                  {workspaceResult?.generatedPack?.teacherFacilitationGuide && (
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-800 dark:bg-slate-800/70">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-indigo-700 dark:text-indigo-300">
                          👩‍🏫 Teacher & Headteacher Playgroup Facilitation Guide
                        </span>
                        <Link
                          href={`/admin/${slug}/activities`}
                          className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-700"
                        >
                          Open Playgroup Studio ➔
                        </Link>
                      </div>
                      <p className="mt-2 text-xs text-slate-700 dark:text-slate-200">
                        <strong>Circle-Time Opener:</strong>{" "}
                        {workspaceResult.generatedPack.teacherFacilitationGuide.circleTimeOpener}
                      </p>
                      <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                        <strong>Headteacher Observation Checklist:</strong>
                        <ul className="mt-1 list-disc pl-5">
                          {(
                            workspaceResult.generatedPack.teacherFacilitationGuide
                              .headteacherObservationChecklist || []
                          ).map((item: string, idx: number) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                  {draftActivities.length > 0 && (
                    <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/30 dark:bg-slate-900/60 p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            Split-Screen Draft Editor & Live Student Preview
                          </span>
                          <p className="text-xs text-slate-500">
                            Edit interactive tasks on the left and test the exact student experience on the right before submitting.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {workspaceResult?.savedLessonId && (
                            <button
                              type="button"
                              disabled={savingLessonActivities}
                              onClick={handleSaveActivitiesToLesson}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white"
                            >
                              {savingLessonActivities ? "Saving..." : "Save Interactive Activities to Lesson"}
                            </button>
                          )}
                          {workspaceResult?.examId && (
                            <button
                              type="button"
                              disabled={savingLessonActivities}
                              onClick={() => handleSaveActivitiesToAssessment("EXAM", workspaceResult.examId)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white"
                            >
                              {savingLessonActivities ? "Saving..." : "Save Edits to Exam Draft"}
                            </button>
                          )}
                          {workspaceResult?.assignmentId && (
                            <button
                              type="button"
                              disabled={savingLessonActivities}
                              onClick={() => handleSaveActivitiesToAssessment("ASSIGNMENT", workspaceResult.assignmentId)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white"
                            >
                              {savingLessonActivities ? "Saving..." : "Save Edits to Assignment Draft"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowLivePreview((v) => !v)}
                            className="px-3 py-1 rounded-lg border border-indigo-200 dark:border-indigo-700 text-xs font-bold text-indigo-700 dark:text-indigo-300"
                          >
                            {showLivePreview ? "Hide Preview" : "Show Live Preview"}
                          </button>
                        </div>
                      </div>
                      <div className={`grid grid-cols-1 ${showLivePreview ? "xl:grid-cols-2" : ""} gap-4`}>
                        <LessonActivityAuthoringEditor
                          activities={draftActivities}
                          onChange={setDraftActivities}
                        />
                        {showLivePreview && (
                          <div className="space-y-3">
                            {draftActivities.map((act) => (
                              <ActivityRenderer key={act.id} activity={act} />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <pre className="max-h-[450px] overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-emerald-300">
                    {JSON.stringify(workspaceResult, null, 2)}
                  </pre>
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                  Select a tool on the left and click Generate to preview and export PDFs.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================
            AREA 3: AI TASKS & HUMAN-IN-THE-LOOP APPROVALS QUEUE
           ================================================================ */}
        {activeTab === "approvals" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-lg font-bold">
                Pending Human Approvals ({pendingApprovals.length})
              </h2>
              <p className="text-xs text-slate-500">
                Examinations, remedial assignments, bulk fee invoices, and school-wide notifications require authorization before publishing or dispatching.
              </p>

              {pendingApprovals.length === 0 ? (
                <div className="mt-4 rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500 dark:bg-slate-800/50">
                  All queued AI operations have been reviewed!
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {pendingApprovals.map((app: any) => (
                    <div
                      key={app.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            {app.actionType}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {app.title}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          {app.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handleApproveDecision(app.id, "APPROVED")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve & Publish
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handleApproveDecision(app.id, "REJECTED")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent AI Task History */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold">Recent School AI Tasks</h3>
              <div className="mt-4 space-y-2.5">
                {(stateData?.tasks || []).map((t: any) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{t.title}</div>
                      <div className="text-slate-500">
                        Type: {t.taskType} • {new Date(t.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 font-bold ${
                        t.status === "COMPLETED"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : t.status === "WAITING_APPROVAL"
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            AREA 4: AI LEARNING, INTERACTIVE CONCEPT CREATOR & COMPANION
           ================================================================ */}
        {activeTab === "learning" && (
          <div className="space-y-8">
            {/* Teacher Interactive Concept Creator */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    ✨ Interactive Concept Creator & Early Learning Publisher
                  </span>
                  <h2 className="text-lg font-bold">
                    Transform Any Curriculum Topic into a Multi-Modal Play Hub Experience
                  </h2>
                  <p className="text-xs text-slate-500">
                    Generates a concept explanation, curriculum story, interactive visual model, flashcards, and quiz — and publishes directly to the Pupil Play Hub!
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
                <select
                  value={conceptCourseId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setConceptCourseId(nextId);
                    const crs = (stateData?.courses || []).find((c: any) => c.id === nextId);
                    if (crs) setConceptSubject(crs.title);
                  }}
                  aria-label="Course or Subject"
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Select School Course / Subject</option>
                  {(stateData?.courses || []).map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <select
                  value={conceptAcademicLevelId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setConceptAcademicLevelId(nextId);
                    const lvl = (stateData?.academicLevels || []).find((l: any) => l.id === nextId);
                    if (lvl) setConceptGrade(lvl.name);
                  }}
                  aria-label="Grade or Academic Level"
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Select School Grade / Class</option>
                  {(stateData?.academicLevels || []).map((lvl: any) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={conceptTopic}
                  onChange={(e) => setConceptTopic(e.target.value)}
                  placeholder="Concept (e.g., The Solar System)"
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  disabled={loading || !conceptCourseId || !conceptAcademicLevelId}
                  onClick={handleCreateInteractiveConcept}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  <Play className="h-4 w-4" />
                  {loading ? "Building..." : "Create & Publish to Play Hub"}
                </button>
              </div>

              {conceptPackage?.conceptPackage && (
                <div className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/20">
                  <div className="font-bold text-indigo-700 dark:text-indigo-300">
                    ✅ Published Activity ID: {conceptPackage.savedActivityId || "Active"} •{" "}
                    {conceptPackage.conceptPackage.title}
                  </div>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">
                    <strong>Hook:</strong> {conceptPackage.conceptPackage.conceptExplanation?.hook}
                  </p>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">
                    <strong>Story:</strong> {conceptPackage.conceptPackage.story?.title} —{" "}
                    {conceptPackage.conceptPackage.story?.narrative}
                  </p>
                </div>
              )}
            </div>

            {/* Live Student AI Learning Companion Preview */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <StudentLearningCompanion
                slug={slug}
                companyId={companyId}
                studentName="Preview Learner"
                gradeLevel={conceptGrade}
                defaultSubject={conceptSubject}
              />
            </div>
          </div>
        )}

        {/* ================================================================
            AREA 5: AI SCHOOL INSIGHTS (ACADEMICS, ATTENDANCE & FINANCE)
           ================================================================ */}
        {activeTab === "insights" && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold">Fee Collection & Arrears Breakdown by Grade</h3>
              <div className="mt-4 space-y-2.5">
                {(opsBrief?.feeSummary?.gradeBreakdown || []).map((g: any, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800"
                  >
                    <div>
                      <div className="font-bold">{g.gradeName}</div>
                      <div className="text-slate-500">{g.students} billed student(s)</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-emerald-600">
                        Paid: KES {g.collected.toLocaleString()}
                      </div>
                      <div className="font-semibold text-rose-600">
                        Arrears: KES {g.arrears.toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold">Executive AI Recommendations</h3>
              <div className="mt-4 space-y-2.5">
                {(opsBrief?.operationalRecommendations || []).map((rec: string, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5 text-xs dark:border-indigo-900/40 dark:bg-indigo-950/30"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-indigo-600" />
                    <span>{rec}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
