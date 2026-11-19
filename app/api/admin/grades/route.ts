import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { scoreToLetterGrade } from "@/lib/school/schoolService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper: Calculate grade letter or descriptor
function computeGradeDescriptor(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  if (score >= 50) return "Pass";
  return "Fail";
}

// =========================================================================
// GET: Fetch Gradebook, Courses, Classroom Roster, and Student Marks
// =========================================================================
export const GET = withApiHandler(
  async (request: Request, context: any) => {
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");
    const courseId = searchParams.get("courseId");
    const classroomId = searchParams.get("classroomId");
    const assessmentId = searchParams.get("assessmentId"); // assignmentId or examId

    if (!companyId) {
      return formatResponse(false, null, "companyId is required", 400);
    }

    try {
      // 1. Fetch active courses and classrooms in company
      const [courses, classrooms] = await Promise.all([
        prisma.course.findMany({
          where: { companyId },
          select: { id: true, title: true, code: true },
          orderBy: { title: "asc" },
          take: 200,
        }),
        prisma.classroom.findMany({
          where: { companyId },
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
            where: { courseId: selectedCourseId },
            select: {
              id: true,
              title: true,
              maxGrade: true,
              dueDate: true,
            },
            orderBy: { dueDate: "asc" },
          }),
          prisma.exam.findMany({
            where: { courseId: selectedCourseId },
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
      const studentFilter: any = { companyId };
      if (classroomId && classroomId !== "All") {
        studentFilter.OR = [
          { currentClass: classroomId },
          { id: classroomId },
        ];
      }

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
          : studentGrades[0];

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
  { requireAuth: true },
);

// =========================================================================
// POST: Record Individual or Batch Marksheet Grades
// =========================================================================
export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const companyId = context.companyId || context.user?.companyId || body.companyId;
    const {
      courseId,
      assessmentId,
      assessmentType, // "ASSIGNMENT" | "EXAM"
      term,
      year,
      records, // Array: [{ studentId, score, comments }]
      // Fallback single fields:
      studentId,
      score,
      comments,
    } = body;

    const educatorId = context.user?.id || "000000000000000000000000";

    if (!companyId || !courseId) {
      return formatResponse(
        false,
        null,
        "companyId and courseId are required",
        400,
      );
    }

    const currentYear = year || new Date().getFullYear().toString();
    const currentTerm = term || "Term 1";

    // 1. Batch Marks Entry
    if (Array.isArray(records) && records.length > 0) {
      const results = [];

      for (const item of records) {
        if (!item.studentId || item.score === null || item.score === undefined) {
          continue;
        }

        const numScore = parseFloat(item.score);
        if (isNaN(numScore)) continue;

        const gradeValue = scoreToLetterGrade(numScore) || computeGradeDescriptor(numScore);

        const examId = assessmentType === "EXAM" ? assessmentId : null;
        const courseAssignmentId = assessmentType === "ASSIGNMENT" ? assessmentId : null;

        // Upsert existing grade for this student & assessment
        const existingGrade = await prisma.grade.findFirst({
          where: {
            companyId,
            courseId,
            studentId: item.studentId,
            ...(examId ? { examId } : {}),
            ...(courseAssignmentId ? { courseAssignmentId } : {}),
          },
        });

        if (existingGrade) {
          const updated = await prisma.grade.update({
            where: { id: existingGrade.id },
            data: {
              score: numScore,
              gradeValue,
              comments: item.comments || existingGrade.comments,
              ...(educatorId ? { recordedById: educatorId } : {}),
            },
          });
          results.push(updated);
        } else {
          const created = await prisma.grade.create({
            data: {
              studentId: item.studentId,
              courseId,
              examId,
              courseAssignmentId,
              score: numScore,
              gradeValue,
              comments: item.comments || null,
              companyId,
            },
          });
          results.push(created);
        }
      }

      return formatResponse(
        true,
        { updatedCount: results.length },
        `Successfully saved grades for ${results.length} students!`,
        201,
      );
    }

    // 2. Single Student Grade Entry
    if (!studentId || score === undefined || score === null) {
      return formatResponse(
        false,
        null,
        "studentId and score are required",
        400,
      );
    }

    const numScore = parseFloat(score);
    const gradeValue = scoreToLetterGrade(numScore) || computeGradeDescriptor(numScore);

    const grade = await prisma.grade.create({
      data: {
        studentId,
        courseId,
        examId: assessmentType === "EXAM" ? assessmentId : null,
        courseAssignmentId: assessmentType === "ASSIGNMENT" ? assessmentId : null,
        score: numScore,
        gradeValue,
        comments: comments || null,
        companyId,
      },
    });

    return formatResponse(true, grade, "Grade recorded successfully", 201);
  },
  { requireAuth: true },
);
