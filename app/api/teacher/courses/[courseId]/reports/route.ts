// GET /api/teacher/courses/[courseId]/reports: how each pupil is doing in one subject.
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { withTeacherApi } from "@/lib/school/teacherApi";
import { pupilsOfCourse, scopedStudentWhere } from "@/lib/school/portalAccess";
import { markPercent } from "@/lib/school/portalData";

const average = (values: number[]) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null);

export const GET = withTeacherApi(async (request: Request, { params, companyId, scope }) => {
  const { courseId } = params;
  if (!isValidObjectId(courseId)) return formatResponse(false, null, "Invalid ID format", 400);
  const classroomId = new URL(request.url).searchParams.get("classroomId");

  const course = await prisma.course.findFirst({
    where: { id: courseId, companyId },
    select: { title: true, assignments: { where: { status: "Published" }, select: { id: true } }, Exam: { select: { id: true } } },
  });
  if (!course) return formatResponse(false, null, "Course not found", 404);

  const students = await prisma.student.findMany({
    where: { companyId, AND: [scopedStudentWhere(scope), classroomId ? { StudentAcademicLevel: { some: { classRoomId: classroomId } } } : await pupilsOfCourse(courseId, companyId)] },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    take: 500,
    select: { id: true, firstName: true, lastName: true, admissionNumber: true, profilePicture: true },
  });
  const ids = students.map((s) => s.id);
  const [submissions, grades, attendance] = await Promise.all([
    prisma.assignmentSubmission.findMany({ where: { assignmentId: { in: course.assignments.map((a) => a.id) }, studentId: { in: ids } }, select: { studentId: true, assignmentId: true } }),
    prisma.grade.findMany({ where: { companyId, courseId, studentId: { in: ids } }, select: { studentId: true, examId: true, courseAssignmentId: true, score: true, maxScore: true } }),
    prisma.attendanceRecord.findMany({ where: { student: { companyId }, studentId: { in: ids }, courseId }, select: { studentId: true, status: true } }),
  ]);

  const studentReports = students.map((s) => {
    const marks = grades.filter((g) => g.studentId === s.id);
    const percent = (list: typeof marks) => average(list.map((g) => markPercent(g.score, g.maxScore)));
    const register = attendance.filter((a) => a.studentId === s.id);
    const present = register.filter((a) => a.status === "PRESENT" || a.status === "TARDY").length;
    return {
      studentId: s.id,
      name: `${s.firstName} ${s.lastName}`.trim(),
      image: s.profilePicture,
      admissionNumber: s.admissionNumber,
      average: percent(marks),
      stats: {
        assignments: { completed: new Set(submissions.filter((x) => x.studentId === s.id).map((x) => x.assignmentId)).size, total: course.assignments.length, average: percent(marks.filter((g) => g.courseAssignmentId)) },
        exams: { completed: marks.filter((g) => g.examId).length, total: course.Exam.length, average: percent(marks.filter((g) => g.examId)) },
        attendance: { total: register.length, percentage: register.length ? Math.round((present / register.length) * 100) : null },
      },
    };
  });
  const handedIn = studentReports.reduce((n, s) => n + s.stats.assignments.completed, 0);
  const rates = studentReports.map((s) => s.stats.attendance.percentage).filter((v): v is number => v !== null);
  return formatResponse(true, {
    courseTitle: course.title,
    studentReports,
    summary: {
      average: average(studentReports.map((s) => s.average).filter((v): v is number => v !== null)),
      attendance: average(rates),
      handedIn: course.assignments.length && students.length ? Math.round((handedIn / (course.assignments.length * students.length)) * 100) : null,
      needHelp: studentReports.filter((s) => s.average !== null && s.average < 50).length,
    },
  });
});
