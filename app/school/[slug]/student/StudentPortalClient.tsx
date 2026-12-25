"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import TimetableScheduleView from "@/components/school/TimetableScheduleView";
import StudentLearningCompanion from "@/components/school/ai/StudentLearningCompanion";
import ActivityRenderer from "@/components/learning/ActivityRenderer";
import DailyReviewCard from "@/components/learning/DailyReviewCard";
import { buildDefaultLessonActivities } from "@/lib/learning-engine/activityEngine";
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
  HiSparkles,
  HiPlay,
  HiChevronRight,
  HiArrowPath,
  HiTrophy,
  HiLightBulb,
} from "react-icons/hi2";

export interface StudentLessonItem {
  id: string;
  title: string;
  description?: string | null;
  duration?: number | null;
  objectives?: string[];
  content?: string | null;
  moduleTitle?: string | null;
}

export interface InteractiveQuestionItem {
  id?: string;
  questionText: string;
  questionType?: string;
  options?: string[];
  correctAnswer?: string;
  points?: number;
  explanation?: string;
}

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
    description?: string | null;
    lessons?: StudentLessonItem[];
    assignments: Array<{
      id: string;
      title: string;
      description?: string | null;
      dueDate?: any;
      totalPoints?: number | null;
      questions?: InteractiveQuestionItem[];
    }>;
  }>;
  exams?: Array<{
    id: string;
    title: string;
    description?: string | null;
    durationMinutes?: number | null;
    totalMarks?: number | null;
    courseId?: string | null;
    courseTitle: string;
    courseCode: string;
    questions: InteractiveQuestionItem[];
  }>;
}

function parseLessonStudentNotes(lesson: StudentLessonItem, subject: string) {
  let parsed: any = null;
  if (lesson.content) {
    try {
      parsed = JSON.parse(lesson.content);
    } catch {
      parsed = null;
    }
  }
  const sn = parsed?.studentNotes || {};
  return {
    summary:
      sn.summary ||
      lesson.description ||
      parsed?.contentOutline ||
      `Interactive study notes and key concepts for ${lesson.title} in ${subject}.`,
    cbcCompetencies: Array.isArray(sn.cbcCompetencies) && sn.cbcCompetencies.length > 0
      ? sn.cbcCompetencies
      : ["Critical Thinking & Problem Solving", "Communication & Collaboration", "Learning to Learn"],
    cbcValues: Array.isArray(sn.cbcValues) && sn.cbcValues.length > 0
      ? sn.cbcValues
      : ["Responsibility", "Unity", "Integrity"],
    keyPoints:
      Array.isArray(sn.keyPoints) && sn.keyPoints.length > 0
        ? sn.keyPoints
        : Array.isArray(lesson.objectives) && lesson.objectives.length > 0
        ? lesson.objectives
        : [`Understand the core principles of ${lesson.title}`, `Apply ${lesson.title} to solve real-world examples`],
    studySections:
      Array.isArray(sn.studySections) && sn.studySections.length > 0
        ? sn.studySections
        : [
            {
              heading: `1. Core Concept: ${lesson.title}`,
              explanation:
                lesson.description ||
                parsed?.contentOutline ||
                `Let's break down ${lesson.title} step-by-step so it is clear and easy to master.`,
              example: `Worked Example: Apply the main rule of ${lesson.title} and check your steps carefully.`,
            },
          ],
    flashcards:
      Array.isArray(sn.flashcards) && sn.flashcards.length > 0
        ? sn.flashcards
        : [
            {
              front: `What is the main focus of ${lesson.title}?`,
              back: lesson.description || `Understanding and applying ${lesson.title} in ${subject}.`,
            },
          ],
    quickQuiz:
      Array.isArray(sn.quickQuiz) && sn.quickQuiz.length > 0
        ? sn.quickQuiz
        : [
            {
              questionText: `Which statement best describes the key idea in ${lesson.title}?`,
              options: [
                `Applying the core concept of ${lesson.title} step by step`,
                "Skipping all steps and guessing",
                "Ignoring the question instructions",
                "None of the above",
              ],
              correctAnswer: `Applying the core concept of ${lesson.title} step by step`,
              points: 2,
              explanation: `Following the structured steps of ${lesson.title} ensures accuracy and mastery.`,
            },
          ],
  };
}

