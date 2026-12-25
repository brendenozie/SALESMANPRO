// ts
// app/api/student/grades/route.ts
// Handles fetching student grades, GPA, and detailed records.

import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isUnset } from "@/lib/isUnset";
import { computeWeightedSubjectAverage, getEffectiveGradingPolicy, resolveGradeLabel } from "@/lib/school/assessmentPolicyService";
import { authorizeStudent, RELEASED_GRADES } from "@/lib/school/portalAccess";

const getStudentGrades = async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId");
  const access = await authorizeStudent(context.user, searchParams.get("studentId") || context.user?.id);
  if (!access.ok) return formatResponse(false, null, access.message, access.status);
  const { student } = access;

  const [placement, released, policy, homework] = await Promise.all([
    prisma.studentAcademicLevel.findFirst({ where: { studentId: student.id }, orderBy: { assignedAt: "desc" }, select: { academicLevel: { select: { name: true } } } }),
    prisma.grade.findMany({
      where: { studentId: student.id, companyId: student.companyId, ...(courseId ? { courseId } : {}), AND: [RELEASED_GRADES] },
      orderBy: { createdAt: "desc" },
      include: {
        course: { select: { id: true, title: true, CourseEducatorAssignment: { take: 1, select: { educator: { select: { user: { select: { name: true } } } } } } } },
        exam: { select: { title: true, totalPoints: true } },
        courseAssignment: { select: { title: true, maxGrade: true } },
      },
    }),
    getEffectiveGradingPolicy(student.companyId),
    // Work handed in and not marked yet, so that the pupil can see it arrived.
    prisma.assignmentSubmission.findMany({
      where: { studentId: student.id, ...(courseId ? { courseId } : {}), AND: isUnset("grade") },
      select: { id: true, submittedAt: true, assignment: { select: { title: true, maxGrade: true, course: { select: { title: true } } } } },
    }),
  ]);

  const outOf = (g: (typeof released)[number]) => (g.maxScore && g.maxScore !== 100 ? g.maxScore : g.exam?.totalPoints ?? g.courseAssignment?.maxGrade ?? 100);
  const subjects = new Map<string, typeof released>();
  for (const g of released) subjects.set(g.courseId, [...(subjects.get(g.courseId) || []), g]);
  const courseGrades = Array.from(subjects.values()).map((items) => {
    const { finalPercent } = computeWeightedSubjectAverage(items.map((g) => ({ ...g, maxScore: outOf(g) })), policy);
    const final = finalPercent === null ? null : Math.round(finalPercent);
    return {
      id: items[0].course.id,
      name: items[0].course.title,
      teacher: items[0].course.CourseEducatorAssignment[0]?.educator.user?.name || "Not assigned",
      finalNumericGrade: final,
      finalLetterGrade: final === null ? "N/A" : resolveGradeLabel(final, policy).label,
    };
  });
  const finals = courseGrades.map((c) => c.finalNumericGrade).filter((n): n is number => n !== null);
  const average = finals.length ? finals.reduce((a, b) => a + b, 0) / finals.length : null;

  const detailedGrades = [
    ...released.map((g) => ({
      id: g.id,
      itemName: g.courseAssignment?.title || g.exam?.title || "Class assessment",
      itemType: g.examId ? "Exam" : g.courseAssignmentId ? "Assignment" : "Assessment",
      courseName: g.course.title,
      score: g.score as number | null,
      totalPoints: outOf(g),
      gradeValue: g.gradeValue,
      status: g.gradeStatus as string | null,
      comments: g.comments,
      gradedDate: (g.updatedAt || g.createdAt)?.toISOString(),
    })),
    ...homework.map((sub) => ({
      id: sub.id,
      itemName: sub.assignment.title,
      itemType: "Assignment",
      courseName: sub.assignment.course.title,
      score: null as number | null,
      totalPoints: sub.assignment.maxGrade ?? 100,
      gradeValue: null,
      status: "PENDING" as string | null,
      comments: null,
      gradedDate: sub.submittedAt.toISOString(),
    })),
  ].sort((a, b) => (b.gradedDate || "").localeCompare(a.gradedDate || ""));

  return formatResponse(true, {
    studentName: `${student.firstName} ${student.lastName}`.trim(),
    studentGradeLevel: placement?.academicLevel.name || "N/A",
    overallGPA: average === null ? "N/A" : (average / 25).toFixed(2),
    overallAverage: average === null ? "N/A" : average.toFixed(1),
    courseGrades,
    detailedGrades,
    studentId: student.id,
    companyId: student.companyId,
  });
};

export const GET = withApiHandler(getStudentGrades);

