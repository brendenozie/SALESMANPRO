import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import {
  assertSchoolRole,
  assertTeacherCourseAccess,
  resolveSchoolActorContext,
} from "@/lib/school/schoolAuthContext";
import {
  amendGradeWithAudit,
  getEffectiveGradingPolicy,
  resolveGradeLabel,
} from "@/lib/school/assessmentPolicyService";
import { isUnset } from "@/lib/isUnset";
import { currentTerm } from "@/lib/school/marks";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const bulkMarkSchema = z.object({
  companyId: z.string().optional(),
  slug: z.string().optional(),
  courseId: z.string().min(1),
  termId: z.string().optional(),
  academicYearId: z.string().optional(),
  examId: z.string().optional(),
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1),
        existingGradeId: z.string().optional(),
        score: z.number().min(0),
        maxScore: z.number().positive().optional(),
        assessmentStatus: z
          .enum(["ASSESSED", "ABSENT", "EXEMPTED", "INCOMPLETE", "NOT_ASSESSED"])
          .default("ASSESSED"),
        comments: z.string().optional(),
        amendmentReason: z.string().optional(),
      })
    )
    .min(1),
});

export const GET = withApiHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId") || undefined;
  const termId = searchParams.get("termId") || undefined;

  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: searchParams.get("companyId") || undefined,
    slug: searchParams.get("slug") || undefined,
  });

  assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "view class marking roster");
  if (courseId) assertTeacherCourseAccess(ctx, courseId);

  const [courses, terms, students, grades] = await Promise.all([
    prisma.course.findMany({
      where: {
        companyId: ctx.companyId,
        ...(ctx.role === "TEACHER"
          ? { id: { in: ctx.assignedCourseIds } }
          : {}),
      },
      select: { id: true, title: true, code: true },
      take: 50,
    }),
    prisma.term.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { startDate: "desc" },
      select: { id: true, name: true, lifecycleStatus: true, academicYearId: true },
      take: 10,
    }),
    prisma.student.findMany({
      where: {
        companyId: ctx.companyId,
        ...(ctx.role === "TEACHER"
          ? {
              StudentAcademicLevel: {
                some: { classRoomId: { in: ctx.assignedClassroomIds } },
              },
            }
          : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNumber: true,
        currentClass: true,
        StudentAcademicLevel: {
          orderBy: { assignedAt: "desc" },
          take: 1,
          select: { academicLevelId: true },
        },
      },
      orderBy: { firstName: "asc" },
      take: 80,
    }),
    courseId
      ? prisma.grade.findMany({
          where: {
            companyId: ctx.companyId,
            courseId,
            ...(termId ? { termId } : {}),
          },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  const gradeByStudent: Record<string, any> = {};
  for (const g of grades) {
    if (!gradeByStudent[g.studentId]) {
      gradeByStudent[g.studentId] = g;
    }
  }

  return formatResponse(
    true,
    {
      courses,
      terms,
      roster: students.map((s) => ({
        studentId: s.id,
        studentName: `${s.firstName} ${s.lastName}`.trim(),
        admissionNumber: s.admissionNumber,
        currentClass: s.currentClass,
        academicLevelId: s.StudentAcademicLevel?.[0]?.academicLevelId || null,
        grade: gradeByStudent[s.id] || null,
      })),
    },
    "Class marking roster loaded",
    200
  );
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const parsed = await parseJsonBody(request, bulkMarkSchema);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const ctx = await resolveSchoolActorContext({
    req: request,
    companyId: body.companyId,
    slug: body.slug,
  });

  assertSchoolRole(ctx, ["SCHOOL_ADMIN", "TEACHER"], "enter or update student marks");
  assertTeacherCourseAccess(ctx, body.courseId);

  if (body.termId) {
    const term = await prisma.term.findFirst({
      where: { id: body.termId, companyId: ctx.companyId },
      select: { lifecycleStatus: true },
    });
    if (term?.lifecycleStatus === "CLOSED") {
      return formatResponse(
        false,
        null,
        "This term is CLOSED. Authorized reopening is required before saving marks.",
        403
      );
    }
  }

  const classFilter = ctx.role === "TEACHER"
    ? { OR: [{ StudentAcademicLevel: { some: { classRoomId: { in: ctx.assignedClassroomIds } } } }, { enrolledCourses: { some: { courseId: body.courseId } } }] }
    : {};
  const studentIds = Array.from(new Set(body.entries.map((e) => e.studentId)));
  const [course, exam, pupils] = await Promise.all([
    prisma.course.findFirst({ where: { id: body.courseId, companyId: ctx.companyId }, select: { id: true } }),
    body.examId ? prisma.exam.findFirst({ where: { id: body.examId, courseId: body.courseId, companyId: ctx.companyId }, select: { totalPoints: true } }) : null,
    prisma.student.count({ where: { id: { in: studentIds }, companyId: ctx.companyId, ...classFilter } }),
  ]);
  if (!course || (body.examId && !exam)) return formatResponse(false, null, "This assessment does not belong to the school.", 404);
  if (pupils !== studentIds.length) return formatResponse(false, null, "Some of these pupils are not in your classes.", 403);
  if (body.entries.some((e) => e.score > (exam?.totalPoints || e.maxScore || 100))) return formatResponse(false, null, "A mark is higher than what the assessment is out of.", 400);
  const term = await currentTerm(ctx.companyId, body.termId);

  const policy = await getEffectiveGradingPolicy(ctx.companyId);
  let savedCount = 0;
  let amendedCount = 0;

  for (const entry of body.entries) {
    const maxScore = exam?.totalPoints || entry.maxScore || 100;
    const pct = Math.max(0, Math.min(100, (entry.score / maxScore) * 100));
    const resolved = resolveGradeLabel(pct, policy);
    const status = entry.assessmentStatus;

    {
      // Without the mark's id, the pupil's mark for this same assessment is the one being corrected.
      const existing = await prisma.grade.findFirst({
        where: {
          companyId: ctx.companyId,
          studentId: entry.studentId,
          courseId: body.courseId,
          ...(entry.existingGradeId
            ? { id: entry.existingGradeId }
            : body.examId
              ? { examId: body.examId }
              : { AND: [isUnset("examId"), isUnset("courseAssignmentId"), ...(term ? [{ termId: term.id }] : [])] as any[] }),
        },
      });
      if (existing) {
        if (existing.isPublished) {
          await amendGradeWithAudit({
            companyId: ctx.companyId,
            gradeId: existing.id,
            newScore: entry.score,
            newStatus: status,
            reason: entry.amendmentReason || "Teacher bulk moderation correction",
            amendedById: ctx.userId || ctx.actorId,
          });
          amendedCount++;
        } else {
          await prisma.grade.update({
            where: { id: existing.id },
            data: {
              score: entry.score,
              maxScore,
              assessmentStatus: status as any,
              gradeValue: status === "ASSESSED" ? resolved.label : status,
              gradeStatus:
                status === "ASSESSED"
                  ? resolved.passed
                    ? "PASSED"
                    : "FAILED"
                  : "PENDING",
              comments: entry.comments ?? existing.comments,
            },
          });
          savedCount++;
        }
        continue;
      }
    }

    await prisma.grade.create({
      data: {
        companyId: ctx.companyId,
        studentId: entry.studentId,
        courseId: body.courseId,
        termId: term?.id,
        academicYearId: term?.academicYearId || undefined,
        examId: body.examId || undefined,
        recordedById: ctx.educatorId || undefined,
        score: entry.score,
        maxScore,
        assessmentStatus: status as any,
        gradeValue: status === "ASSESSED" ? resolved.label : status,
        gradeStatus:
          status === "ASSESSED"
            ? resolved.passed
              ? "PASSED"
              : "FAILED"
            : "PENDING",
        comments: entry.comments || undefined,
      },
    });
    savedCount++;
  }

  return formatResponse(
    true,
    { savedCount, amendedCount },
    `Saved ${savedCount} mark(s) and logged ${amendedCount} audited amendment(s).`,
    200
  );
});
