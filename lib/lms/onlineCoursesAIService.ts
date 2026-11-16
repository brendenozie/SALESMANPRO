import prisma from "@/server/db/prismadb";
import { centralAIService } from "@/lib/ai/aiService";
import { AICapability, AIExecutionContext } from "@/lib/ai/types";

const LMS_AI_FEATURE = "online_courses_lms";

function buildContext(companyId: string, userId: string, userRole: string): AIExecutionContext {
  return {
    companyId,
    userId,
    userRole,
    feature: LMS_AI_FEATURE,
    capability: AICapability.TEXT,
  };
}

export async function askOnlineLearnerTutor(params: {
  companyId: string;
  userId: string;
  userRole: string;
  courseId: string;
  lessonId?: string;
  question: string;
}) {
  const course = await prisma.course.findFirst({
    where: { id: params.courseId, companyId: params.companyId },
    include: {
      modules: {
        orderBy: { order: "asc" },
        include: {
          lessons: {
            orderBy: { order: "asc" },
            select: { id: true, title: true, description: true, content: true },
          },
        },
      },
    },
  });

  if (!course) {
    throw new Error("Course not found for this academy.");
  }

  const activeLesson = params.lessonId
    ? course.modules.flatMap((m) => m.lessons).find((l) => l.id === params.lessonId)
    : undefined;

  const syllabusContext = course.modules
    .map(
      (m, idx) =>
        `Module ${idx + 1}: ${m.title}\n` +
        m.lessons.map((l) => `- ${l.title}: ${l.description || ""}`).join("\n")
    )
    .join("\n");

  const lessonSnippet = activeLesson
    ? `Current Lesson: ${activeLesson.title}\nDescription: ${activeLesson.description || ""}\nContent: ${(activeLesson.content || "").slice(0, 1500)}`
    : "No specific lesson selected.";

  const prompt = [
    `You are an Online Course Learning Companion for the course "${course.title}".`,
    `Ground your answer in the approved course materials below. Clearly distinguish what comes from the course materials versus general background explanation. Never invent instructor deadlines, grading policies, or course requirements not stated in the materials.`,
    `\nCourse Syllabus:\n${syllabusContext}`,
    `\n${lessonSnippet}`,
    `\nLearner Question: ${params.question}`,
  ].join("\n");

  let answerText = "";
  try {
    const result = await centralAIService.execute(
      buildContext(params.companyId, params.userId, params.userRole),
      async () => ({
        prompt,
        systemPrompt:
          "You are a helpful, accurate online course tutor. Be concise, encouraging, and faithful to the provided course materials.",
      })
    );
    answerText =
      typeof result.data === "string"
        ? result.data
        : (result.data as any)?.text || String(result.data || "");
  } catch {
    answerText = activeLesson
      ? `Based on "${activeLesson.title}" in ${course.title}: ${
          activeLesson.description ||
          (activeLesson.content || "").slice(0, 300) ||
          "Focus on the core objectives in this module and complete the interactive practice check below."
        }`
      : `In "${course.title}", review the module syllabus and interactive flashcards to reinforce the key concepts for your question.`;
  }

  return {
    answer: answerText,
    groundedCourse: course.title,
    groundedLesson: activeLesson?.title || null,
  };
}

export async function generateInstructorCourseOutline(params: {
  companyId: string;
  userId: string;
  userRole: string;
  topic: string;
  targetAudience?: string;
  moduleCount?: number;
}) {
  const count = Math.min(8, Math.max(2, params.moduleCount || 4));
  const prompt = [
    `Create a structured online course outline (DRAFT for instructor review) for the topic: "${params.topic}".`,
    params.targetAudience ? `Target audience: ${params.targetAudience}.` : "",
    `Include: 1) Course Title & Summary, 2) 3–5 Measurable Learning Objectives, 3) ${count} Modules with 2–4 ordered Lessons each, and 4) 3 sample formative quiz questions.`,
    `Mark clearly that this is an editable draft requiring instructor approval before publishing.`,
  ]
    .filter(Boolean)
    .join("\n");

  const result = await centralAIService.execute(
    buildContext(params.companyId, params.userId, params.userRole),
    async () => ({
      prompt,
      systemPrompt:
        "You are an instructional design assistant for online course creators. Produce structured, practical, editable draft outlines.",
    })
  );

  return {
    isDraft: true,
    outline: typeof result.data === "string" ? result.data : (result.data as any)?.text || String(result.data || ""),
  };
}

export async function getAcademyAdminQualitySummary(params: {
  companyId: string;
  userId: string;
  userRole: string;
}) {
  const [courses, enrollments, certificates] = await Promise.all([
    prisma.course.findMany({
      where: { companyId: params.companyId },
      include: { modules: { include: { lessons: { select: { id: true } } } } },
    }),
    prisma.courseEnrollment.findMany({
      where: { companyId: params.companyId },
      select: { progress: true, status: true },
    }),
    prisma.courseCertificate.count({ where: { companyId: params.companyId, revokedAt: null } }),
  ]);

  const published = courses.filter((c) => c.status === "PUBLISHED").length;
  const draft = courses.filter((c) => c.status !== "PUBLISHED").length;
  const emptyCourses = courses.filter((c) => c.modules.length === 0).map((c) => c.title);
  const avgProgress =
    enrollments.length > 0
      ? Math.round(enrollments.reduce((s, e) => s + (e.progress || 0), 0) / enrollments.length)
      : 0;

  const prompt = [
    `Summarize the operational quality of this Online Learning Academy based on verified metrics:`,
    `- Published Courses: ${published}, Draft/Unpublished Courses: ${draft}`,
    `- Courses with 0 modules: ${emptyCourses.length > 0 ? emptyCourses.join(", ") : "None"}`,
    `- Total Enrolments: ${enrollments.length}, Average Learner Progress: ${avgProgress}%, Issued Certificates: ${certificates}`,
    `Provide 3 concise, actionable quality recommendations for the Academy Administrator.`,
  ].join("\n");

  const result = await centralAIService.execute(
    buildContext(params.companyId, params.userId, params.userRole),
    async () => ({
      prompt,
      systemPrompt: "You are an Online Academy Operations Advisor. Be concise and actionable.",
    })
  );

  return {
    metrics: { published, draft, emptyCoursesCount: emptyCourses.length, enrollments: enrollments.length, avgProgress, certificates },
    summary: typeof result.data === "string" ? result.data : (result.data as any)?.text || String(result.data || ""),
  };
}
