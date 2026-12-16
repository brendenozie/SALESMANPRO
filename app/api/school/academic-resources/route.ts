import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import {
  assertSchoolRole,
  assertTeacherCourseAccess,
  resolveSchoolActorContext,
} from "@/lib/school/schoolAuthContext";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { LearningActivityDefinition } from "@/lib/learning-engine/activityEngine";

export const GET = withApiHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId") || undefined;
  const slug = searchParams.get("slug") || undefined;
  const courseId = searchParams.get("courseId") || undefined;
  const academicLevelId = searchParams.get("academicLevelId") || undefined;
  const classroomId = searchParams.get("classroomId") || undefined;

  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId,
    slug,
  });

  assertSchoolRole(
    ctx,
    ["SCHOOL_ADMIN", "TEACHER"],
    "view school academic resources"
  );

  if (courseId) {
    assertTeacherCourseAccess(ctx, courseId);
  }

  const scopedCourseIds = courseId
    ? [courseId]
    : ctx.role === "TEACHER" && ctx.assignedCourseIds.length > 0
    ? ctx.assignedCourseIds
    : undefined;

  const [lessons, exams, assignments, activityAssignments, tasks, pendingApprovals] =
    await Promise.all([
      prisma.lesson
        .findMany({
          where: {
            module: {
              course: {
                companyId: ctx.companyId,
                ...(scopedCourseIds ? { id: { in: scopedCourseIds } } : {}),
                ...(academicLevelId
                  ? { academicLevels: { some: { academicLevelId } } }
                  : {}),
              },
            },
          },
          include: {
            module: {
              include: {
                course: { select: { id: true, title: true, code: true } },
              },
            },
          },
          orderBy: { id: "desc" },
          take: 40,
        })
        .catch(() => []),

      prisma.exam
        .findMany({
          where: {
            companyId: ctx.companyId,
            ...(scopedCourseIds ? { courseId: { in: scopedCourseIds } } : {}),
            ...(academicLevelId ? { academicLevelId } : {}),
          },
          include: {
            course: { select: { id: true, title: true, code: true } },
            academicLevel: { select: { id: true, name: true } },
            _count: { select: { questions: true } },
          },
          orderBy: { id: "desc" },
          take: 30,
        })
        .catch(() => []),

      prisma.courseAssignment
        .findMany({
          where: {
            companyId: ctx.companyId,
            ...(scopedCourseIds ? { courseId: { in: scopedCourseIds } } : {}),
          },
          include: {
            course: { select: { id: true, title: true, code: true } },
            _count: { select: { courseAssignmentQuestions: true } },
          },
          orderBy: { id: "desc" },
          take: 30,
        })
        .catch(() => []),

      prisma.activityAssignment
        .findMany({
          where: {
            companyId: ctx.companyId,
            isActive: true,
            ...(classroomId ? { classroomId } : {}),
          },
          include: {
            activity: {
              select: {
                id: true,
                title: true,
                description: true,
                isPublished: true,
                isAiGenerated: true,
                activityType: { select: { name: true, slug: true, icon: true } },
              },
            },
            classroom: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 30,
        })
        .catch(() => []),

      prisma.aIAgentTask
        .findMany({
          where: {
            companyId: ctx.companyId,
            taskType: { in: ["SCHOOL_SCHEME_OF_WORK", "SCHOOL_LESSON_PLAN"] },
            ...(ctx.role === "TEACHER" ? { userId: ctx.userId || ctx.actorId } : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 40,
        })
        .catch(() => []),

      prisma.aIAgentApproval
        .findMany({
          where: {
            companyId: ctx.companyId,
            status: "PENDING",
          },
          orderBy: { createdAt: "desc" },
          take: 40,
        })
        .catch(() => []),
    ]);

  // Match pending approval IDs onto resources
  const approvalBySource = new Map<string, string>();
  for (const ap of pendingApprovals) {
    const p = (ap.proposedAction as any) || {};
    if (p.savedLessonId) approvalBySource.set(`lesson:${p.savedLessonId}`, ap.id);
    if (p.examId) approvalBySource.set(`exam:${p.examId}`, ap.id);
    if (p.assignmentId) approvalBySource.set(`assignment:${p.assignmentId}`, ap.id);
    if (ap.taskId) approvalBySource.set(`task:${ap.taskId}`, ap.id);
  }

  const schemesOfWork = tasks
    .filter((t) => t.taskType === "SCHOOL_SCHEME_OF_WORK")
    .filter((t) => {
      const inp = (t.input as any) || {};
      if (courseId && inp.courseId && inp.courseId !== courseId) return false;
      if (academicLevelId && inp.academicLevelId && inp.academicLevelId !== academicLevelId) return false;
      if (classroomId && inp.classroomId && inp.classroomId !== classroomId) return false;
      return true;
    })
    .map((t) => ({
      id: t.id,
      title: t.title || (t.result as any)?.title || "Scheme of Work",
      status: t.status,
      approvalId: approvalBySource.get(`task:${t.id}`) || null,
      result: t.result,
      createdAt: t.createdAt,
    }));

  return formatResponse(
    true,
    {
      actorRole: ctx.role,
      canApprove: ctx.role === "SCHOOL_ADMIN",
      lessonPlans: lessons.map((l) => ({
        id: l.id,
        title: l.title,
        description: l.description,
        isPublished: l.isPublished,
        duration: l.duration,
        courseId: l.module?.course?.id,
        courseTitle: l.module?.course?.title,
        approvalId: approvalBySource.get(`lesson:${l.id}`) || null,
      })),
      schemesOfWork,
      exams: exams.map((ex) => ({
        id: ex.id,
        title: ex.title,
        isPublished: ex.isPublished,
        totalPoints: ex.totalPoints,
        questionCount: ex._count?.questions || 0,
        courseTitle: ex.course?.title,
        academicLevelName: ex.academicLevel?.name,
        approvalId: approvalBySource.get(`exam:${ex.id}`) || null,
      })),
      assignments: assignments.map((a) => ({
        id: a.id,
        title: a.title,
        status: a.status,
        maxGrade: a.maxGrade,
        dueDate: a.dueDate,
        questionCount: a._count?.courseAssignmentQuestions || 0,
        courseTitle: a.course?.title,
        approvalId: approvalBySource.get(`assignment:${a.id}`) || null,
      })),
      playgroupPacks: activityAssignments.map((aa) => ({
        id: aa.id,
        activityId: aa.activity?.id,
        title: aa.activity?.title || "Activity Pack",
        description: aa.activity?.description,
        typeName: aa.activity?.activityType?.name,
        typeIcon: aa.activity?.activityType?.icon,
        classroomName: aa.classroom?.name,
        isPublished: aa.activity?.isPublished ?? true,
      })),
    },
    "Academic resources retrieved",
    200
  );
});

const patchResourceSchema = z.object({
  companyId: z.string().optional(),
  slug: z.string().optional(),
  targetType: z.enum(["EXAM", "ASSIGNMENT"]),
  targetId: z.string().min(1),
  activities: z.array(z.any()).min(1),
});

function convertActivitiesToQuestions(activities: LearningActivityDefinition[]) {
  const questions: Array<{
    questionText: string;
    questionType: "MULTIPLE_CHOICE" | "SHORT_ANSWER" | "TRUE_FALSE";
    options: string[];
    correctAnswer: string;
    points: number;
  }> = [];

  for (const act of activities) {
    const p: any = act.payload || {};
    const pts = Number(act.points || 10);
    if (act.type === "MULTIPLE_CHOICE" && p.question && Array.isArray(p.options)) {
      questions.push({
        questionText: String(p.question),
        questionType: "MULTIPLE_CHOICE",
        options: p.options.map(String),
        correctAnswer: String(p.options[p.correctIndex ?? 0] ?? p.options[0] ?? ""),
        points: pts,
      });
    } else if (act.type === "TRUE_FALSE" && Array.isArray(p.statements)) {
      for (const st of p.statements) {
        questions.push({
          questionText: String(st.statement || act.title),
          questionType: "TRUE_FALSE",
          options: ["True", "False"],
          correctAnswer: st.isTrue ? "True" : "False",
          points: Math.max(1, Math.round(pts / Math.max(1, p.statements.length))),
        });
      }
    } else if (act.type === "SHORT_ANSWER" && p.question) {
      questions.push({
        questionText: String(p.question),
        questionType: "SHORT_ANSWER",
        options: [],
        correctAnswer: String((p.acceptedAnswers || [])[0] || ""),
        points: pts,
      });
    } else {
      questions.push({
        questionText: `${act.title}${act.instructions ? `: ${act.instructions}` : ""}`,
        questionType: "SHORT_ANSWER",
        options: [],
        correctAnswer: String(p.correctAnswer || p.targetWord || "See interactive rubric"),
        points: pts,
      });
    }
  }
  return questions;
}

export const PATCH = withApiHandler(async (request: NextRequest) => {
  const parsed = await parseJsonBody(request, patchResourceSchema);
  if (!parsed.success) return parsed.response;

  const { companyId, slug, targetType, targetId, activities } = parsed.data;
  const ctx = await resolveSchoolActorContext({ req: request, companyId, slug });
  assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "update exam or assignment drafts");

  const mappedQuestions = convertActivitiesToQuestions(activities as LearningActivityDefinition[]);

  if (targetType === "EXAM") {
    const exam = await prisma.exam.findFirst({
      where: { id: targetId, companyId: ctx.companyId },
      select: { id: true, courseId: true, isPublished: true },
    });
    if (!exam) return formatResponse(false, null, "Exam not found", 404);
    assertTeacherCourseAccess(ctx, exam.courseId);
    if (exam.isPublished && ctx.role !== "SCHOOL_ADMIN") {
      return formatResponse(false, null, "Published exams require Principal/Admin approval to modify", 403);
    }

    await prisma.examQuestion.deleteMany({ where: { examId: exam.id } });
    await prisma.examQuestion.createMany({
      data: mappedQuestions.map((q, idx) => ({
        examId: exam.id,
        questionText: q.questionText,
        questionType: q.questionType as any,
        options: q.options,
        correctAnswer: q.correctAnswer,
        points: q.points,
        order: idx + 1,
      })),
    });
    const totalPoints = mappedQuestions.reduce((s, q) => s + q.points, 0);
    await prisma.exam.update({ where: { id: exam.id }, data: { totalPoints } });

    return formatResponse(true, { examId: exam.id, questionCount: mappedQuestions.length }, "Exam draft updated", 200);
  }

  const assignment = await prisma.courseAssignment.findFirst({
    where: { id: targetId, companyId: ctx.companyId },
    select: { id: true, courseId: true, status: true },
  });
  if (!assignment) return formatResponse(false, null, "Assignment not found", 404);
  assertTeacherCourseAccess(ctx, assignment.courseId);
  if (assignment.status === "Published" && ctx.role !== "SCHOOL_ADMIN") {
    return formatResponse(false, null, "Published assignments require Principal/Admin approval to modify", 403);
  }

  await prisma.courseAssignmentQuestion.deleteMany({ where: { courseAssignmentId: assignment.id } });
  await prisma.courseAssignmentQuestion.createMany({
    data: mappedQuestions.map((q, idx) => ({
      courseAssignmentId: assignment.id,
      questionText: q.questionText,
      questionType: q.questionType as any,
      options: q.options,
      correctAnswer: q.correctAnswer,
      points: q.points,
      order: idx + 1,
    })),
  });
  const maxGrade = mappedQuestions.reduce((s, q) => s + q.points, 0);
  await prisma.courseAssignment.update({ where: { id: assignment.id }, data: { maxGrade } });

  return formatResponse(true, { assignmentId: assignment.id, questionCount: mappedQuestions.length }, "Assignment draft updated", 200);
});