export function StudentPortalClient({ initialData }: { initialData: StudentPortalData }) {
  const { school, student, attendance, feeClearance } = initialData;
  const [coursesState, setCoursesState] = useState(initialData.courses);
  const [gradesState, setGradesState] = useState(initialData.grades);
  const examsState = initialData.exams || [];

  const [activeTab, setActiveTab] = useState<"courses" | "assignments" | "grades" | "attendance" | "timetable" | "ai-companion">("courses");
  const [companionSubject, setCompanionSubject] = useState<string>(initialData.courses[0]?.title || "Mathematics");
  const [companionTopic, setCompanionTopic] = useState<string>("Fractions & Equivalent Parts");

  // Topic Notes & Interactive Study Drawer State
  const [topicInputs, setTopicInputs] = useState<Record<string, string>>({});
  const [generatingTopicForCourse, setGeneratingTopicForCourse] = useState<string | null>(null);
  const [activeTopicStudy, setActiveTopicStudy] = useState<{
    courseId: string;
    courseTitle: string;
    lessonId?: string;
    title: string;
    notes: ReturnType<typeof parseLessonStudentNotes>;
  } | null>(null);
  const [flippedFlashcards, setFlippedFlashcards] = useState<Record<number, boolean>>({});
  const [topicQuizAnswers, setTopicQuizAnswers] = useState<Record<string, string>>({});
  const [isGradingTopicQuiz, setIsGradingTopicQuiz] = useState(false);
  const [topicQuizResult, setTopicQuizResult] = useState<any | null>(null);

  // Interactive Assignment / Online Exam Auto-Graded Runner State
  const [activeInteractiveAssessment, setActiveInteractiveAssessment] = useState<{
    assessmentType: "ASSIGNMENT" | "EXAM";
    courseId?: string;
    assignmentId?: string;
    examId?: string;
    subject: string;
    title: string;
    questions: InteractiveQuestionItem[];
  } | null>(null);
  const [assessmentAnswers, setAssessmentAnswers] = useState<Record<string, string>>({});
  const [isGradingAssessment, setIsGradingAssessment] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<any | null>(null);
  const [loadingInteractiveForId, setLoadingInteractiveForId] = useState<string | null>(null);

  const [activeSubmissionModal, setActiveSubmissionModal] = useState<{ assignmentId: string; assignmentTitle: string; courseId: string; courseTitle: string } | null>(null);
  const [submissionContent, setSubmissionContent] = useState("");
  const [submissionUrl, setSubmissionUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedMap, setSubmittedMap] = useState<Record<string, boolean>>({});

  const handleOpenLessonTopic = (courseId: string, courseTitle: string, lesson: StudentLessonItem) => {
    const notes = parseLessonStudentNotes(lesson, courseTitle);
    setFlippedFlashcards({});
    setTopicQuizAnswers({});
    setTopicQuizResult(null);
    setActiveTopicStudy({
      courseId,
      courseTitle,
      lessonId: lesson.id,
      title: lesson.title,
      notes,
    });
  };

  const handleGenerateTopicNotes = async (courseId: string, courseTitle: string, customTopic?: string) => {
    const requestedTopic = (customTopic || topicInputs[courseId] || "").trim() || `${courseTitle} Core Concepts`;
    setGeneratingTopicForCourse(courseId);
    try {
      const res = await fetch(`/api/school/${school.slug}/student-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "GENERATE_TOPIC_NOTES",
          studentId: student.id,
          admissionNumber: student.admissionNumber,
          loginCode: student.loginCode,
          courseId,
          subject: courseTitle,
          topic: requestedTopic,
          gradeLevel: student.academicLevel || student.currentClass,
        }),
      });
      const data = await res.json();
      if (data.success && data.studentNotes) {
        const newLesson: StudentLessonItem = {
          id: data.lessonId || `temp-${Date.now()}`,
          title: data.title || `${courseTitle}: ${requestedTopic}`,
          description: data.studentNotes.summary,
          duration: 25,
          objectives: data.studentNotes.keyPoints || [],
          content: JSON.stringify({
            title: data.title || `${courseTitle}: ${requestedTopic}`,
            subject: courseTitle,
            studentNotes: data.studentNotes,
          }),
          moduleTitle: "AI Study Topics & Notes",
        };
        setCoursesState((prev) =>
          prev.map((c) =>
            c.id === courseId
              ? {
                  ...c,
                  lessons: [newLesson, ...(c.lessons || []).filter((l) => l.id !== newLesson.id)],
                }
              : c,
          ),
        );
        setTopicInputs((prev) => ({ ...prev, [courseId]: "" }));
        handleOpenLessonTopic(courseId, courseTitle, newLesson);
      } else {
        alert(data.error || "Could not generate study notes right now.");
      }
    } catch (err) {
      console.error("Failed to generate topic study notes:", err);
      alert("Network error while generating topic study notes.");
    } finally {
      setGeneratingTopicForCourse(null);
    }
  };

  const handleGradeTopicQuiz = async () => {
    if (!activeTopicStudy) return;
    setIsGradingTopicQuiz(true);
    try {
      const res = await fetch(`/api/school/${school.slug}/student-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "COMPLETE_ASSESSMENT",
          studentId: student.id,
          admissionNumber: student.admissionNumber,
          loginCode: student.loginCode,
          assessmentType: "LESSON_TOPIC_QUIZ",
          courseId: activeTopicStudy.courseId,
          lessonId: activeTopicStudy.lessonId,
          subject: activeTopicStudy.courseTitle,
          topic: activeTopicStudy.title,
          questions: activeTopicStudy.notes.quickQuiz,
          studentAnswers: topicQuizAnswers,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTopicQuizResult(data);
        setGradesState((prev) => [
          {
            id: data.savedGradeId || `grade-${Date.now()}`,
            subject: `${activeTopicStudy.courseTitle} — ${activeTopicStudy.title}`,
            score: data.percentage,
            letterGrade: data.cbcRating,
            cbcRating: data.cbcRating,
            date: new Date().toISOString(),
          },
          ...prev,
        ]);
      } else {
        alert(data.error || "Could not grade topic quiz.");
      }
    } catch (err) {
      console.error("Topic quiz grading error:", err);
    } finally {
      setIsGradingTopicQuiz(false);
    }
  };

  const handleLaunchInteractiveAssessment = async (params: {
    assessmentType: "ASSIGNMENT" | "EXAM";
    courseId?: string;
    assignmentId?: string;
    examId?: string;
    subject: string;
    title: string;
    questions?: InteractiveQuestionItem[];
  }) => {
    setAssessmentAnswers({});
    setAssessmentResult(null);

    if (params.questions && params.questions.length > 0) {
      setActiveInteractiveAssessment({
        assessmentType: params.assessmentType,
        courseId: params.courseId,
        assignmentId: params.assignmentId,
        examId: params.examId,
        subject: params.subject,
        title: params.title,
        questions: params.questions,
      });
      return;
    }

    // Dynamically generate interactive questions for this assignment/exam topic if none were stored
    const targetId = params.assignmentId || params.examId || params.title;
    setLoadingInteractiveForId(targetId);
    try {
      const res = await fetch(`/api/school/${school.slug}/student-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "GENERATE_TOPIC_NOTES",
          studentId: student.id,
          admissionNumber: student.admissionNumber,
          loginCode: student.loginCode,
          courseId: params.courseId,
          subject: params.subject,
          topic: params.title,
          gradeLevel: student.academicLevel || student.currentClass,
        }),
      });
      const data = await res.json();
      const generatedQuestions: InteractiveQuestionItem[] =
        data.success && Array.isArray(data.studentNotes?.quickQuiz) && data.studentNotes.quickQuiz.length > 0
          ? data.studentNotes.quickQuiz
          : [
              {
                questionText: `Which approach best demonstrates mastery of ${params.title} in ${params.subject}?`,
                options: [
                  `Applying the step-by-step concepts of ${params.title} accurately`,
                  "Skipping the working steps",
                  "Leaving the question blank",
                  "Guessing randomly",
                ],
                correctAnswer: `Applying the step-by-step concepts of ${params.title} accurately`,
                points: 5,
                explanation: `Careful step-by-step application of ${params.title} builds strong CBC competency.`,
              },
            ];

      setActiveInteractiveAssessment({
        assessmentType: params.assessmentType,
        courseId: params.courseId,
        assignmentId: params.assignmentId,
        examId: params.examId,
        subject: params.subject,
        title: params.title,
        questions: generatedQuestions,
      });
    } catch (err) {
      console.error("Failed to prepare interactive assessment:", err);
    } finally {
      setLoadingInteractiveForId(null);
    }
  };

  const handleSubmitInteractiveAssessment = async () => {
    if (!activeInteractiveAssessment) return;
    setIsGradingAssessment(true);
    try {
      const res = await fetch(`/api/school/${school.slug}/student-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "COMPLETE_ASSESSMENT",
          studentId: student.id,
          admissionNumber: student.admissionNumber,
          loginCode: student.loginCode,
          assessmentType: activeInteractiveAssessment.assessmentType,
          courseId: activeInteractiveAssessment.courseId,
          assignmentId: activeInteractiveAssessment.assignmentId,
          examId: activeInteractiveAssessment.examId,
          subject: activeInteractiveAssessment.subject,
          topic: activeInteractiveAssessment.title,
          questions: activeInteractiveAssessment.questions,
          studentAnswers: assessmentAnswers,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setAssessmentResult(data);
        if (activeInteractiveAssessment.assignmentId) {
          setSubmittedMap((prev) => ({ ...prev, [activeInteractiveAssessment.assignmentId!]: true }));
        }
        if (activeInteractiveAssessment.examId) {
          setSubmittedMap((prev) => ({ ...prev, [activeInteractiveAssessment.examId!]: true }));
        }
        setGradesState((prev) => [
          {
            id: data.savedGradeId || `grade-${Date.now()}`,
            subject: `${activeInteractiveAssessment.subject} — ${activeInteractiveAssessment.title}`,
            score: data.percentage,
            letterGrade: data.cbcRating,
            cbcRating: data.cbcRating,
            date: new Date().toISOString(),
          },
          ...prev,
        ]);
      } else {
        alert(data.error || "Failed to grade interactive assessment.");
      }
    } catch (err) {
      console.error("Interactive assessment submission error:", err);
    } finally {
      setIsGradingAssessment(false);
    }
  };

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

  const totalAssignments = coursesState.flatMap((c) => c.assignments).length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16">
      {/* Top Header */}
      <header className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {school.logoUrl || school.logo ? (
              <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                <Image src={school.logoUrl || school.logo || ""} alt={school.name} fill className="object-cover" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                <HiAcademicCap className="w-5 h-5" />
              </div>
            )}
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
                {school.name}
              </h1>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">Student Learning Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20">
              <HiShieldCheck className="w-3.5 h-3.5" />
              Learner Portal
            </span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Student Profile Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-500 flex items-center justify-center text-white text-2xl font-bold shadow-lg">
                {student.firstName.charAt(0)}
                {student.lastName.charAt(0)}
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {student.name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-700 dark:text-slate-300">
                    ADM: {student.admissionNumber}
                  </span>
                  <span>•</span>
                  <span className="text-indigo-700 dark:text-indigo-400 font-medium">{student.currentClass}</span>
                </div>
              </div>
            </div>

            {/* Clearance Pill */}
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left sm:text-right min-w-[180px]">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                Exam Clearance
              </span>
              <span
                className={`text-sm font-bold inline-flex items-center gap-1.5 mt-1 ${
                  feeClearance.isCleared ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"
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
          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-600 dark:text-slate-400 block">Attendance Rate</span>
              <span className="font-bold text-slate-900 dark:text-white text-base mt-0.5 font-mono">
                {attendance.rate}%
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400 block">Days Present</span>
              <span className="font-bold text-slate-900 dark:text-white text-base mt-0.5 font-mono">
                {attendance.presentDays} / {attendance.totalDays || 0}
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400 block">Active Subjects</span>
              <span className="font-bold text-slate-900 dark:text-white text-base mt-0.5 font-mono">
                {coursesState.length} Learning Areas
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400 block">Assignments</span>
              <span className="font-bold text-slate-900 dark:text-white text-base mt-0.5 font-mono">
                {totalAssignments} Total
              </span>
            </div>
          </div>
        </div>

        {/* Early Learning & Pupil Play Hub Quick Launch Card */}
        <div className="bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 rounded-3xl p-6 sm:p-7 shadow-xl text-white flex flex-col sm:flex-row items-center justify-between gap-5 border border-slate-200 dark:border-white/20">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="text-5xl select-none">
              🎒⭐
            </div>
            <div>
              <div className="inline-block px-3 py-0.5 rounded-full bg-slate-900/5 dark:bg-white/20 text-[10px] font-black tracking-widest uppercase mb-1">
                Pupil Play Hub • Early Learning
              </div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                Interactive Stories, Puzzles, Drawing & Sing-Alongs!
              </h2>
              <p className="text-xs text-purple-700 dark:text-purple-100 font-medium">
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
        <div className="flex rounded-2xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setActiveTab("courses")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "courses"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiBookOpen className="w-4 h-4" />
            Learning Areas & Topic Notes
          </button>
          <button
            onClick={() => setActiveTab("assignments")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "assignments"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiClipboardDocumentList className="w-4 h-4" />
            Assignments & Exams
          </button>
          <button
            onClick={() => setActiveTab("grades")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "grades"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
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
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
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
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiClock className="w-4 h-4" />
            Timetable
          </button>
          <button
            onClick={() => setActiveTab("ai-companion")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "ai-companion"
                ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-900/30"
                : "text-amber-700 dark:text-amber-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <HiSparkles className="w-4 h-4" />
            AI Learning Companion
          </button>
        </div>

        {/* AI Learning Companion Tab */}
        {activeTab === "ai-companion" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xl">
            <StudentLearningCompanion
              slug={school.slug}
              companyId={school.id}
              studentId={student.id}
              studentName={student.name}
              admissionNumber={student.admissionNumber}
              loginCode={student.loginCode}
              gradeLevel={student.academicLevel || student.currentClass}
              defaultSubject={companionSubject}
              defaultTopic={companionTopic}
            />
          </div>
        )}

        {/* Tab 1: Learning Areas & Lesson Topic Notes */}
        {activeTab === "courses" && (
          <div className="space-y-6">
            <DailyReviewCard
              companyId={school.id}
              contextType="SCHOOL"
              fallbackTopics={courses.map((c) => c.title).slice(0, 3)}
            />
            <div className="bg-gradient-to-r from-indigo-50 dark:from-indigo-950/60 via-white dark:via-slate-900 to-white dark:to-slate-900 border border-indigo-500/20 rounded-3xl p-6 sm:p-7 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 text-[11px] font-bold uppercase tracking-wider border border-indigo-500/20">
                  <HiSparkles className="w-3.5 h-3.5" />
                  Interactive Topic Notes & CBC Competencies
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Enrolled Learning Areas & Lesson Study Hub
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
                  Explore teacher-published lesson notes, generate AI study guides with interactive flashcards, and test your mastery with instant CBC-graded quizzes!
                </p>
              </div>
            </div>

            {coursesState.length > 0 ? (
              <div className="space-y-6">
                {coursesState.map((c) => {
                  const lessonCount = c.lessons?.length || 0;
                  const currentInput = topicInputs[c.id] || "";
                  const isGenerating = generatingTopicForCourse === c.id;

                  return (
                    <div
                      key={c.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-xl space-y-5 hover:border-slate-300 dark:hover:border-slate-700/80 transition"
                    >
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                              {c.title}
                            </h4>
                            <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 font-mono text-xs font-semibold border border-indigo-500/20">
                              {c.code}
                            </span>
                          </div>
                          {c.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-1">{c.description}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-slate-600 dark:text-slate-400 font-medium">
                            <span className="font-bold text-slate-900 dark:text-white">{lessonCount}</span> Study Topics
                          </span>
                          <span>•</span>
                          <span className="text-slate-600 dark:text-slate-400 font-medium">
                            <span className="font-bold text-slate-900 dark:text-white">{c.assignments?.length || 0}</span> Assignments
                          </span>
                        </div>
                      </div>

                      {/* AI Topic Notes Generator Input for this Course */}
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-indigo-500/20 flex flex-col sm:flex-row items-center gap-3">
                        <div className="flex-1 w-full">
                          <label className="block text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 mb-1">
                            ✨ Need study notes or a quiz for a specific topic in {c.title}?
                          </label>
                          <input
                            type="text"
                            value={currentInput}
                            onChange={(e) =>
                              setTopicInputs((prev) => ({ ...prev, [c.id]: e.target.value }))
                            }
                            placeholder={`e.g. ${c.title.includes("Math") ? "Fractions, Decimals, or Algebra" : c.title.includes("Sci") ? "Photosynthesis, States of Matter, or Human Heart" : "Key Chapter or Concept"}`}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                            disabled={isGenerating}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && currentInput.trim()) {
                                handleGenerateTopicNotes(c.id, c.title, currentInput.trim());
                              }
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleGenerateTopicNotes(c.id, c.title, currentInput.trim())}
                          disabled={isGenerating}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs transition shadow-lg shadow-indigo-950/50 disabled:opacity-50 whitespace-nowrap sm:self-end"
                        >
                          {isGenerating ? (
                            <>
                              <HiArrowPath className="w-4 h-4 animate-spin" />
                              <span>Generating Notes...</span>
                            </>
                          ) : (
                            <>
                              <HiSparkles className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                              <span>Generate Notes & Quiz</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Topics List */}
                      {lessonCount > 0 ? (
                        <div className="space-y-3">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
                            Available Topics & Interactive Notes
                          </span>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {c.lessons!.map((lesson) => (
                              <div
                                key={lesson.id}
                                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs flex flex-col justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-white/60 dark:hover:bg-slate-900/60 transition group"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <h5 className="font-bold text-slate-900 dark:text-white text-sm group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition line-clamp-1">
                                      {lesson.title}
                                    </h5>
                                    {lesson.duration && (
                                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                        {lesson.duration}m
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                                    {lesson.description || "Interactive study guide, CBC competencies, and quiz check."}
                                  </p>
                                </div>

                                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenLessonTopic(c.id, c.title, lesson)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 font-semibold text-xs transition"
                                  >
                                    <HiBookOpen className="w-3.5 h-3.5" />
                                    <span>Study Notes & Quiz</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCompanionSubject(c.title);
                                      setCompanionTopic(lesson.title);
                                      setActiveTab("ai-companion");
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/20 font-semibold text-xs transition"
                                    title="Practice interactively in AI Learning Companion"
                                  >
                                    <HiPlay className="w-3.5 h-3.5" />
                                    <span>Practice in AI</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                          No study topics published yet. Type any topic above and click &quot;Generate Notes &amp; Quiz&quot;!
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl">
                No individual subject allocations found.
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Assignments & Online Exams */}
        {activeTab === "assignments" && (
          <div className="space-y-6">
            {/* Header info */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Assessments, Homework & Online Examinations
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Complete interactive auto-graded quizzes or online exams to earn instant CBC ratings (EE, ME, AE, BE) and XP points!
                </p>
              </div>
            </div>

            {/* Section A: Published Online Examinations */}
            {examsState.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-purple-500/20 rounded-3xl p-6 sm:p-7 shadow-xl space-y-4">
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-purple-500/20 text-purple-700 dark:text-purple-400 border border-purple-500/30">
                    <HiAcademicCap className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Official Online Examinations
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Standardized school examinations with full question sets and automatic KICD CBC grading.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {examsState.map((exam) => {
                    const isSubmitted = submittedMap[exam.id];
                    const isLoading = loadingInteractiveForId === exam.id;

                    return (
                      <div
                        key={exam.id}
                        className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
                      >
                        <div className="space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <span className="font-bold text-slate-900 dark:text-white text-sm">{exam.title}</span>
                            <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-400 font-mono text-[10px] font-semibold border border-purple-500/20">
                              {exam.courseCode}
                            </span>
                          </div>
                          <span className="text-[11px] text-indigo-700 dark:text-indigo-400 block font-medium">
                            {exam.courseTitle}
                          </span>
                          {exam.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{exam.description}</p>
                          )}
                          <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                            {exam.durationMinutes && <span>⏱️ {exam.durationMinutes} mins</span>}
                            <span>📝 {exam.questions?.length || 0} questions</span>
                            {exam.totalMarks && <span>🎯 {exam.totalMarks} marks</span>}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                          {isSubmitted ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                              <HiCheckCircle className="w-4 h-4" />
                              Exam Completed
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleLaunchInteractiveAssessment({
                                  assessmentType: "EXAM",
                                  examId: exam.id,
                                  courseId: exam.courseId || undefined,
                                  subject: exam.courseTitle,
                                  title: exam.title,
                                  questions: exam.questions,
                                })
                              }
                              disabled={isLoading}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition shadow-md shadow-purple-900/30 disabled:opacity-50"
                            >
                              {isLoading ? (
                                <>
                                  <HiArrowPath className="w-3.5 h-3.5 animate-spin" />
                                  <span>Loading Exam...</span>
                                </>
                              ) : (
                                <>
                                  <HiAcademicCap className="w-3.5 h-3.5" />
                                  <span>Take Online Exam</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section B: Course Assignments */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-xl space-y-4">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Continuous Assessment & Course Assignments
              </h4>

              {coursesState.some((c) => c.assignments && c.assignments.length > 0) ? (
                <div className="space-y-3">
                  {coursesState.flatMap((c) =>
                    c.assignments.map((a) => {
                      const isSubmitted = submittedMap[a.id];
                      const isLoading = loadingInteractiveForId === a.id;

                      return (
                        <div
                          key={a.id}
                          className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 dark:text-white text-sm">{a.title}</span>
                              {a.totalPoints && (
                                <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 font-mono text-[10px]">
                                  {a.totalPoints} pts
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-indigo-700 dark:text-indigo-400 block">
                              {c.title} ({c.code})
                            </span>
                            {a.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-xl">{a.description}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                                <HiCheckCircle className="w-4 h-4" />
                                Submitted & Graded
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleLaunchInteractiveAssessment({
                                      assessmentType: "ASSIGNMENT",
                                      assignmentId: a.id,
                                      courseId: c.id,
                                      subject: c.title,
                                      title: a.title,
                                      questions: a.questions,
                                    })
                                  }
                                  disabled={isLoading}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition shadow-md shadow-indigo-900/30 disabled:opacity-50"
                                >
                                  {isLoading ? (
                                    <>
                                      <HiArrowPath className="w-3.5 h-3.5 animate-spin" />
                                      <span>Opening...</span>
                                    </>
                                  ) : (
                                    <>
                                      <HiPlay className="w-3.5 h-3.5" />
                                      <span>Take Interactive Quiz</span>
                                    </>
                                  )}
                                </button>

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
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition border border-slate-300 dark:border-slate-700"
                                  title="Submit written response or link"
                                >
                                  <HiArrowUpTray className="w-3.5 h-3.5" />
                                  <span>Submit File/Link</span>
                                </button>
                              </>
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
          </div>
        )}

        {/* Tab 3: Grades & CBC */}
        {activeTab === "grades" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Term Assessment Report</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Official KICD CBC Performance Levels: EE (Exceeding Expectation), ME (Meeting Expectation), AE (Approaching Expectation), BE (Below Expectation).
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

            {gradesState.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                      <th className="py-3 font-semibold">Subject / Area</th>
                      <th className="py-3 font-semibold">Score</th>
                      <th className="py-3 font-semibold">CBC Performance Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {gradesState.map((g) => (
                      <tr key={g.id}>
                        <td className="py-3 font-medium text-slate-900 dark:text-white">{g.subject}</td>
                        <td className="py-3 font-mono text-slate-700 dark:text-slate-300">
                          {g.score !== null && g.score !== undefined ? `${g.score}%` : g.letterGrade}
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold ${
                              g.cbcRating === "EE"
                                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                                : g.cbcRating === "ME"
                                ? "bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30"
                                : g.cbcRating === "AE"
                                ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                : "bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Daily Attendance Log</h3>
            {attendance.recent && attendance.recent.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {attendance.recent.map((rec) => (
                  <div key={rec.id} className="py-3 flex justify-between items-center">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">{rec.date}</span>
                    <span
                      className={`px-3 py-0.5 rounded-full text-xs font-semibold ${
                        rec.status === "PRESENT"
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                          : rec.status === "LATE"
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                          : "bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
            <TimetableScheduleView
              companyId={school.id}
              currentClass={student.currentClass}
              schoolName={school.name}
            />
          </div>
        )}

        {/* Interactive Topic Study Notes, Flashcards & Mastery Check Modal */}
        {activeTopicStudy && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
            <div className="max-w-4xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 my-auto max-h-[92vh] overflow-y-auto">
              {/* Header */}
              <div className="flex justify-between items-start gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 text-xs font-bold border border-indigo-500/20">
                      {activeTopicStudy.courseTitle}
                    </span>
                    <span className="text-xs text-slate-600 dark:text-slate-400">• Topic Study Notes</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight mt-1">
                    {activeTopicStudy.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCompanionSubject(activeTopicStudy.courseTitle);
                      setCompanionTopic(activeTopicStudy.title);
                      setActiveTopicStudy(null);
                      setActiveTab("ai-companion");
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-xs font-semibold transition"
                  >
                    <HiPlay className="w-3.5 h-3.5" />
                    <span>Open in AI Companion</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTopicStudy(null)}
                    className="p-1.5 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                  >
                    <HiXMark className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* CBC Competencies & Core Values */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mr-1">
                  CBC Targets:
                </span>
                {activeTopicStudy.notes.cbcCompetencies.map((comp, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 text-[11px] font-medium"
                  >
                    🎯 {comp}
                  </span>
                ))}
                {activeTopicStudy.notes.cbcValues.map((val, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 text-[11px] font-medium"
                  >
                    💎 {val}
                  </span>
                ))}
              </div>

              {/* Topic Summary */}
              <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-500/20 text-xs text-indigo-700 dark:text-indigo-100 leading-relaxed">
                <span className="font-bold text-indigo-700 dark:text-indigo-300 block mb-1 uppercase tracking-wider text-[10px]">
                  Topic Overview & Summary
                </span>
                {activeTopicStudy.notes.summary}
              </div>

              {/* Key Points */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <HiLightBulb className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  Key Points to Remember
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {activeTopicStudy.notes.keyPoints.map((kp, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start gap-2"
                    >
                      <HiCheckCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                      <span className="text-slate-800 dark:text-slate-200">{kp}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Step-by-Step Study Sections */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <HiBookOpen className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  Concept Walkthrough & Worked Examples
                </h4>
                <div className="space-y-3">
                  {activeTopicStudy.notes.studySections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-2.5"
                    >
                      <h5 className="font-bold text-slate-900 dark:text-white text-sm text-indigo-700 dark:text-indigo-300">
                        {sec.heading}
                      </h5>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {sec.explanation}
                      </p>
                      {sec.example && (
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-500/20 text-indigo-700 dark:text-indigo-200 font-mono text-[11px] whitespace-pre-line">
                          {sec.example}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Flip Flashcards */}
              {activeTopicStudy.notes.flashcards.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <HiSparkles className="w-4 h-4 text-purple-700 dark:text-purple-400" />
                    Interactive Flashcards (Click to Flip)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeTopicStudy.notes.flashcards.map((fc, idx) => {
                      const isFlipped = !!flippedFlashcards[idx];
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setFlippedFlashcards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className={`p-4 rounded-2xl border text-left text-xs transition duration-200 flex flex-col justify-between min-h-[110px] ${
                            isFlipped
                              ? "bg-purple-50 dark:bg-purple-950/40 border-purple-500/40 text-purple-700 dark:text-purple-100 shadow-md shadow-purple-950/40"
                              : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider block mb-1 text-slate-600 dark:text-slate-400">
                              {isFlipped ? "Answer (Back)" : `Card #${idx + 1} (Front)`}
                            </span>
                            <p className="font-medium">{isFlipped ? fc.back : fc.front}</p>
                          </div>
                          <span className="text-[10px] text-slate-500 self-end mt-2">
                            {isFlipped ? "Click to see question ↺" : "Click to reveal answer ➔"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Universal Interactive Practice Activities */}
              <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                  <HiSparkles className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  Interactive Learning Practice
                </h4>
                {buildDefaultLessonActivities({
                  id: `topic-${activeTopicStudy.subject}-${activeTopicStudy.topic}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                  title: activeTopicStudy.topic,
                  objectives: activeTopicStudy.notes?.keyPoints,
                  description: activeTopicStudy.notes?.summary,
                }).map((act) => (
                  <ActivityRenderer
                    key={act.id}
                    activity={act}
                    onComplete={async (_evalRes, response, meta) => {
                      try {
                        await fetch("/api/learning/activity/submit", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            companyId: data.school.id,
                            contextType: "SCHOOL",
                            activity: act,
                            response,
                            timeSpentSeconds: meta?.timeSpentSeconds ?? 0,
                            attemptsCount: meta?.attemptsCount ?? 1,
                          }),
                        });
                      } catch {}
                    }}
                  />
                ))}
              </div>

              {/* Topic Mastery Check (3 Questions) */}
              <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <HiTrophy className="w-4 h-4 text-yellow-700 dark:text-yellow-400" />
                      Topic Mastery Check
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Answer the 3 questions below to receive instant KICD CBC ratings and +25 XP!
                    </p>
                  </div>
                  {topicQuizResult && (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Graded: {topicQuizResult.cbcRating} ({topicQuizResult.percentage}%)
                    </span>
                  )}
                </div>

                {/* Score Banner if completed */}
                {topicQuizResult && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-50 dark:from-emerald-950/50 via-white dark:via-slate-950 to-indigo-50 dark:to-indigo-950/50 border border-emerald-500/30 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-black text-xs">
                          {topicQuizResult.cbcRating} • {topicQuizResult.cbcRatingDescription}
                        </span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                          Score: {topicQuizResult.pointsEarned} / {topicQuizResult.totalPoints} ({topicQuizResult.percentage}%)
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 mt-1">{topicQuizResult.feedback}</p>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <span className="px-3 py-1 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold text-xs flex items-center gap-1">
                        <HiSparkles className="w-3.5 h-3.5 text-yellow-700 dark:text-yellow-300" />
                        +{topicQuizResult.xpAwarded} XP Earned!
                      </span>
                    </div>
                  </div>
                )}

                {/* Questions */}
                <div className="space-y-4">
                  {activeTopicStudy.notes.quickQuiz.map((q, qIdx) => {
                    const selected = topicQuizAnswers[String(qIdx)] || "";
                    const feedback = topicQuizResult?.questionReview?.[qIdx];

                    return (
                      <div
                        key={qIdx}
                        className={`p-4 rounded-2xl border text-xs space-y-3 ${
                          feedback
                            ? feedback.isCorrect
                              ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/30"
                              : "bg-rose-50 dark:bg-rose-950/20 border-rose-500/30"
                            : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <span className="font-bold text-slate-900 dark:text-white text-sm">
                            Question {qIdx + 1}: {q.questionText}
                          </span>
                          {feedback && (
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                feedback.isCorrect
                                  ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                  : "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                              }`}
                            >
                              {feedback.isCorrect ? "Correct ✓" : "Incorrect ✗"}
                            </span>
                          )}
                        </div>

                        {/* Options */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(q.options || []).map((opt, oIdx) => {
                            const isChosen = selected === opt;
                            const isTheCorrectAnswer = feedback && feedback.correctAnswer === opt;

                            return (
                              <button
                                key={oIdx}
                                type="button"
                                disabled={!!topicQuizResult || isGradingTopicQuiz}
                                onClick={() =>
                                  setTopicQuizAnswers((prev) => ({
                                    ...prev,
                                    [String(qIdx)]: opt,
                                  }))
                                }
                                className={`p-3 rounded-xl border text-left text-xs transition flex items-center justify-between ${
                                  isTheCorrectAnswer
                                    ? "bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-200 font-semibold"
                                    : isChosen
                                    ? "bg-indigo-600/30 border-indigo-500 text-slate-900 dark:text-white font-semibold"
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                                }`}
                              >
                                <span>{opt}</span>
                                {isChosen && <HiCheckCircle className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />}
                              </button>
                            );
                          })}
                        </div>

                        {/* Feedback Explanation */}
                        {feedback && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                            {!feedback.isCorrect && (
                              <p className="text-amber-700 dark:text-amber-300">
                                <strong>Correct Answer:</strong> {feedback.correctAnswer}
                              </p>
                            )}
                            {feedback.explanation && (
                              <p className="text-slate-600 dark:text-slate-400">
                                <strong>Explanation:</strong> {feedback.explanation}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {!topicQuizResult && (
                  <div className="pt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={handleGradeTopicQuiz}
                      disabled={
                        isGradingTopicQuiz ||
                        Object.keys(topicQuizAnswers).length < activeTopicStudy.notes.quickQuiz.length
                      }
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs transition shadow-lg shadow-indigo-950/50 disabled:opacity-50"
                    >
                      {isGradingTopicQuiz ? (
                        <>
                          <HiArrowPath className="w-4 h-4 animate-spin" />
                          <span>Grading Answers & Calculating CBC...</span>
                        </>
                      ) : (
                        <>
                          <HiCheckCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                          <span>Submit & Grade Topic Mastery</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Interactive Assignment / Exam Runner Modal */}
        {activeInteractiveAssessment && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
            <div className="max-w-3xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 my-auto max-h-[92vh] overflow-y-auto">
              {/* Header */}
              <div className="flex justify-between items-start gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-400 text-xs font-bold border border-purple-500/20">
                      {activeInteractiveAssessment.assessmentType === "EXAM"
                        ? "Online Examination"
                        : "Continuous Assessment"}
                    </span>
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      • {activeInteractiveAssessment.subject}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight mt-1">
                    {activeInteractiveAssessment.title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveInteractiveAssessment(null)}
                  className="p-1.5 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  <HiXMark className="w-5 h-5" />
                </button>
              </div>

              {/* Assessment Scorecard Banner if completed */}
              {assessmentResult && (
                <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-50 dark:from-emerald-950/60 via-white dark:via-slate-950 to-purple-50 dark:to-purple-950/60 border border-emerald-500/40 text-xs space-y-3">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-emerald-500 text-slate-950 font-black text-xs">
                        {assessmentResult.cbcRating} ({assessmentResult.letterGrade})
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        {assessmentResult.cbcRatingDescription}
                      </span>
                    </div>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                      {assessmentResult.pointsEarned} / {assessmentResult.totalPoints} Marks ({assessmentResult.percentage}%)
                    </span>
                  </div>

                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed">{assessmentResult.feedback}</p>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span className="px-3 py-1 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold text-xs flex items-center gap-1">
                      <HiSparkles className="w-3.5 h-3.5 text-yellow-700 dark:text-yellow-300" />
                      +{assessmentResult.xpAwarded} XP Added!
                    </span>
                    {assessmentResult.badgesAwarded?.map((b: string, i: number) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-xl bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-xs font-semibold"
                      >
                        🏅 {b}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Universal Interactive Questions list */}
              <div className="space-y-4">
                {activeInteractiveAssessment.questions.map((q, idx) => {
                  const qKey = q.id || String(idx);
                  const selected = assessmentAnswers[qKey] || "";
                  const feedback = assessmentResult?.questionReview?.[idx];
                  const options = Array.isArray(q.options) ? q.options : [];
                  const correctIdx = q.correctAnswer ? Math.max(0, options.indexOf(q.correctAnswer)) : 0;

                  if (!assessmentResult && options.length >= 2) {
                    const interactiveAct = {
                      id: `${activeInteractiveAssessment.id}-${qKey}`,
                      title: `Question ${idx + 1}`,
                      topic: activeInteractiveAssessment.title,
                      type: "MULTIPLE_CHOICE" as const,
                      points: q.points || 5,
                      payload: {
                        question: q.questionText,
                        options,
                        correctIndex: correctIdx,
                        explanation: q.explanation || "Answer recorded for official CBC grading.",
                      },
                    };
                    return (
                      <div key={qKey} className="space-y-1">
                        <ActivityRenderer
                          activity={interactiveAct}
                          initialResponse={
                            selected && options.includes(selected)
                              ? { selectedIndex: options.indexOf(selected) }
                              : undefined
                          }
                          onComplete={(_res, resp) => {
                            const chosen =
                              typeof resp?.selectedIndex === "number"
                                ? options[resp.selectedIndex]
                                : "";
                            if (chosen) {
                              setAssessmentAnswers((prev) => ({
                                ...prev,
                                [qKey]: chosen,
                              }));
                            }
                          }}
                        />
                        {selected && (
                          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 px-2">
                            Selected for submission: {selected}
                          </p>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={idx}
                      className={`p-4 rounded-2xl border text-xs space-y-3 ${
                        feedback
                          ? feedback.isCorrect
                            ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/30"
                            : "bg-rose-50 dark:bg-rose-950/20 border-rose-500/30"
                          : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <span className="font-bold text-slate-900 dark:text-white text-sm">
                          Question {idx + 1}: {q.questionText}
                        </span>
                        {feedback && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              feedback.isCorrect
                                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                : "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {feedback.isCorrect ? "Correct ✓" : "Incorrect ✗"}
                          </span>
                        )}
                      </div>

                      {/* Options */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(q.options || []).map((opt, oIdx) => {
                          const isChosen = selected === opt;
                          const isTheCorrectAnswer = feedback && feedback.correctAnswer === opt;

                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={!!assessmentResult || isGradingAssessment}
                              onClick={() =>
                                setAssessmentAnswers((prev) => ({
                                  ...prev,
                                  [qKey]: opt,
                                }))
                              }
                              className={`p-3 rounded-xl border text-left text-xs transition flex items-center justify-between ${
                                isTheCorrectAnswer
                                  ? "bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-200 font-semibold"
                                  : isChosen
                                  ? "bg-indigo-600/30 border-indigo-500 text-slate-900 dark:text-white font-semibold"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                              }`}
                            >
                              <span>{opt}</span>
                              {isChosen && <HiCheckCircle className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />}
                            </button>
                          );
                        })}
                      </div>

                      {feedback && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                          {!feedback.isCorrect && (
                            <p className="text-amber-700 dark:text-amber-300">
                              <strong>Correct Answer:</strong> {feedback.correctAnswer}
                            </p>
                          )}
                          {feedback.explanation && (
                            <p className="text-slate-600 dark:text-slate-400">
                              <strong>Explanation:</strong> {feedback.explanation}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                {assessmentResult ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveInteractiveAssessment(null);
                      setActiveTab("grades");
                    }}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition shadow-lg shadow-indigo-950/50"
                  >
                    <HiAcademicCap className="w-4 h-4" />
                    <span>View in Report Card & CBC</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitInteractiveAssessment}
                    disabled={
                      isGradingAssessment ||
                      Object.keys(assessmentAnswers).length < activeInteractiveAssessment.questions.length
                    }
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs transition shadow-lg shadow-purple-950/50 disabled:opacity-50"
                  >
                    {isGradingAssessment ? (
                      <>
                        <HiArrowPath className="w-4 h-4 animate-spin" />
                        <span>Submitting & Grading...</span>
                      </>
                    ) : (
                      <>
                        <HiPaperAirplane className="w-4 h-4" />
                        <span>Submit Assessment & Get Grade</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Homework Submission Modal */}
        {activeSubmissionModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Submit Homework
                  </h3>
                  <p className="text-xs text-indigo-700 dark:text-indigo-400 mt-0.5">
                    {activeSubmissionModal.courseTitle} • {activeSubmissionModal.assignmentTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSubmissionModal(null)}
                  className="p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <HiXMark className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleHomeworkSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Student Notes / Answer Text
                  </label>
                  <textarea
                    rows={4}
                    value={submissionContent}
                    onChange={(e) => setSubmissionContent(e.target.value)}
                    placeholder="Type your homework response or exercise notes here..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Document / Image URL (Google Drive, Cloud File, or Photo)
                  </label>
                  <input
                    type="url"
                    value={submissionUrl}
                    onChange={(e) => setSubmissionUrl(e.target.value)}
                    placeholder="https://drive.google.com/... or https://..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Optional: paste a link to your scanned notebook or PDF.</p>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveSubmissionModal(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium"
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

        {/* Tab 4: Attendance */}
        {activeTab === "attendance" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Daily Attendance Log</h3>
            {attendance.recent && attendance.recent.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {attendance.recent.map((rec) => (
                  <div key={rec.id} className="py-3 flex justify-between items-center">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">{rec.date}</span>
                    <span
                      className={`px-3 py-0.5 rounded-full text-xs font-semibold ${
                        rec.status === "PRESENT"
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                          : rec.status === "LATE"
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                          : "bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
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

