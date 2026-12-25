// GET /api/admin/students/[id]/report-card: a pupil's marks by subject, for staff.
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { scopedStudentWhere, teacherScope } from "@/lib/school/portalAccess";
import { markPercent } from "@/lib/school/portalData";

export const GET = withApiHandler(async (request, context: any) => {
  const { companyId, params } = context;
  const student = await prisma.student.findFirst({ where: { id: params.id, companyId, AND: [scopedStudentWhere(await teacherScope(context.user, companyId))] }, select: { id: true } });
  if (!student) return formatResponse(false, null, "Student not found", 404);
  const term = new URL(request.url).searchParams.get("term");

  const grades = await prisma.grade.findMany({
    where: { studentId: student.id, companyId, ...(term ? { term: { name: term } } : {}) },
    take: 500,
    select: { score: true, maxScore: true, examId: true, course: { select: { title: true } }, exam: { select: { title: true } }, courseAssignment: { select: { title: true } } },
  });
  const subjects = new Map<string, Array<{ type: string; score: number; maxScore: number | null; title: string | null }>>();
  for (const g of grades) {
    subjects.set(g.course.title, [...(subjects.get(g.course.title) || []), { type: g.examId ? "Exam" : "Assignment", score: g.score, maxScore: g.maxScore, title: g.exam?.title || g.courseAssignment?.title || null }]);
  }
  const report = Array.from(subjects, ([course, breakdown]) => ({
    course,
    average: Math.round(breakdown.reduce((sum, b) => sum + markPercent(b.score, b.maxScore), 0) / breakdown.length),
    breakdown,
  }));
  return formatResponse(true, report, "Report card generated", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["school.view", "school.manage"], companyRecords: { id: "student" } });
