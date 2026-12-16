import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import {
  assertSchoolRole,
  assertTeacherCourseAccess,
  resolveSchoolActorContext,
} from "@/lib/school/schoolAuthContext";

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
