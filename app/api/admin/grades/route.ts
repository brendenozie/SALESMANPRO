import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getEffectiveGradingPolicy } from "@/lib/school/assessmentPolicyService";
import { currentTerm, saveMark } from "@/lib/school/marks";
import { scopedStudentWhere, teacherReaches, teacherScope } from "@/lib/school/portalAccess";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// =========================================================================
// GET: Fetch Gradebook, Courses, Classroom Roster, and Student Marks
// =========================================================================
export const GET = withApiHandler(
  async (request: Request, context: any) => {
    const { searchParams } = new URL(request.url);
    const companyId = context.companyId;
    const courseId = searchParams.get("courseId");
    const classroomId = searchParams.get("classroomId");
    const assessmentId = searchParams.get("assessmentId"); // assignmentId or examId

    if (!companyId) {
      return formatResponse(false, null, "companyId is required", 400);
    }

    try {
      // A class teacher sees their own subjects, classes and pupils. Null means no limit.
      const scope = await teacherScope(context.user, companyId);
      if (courseId && !(await teacherReaches(scope, { courseId }))) {
        return formatResponse(false, null, "This is not one of your subjects.", 403);
      }

      // 1. Fetch active courses and classrooms in company
      const [courses, classrooms] = await Promise.all([
        prisma.course.findMany({
          where: {
            companyId,
            ...(scope ? { OR: [{ id: { in: scope.courseIds } }, { academicLevels: { some: { academicLevelId: { in: scope.assignedLevelIds } } } }] } : {}),
          },
          select: { id: true, title: true, code: true },
          orderBy: { title: "asc" },
          take: 200,
        }),
        prisma.classroom.findMany({
          where: { companyId, ...(scope ? { OR: [{ id: { in: scope.classroomIds } }, { academicLevelId: { in: scope.levelIds } }] } : {}) },
          select: { id: true, name: true, academicLevelId: true },
          orderBy: { name: "asc" },
          take: 200,
        }),
      ]);

      const selectedCourseId = courseId || courses[0]?.id;

      // 2. Fetch assessments (Exams and CourseAssignments) for selected course
      let assessments: Array<{
        id: string;
        name: string;
        type: "ASSIGNMENT" | "EXAM";
        maxScore: number;
        dueDate?: string | null;
      }> = [];

      if (selectedCourseId) {
        const [courseAssignments, exams] = await Promise.all([
          prisma.courseAssignment.findMany({
            where: { courseId: selectedCourseId, course: { companyId } },
            select: {
              id: true,
              title: true,
              maxGrade: true,
              dueDate: true,
            },
            orderBy: { dueDate: "asc" },
          }),
          prisma.exam.findMany({
            where: { courseId: selectedCourseId, companyId },
            select: {
              id: true,
              title: true,
              totalPoints: true,
              date: true,
            },
            orderBy: { date: "asc" },
          }),
        ]);

        assessments = [
          ...courseAssignments.map((a) => ({
            id: a.id,
            name: a.title,
            type: "ASSIGNMENT" as const,
            maxScore: a.maxGrade || 100,
            dueDate: a.dueDate?.toISOString() || null,
          })),
          ...exams.map((e) => ({
            id: e.id,
            name: e.title,
            type: "EXAM" as const,
            maxScore: e.totalPoints || 100,
            dueDate: e.date?.toISOString() || null,
          })),
        ];
      }

      // 3. Fetch students in the company (optionally filtered by classroom)
      const studentFilter: any = {
        companyId,
        AND: [
          scopedStudentWhere(scope),
          classroomId && classroomId !== "All"
            ? isValidObjectId(classroomId)
              ? { StudentAcademicLevel: { some: { classRoomId: classroomId } } }
              : { currentClass: classroomId }
            : {},
        ],
      };

      const students = await prisma.student.findMany({
        where: studentFilter,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNumber: true,
          currentClass: true,
          academicLevel: true,
          profilePicture: true,
          user: { select: { name: true, email: true, image: true } },
        },
        orderBy: { firstName: "asc" },
      });

      // 4. Fetch existing grades for this course
      const grades = selectedCourseId
        ? await prisma.grade.findMany({
            where: {
              companyId,
              courseId: selectedCourseId,
              studentId: { in: students.map((s) => s.id) },
            },
            select: {
              id: true,
              studentId: true,
              score: true,
              gradeValue: true,
              comments: true,
              courseAssignmentId: true,
              examId: true,
            },
          })
        : [];

      // Map grades to each student
      const studentRoster = students.map((s) => {
        const studentGrades = grades.filter((g) => g.studentId === s.id);
        const matchingGrade = assessmentId
          ? studentGrades.find(
              (g) =>
                g.courseAssignmentId === assessmentId || g.examId === assessmentId,
            )
          : studentGrades.find((g) => !g.courseAssignmentId && !g.examId);

        return {
          id: s.id,
          name: `${s.firstName || ""} ${s.lastName || ""}`.trim() || s.user?.name || "Student",
          admissionNumber: s.admissionNumber || s.id.slice(-6).toUpperCase(),
          currentClass: s.currentClass || "Unassigned",
          score: matchingGrade ? matchingGrade.score : null,
          letterGrade: matchingGrade ? matchingGrade.gradeValue : null,
          feedback: matchingGrade?.comments || "",
          gradeId: matchingGrade?.id || null,
        };
      });

      return formatResponse(
        true,
        {
          courses,
          classrooms,
          assessments,
          selectedCourseId,
          students: studentRoster,
        },
        "Gradebook data fetched successfully",
        200,
      );
    } catch (err: any) {
      console.error("[GRADES_GET_ERROR]", err);
      return formatResponse(false, null, "Failed to fetch gradebook", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { courseId: "course", studentId: "student", termId: "term" } },
);

// =========================================================================
// POST: Record Individual or Batch Marksheet Grades
// =========================================================================
export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const companyId = context.companyId;
    const { courseId, assessmentId, assessmentType, termId, records, studentId, score, comments } = body;
    if (!companyId || !courseId) return formatResponse(false, null, "companyId and courseId are required", 400);

    const scope = await teacherScope(context.user, companyId);
    if (!(await teacherReaches(scope, { courseId }))) return formatResponse(false, null, "This is not one of your subjects.", 403);

    // What the mark is out of, and the term it counts in, come from the assessment itself.
    const examId: string | null = assessmentType === "EXAM" ? assessmentId || null : null;
    const courseAssignmentId: string | null = !examId && assessmentId ? assessmentId : null;
    const [exam, assignment, activeTerm, educator, policy] = await Promise.all([
      examId ? prisma.exam.findFirst({ where: { id: examId, companyId, courseId }, select: { totalPoints: true, termId: true, academicYearId: true } }) : null,
      courseAssignmentId ? prisma.courseAssignment.findFirst({ where: { id: courseAssignmentId, courseId, course: { companyId } }, select: { maxGrade: true, termId: true, academicYearId: true } }) : null,
      currentTerm(companyId, termId),
      prisma.educator.findFirst({ where: { userId: context.user.id, companyId }, select: { id: true } }),
      getEffectiveGradingPolicy(companyId),
    ]);
    if ((examId && !exam) || (courseAssignmentId && !assignment)) return formatResponse(false, null, "This assessment does not belong to the subject.", 400);
    const maxScore = exam?.totalPoints || assignment?.maxGrade || 100;
    const markTermId = exam?.termId || assignment?.termId || activeTerm?.id || null;
    const academicYearId = exam?.academicYearId || assignment?.academicYearId || activeTerm?.academicYearId || null;
    const markTerm = markTermId && markTermId !== activeTerm?.id ? await currentTerm(companyId, markTermId) : activeTerm;
    if (markTerm?.lifecycleStatus === "CLOSED") return formatResponse(false, null, "This term is closed. It must be reopened before marks can change.", 403);

    const entries = (Array.isArray(records) && records.length > 0 ? records : [{ studentId, score, comments }])
      .map((r: any) => ({ studentId: r.studentId, score: r.score === null || r.score === "" ? NaN : Number(r.score), comments: r.comments }))
      .filter((r: any) => r.studentId && Number.isFinite(r.score));
    if (!entries.length) return formatResponse(false, null, "studentId and score are required", 400);
    if (entries.some((r: any) => r.score < 0 || r.score > maxScore)) return formatResponse(false, null, `Marks must be between 0 and ${maxScore}.`, 400);

    const pupils = await prisma.student.findMany({ where: { id: { in: entries.map((r: any) => r.studentId) }, companyId, ...scopedStudentWhere(scope) }, select: { id: true } });
    const allowed = new Set(pupils.map((p) => p.id));
    if (entries.some((r: any) => !allowed.has(r.studentId))) return formatResponse(false, null, "Some of these pupils are not in your classes.", 403);

    const results: any[] = [];
    for (const item of entries) {
      results.push(
        await saveMark({ companyId, courseId, examId, courseAssignmentId, termId: markTermId, academicYearId, maxScore, policy, studentId: item.studentId, score: item.score, comments: item.comments, educatorId: educator?.id, actorUserId: context.user.id }),
      );
    }

    return formatResponse(
      true,
      Array.isArray(records) ? { updatedCount: results.length } : results[0],
      `Successfully saved grades for ${results.length} ${results.length === 1 ? "student" : "students"}!`,
      201,
    );
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: ["school.manage"], companyRecords: { courseId: "course", studentId: "student", termId: "term" } },
);
