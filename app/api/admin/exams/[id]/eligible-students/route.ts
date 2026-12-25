import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

/** GET /api/admin/exams/[id]/eligible-students: the pupils who sit an exam, with the mark each already has. */
export const GET = withApiHandler(async (request, context) => {
  const { id } = await context.params;
  const companyId = context.companyId!;
  const exam = await prisma.exam.findFirst({ where: { id, companyId }, select: { classroomId: true, academicLevelId: true, courseId: true } });
  if (!exam) return formatResponse(false, null, "Exam not found", 404);

  const classroomId = new URL(request.url).searchParams.get("classroomId") || exam.classroomId;
  // The class when there is one, then the level, then everyone who takes the subject.
  const who = classroomId
    ? { StudentAcademicLevel: { some: { classRoomId: classroomId } } }
    : exam.academicLevelId
      ? { StudentAcademicLevel: { some: { academicLevelId: exam.academicLevelId } } }
      : { enrolledCourses: { some: { courseId: exam.courseId || undefined } } };
  const students = await prisma.student.findMany({
    where: { companyId, ...who },
    select: { id: true, firstName: true, lastName: true, admissionNumber: true, Grade: { where: { examId: id }, take: 1, select: { id: true, score: true, gradeValue: true } } },
    orderBy: { firstName: "asc" },
  });
  return formatResponse(true, students.map((s) => ({
    id: s.id,
    name: `${s.firstName} ${s.lastName}`.trim(),
    admissionNumber: s.admissionNumber,
    existingGrade: s.Grade[0] || null,
  })), "Students retrieved successfully", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { id: "exam", classroomId: "classroom" } });
