/**
 * lib/school/schoolReports.ts: the figures on the school reports page and its API. Every number comes from the school's own
 * records. Where nothing has been recorded the value is empty, never a typical one.
 */
import prisma from "@/server/db/prismadb";
import { markPercent } from "@/lib/school/portalData";
import { getAttendanceSummary, scoreToLetterGrade } from "@/lib/school/schoolService";

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const gpa = (percent: number) => Number(((percent / 100) * 4).toFixed(1));

export async function getSchoolReports(companyId: string) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
    return { start, end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1) - 1), label: start.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) };
  });
  const [students, totalTeachers, classrooms, courses, grades, educators, homework, registers, attendance, events, ...trend] = await Promise.all([
    prisma.student.findMany({ where: { companyId }, select: { id: true, firstName: true, lastName: true, currentClass: true, StudentAcademicLevel: { orderBy: { assignedAt: "desc" }, take: 1, select: { classRoomId: true, classRoom: { select: { name: true } } } } } }),
    prisma.educator.count({ where: { companyId } }),
    prisma.classroom.findMany({ where: { companyId }, select: { id: true, name: true } }),
    prisma.course.findMany({ where: { companyId }, select: { title: true, _count: { select: { enrollments: true } } } }),
    prisma.grade.findMany({ where: { companyId, assessmentStatus: "ASSESSED" }, select: { score: true, maxScore: true, studentId: true } }),
    prisma.educator.findMany({ where: { companyId }, select: { specialty: true } }),
    prisma.courseAssignment.count({ where: { course: { companyId } } }),
    prisma.attendanceRecord.count({ where: { student: { companyId } } }),
    getAttendanceSummary(companyId),
    prisma.event.findMany({ where: { companyId, eventStatus: "SCHEDULED", startDateTime: { gte: now } }, orderBy: { startDateTime: "asc" }, select: { eventType: true, startDateTime: true }, take: 200 }),
    ...months.map((m) => getAttendanceSummary(companyId, { startDate: m.start, endDate: m.end })),
  ]);

  const classOf = new Map(students.map((s) => [s.id, s.currentClass || s.StudentAcademicLevel[0]?.classRoom?.name || "Not placed"]));
  const distribution: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  const byStudent = new Map<string, number[]>();
  const byClass = new Map<string, number[]>();
  const add = (map: Map<string, number[]>, key: string, value: number) => map.set(key, [...(map.get(key) || []), value]);
  for (const g of grades) {
    if (!classOf.has(g.studentId)) continue;
    const percent = markPercent(g.score, g.maxScore);
    const letter = scoreToLetterGrade(percent).charAt(0);
    distribution[letter in distribution ? letter : "F"]++;
    add(byStudent, g.studentId, percent);
    add(byClass, classOf.get(g.studentId)!, percent);
  }

  const departments: Record<string, number> = {};
  for (const e of educators) {
    const name = e.specialty?.trim() || "Not set";
    departments[name] = (departments[name] ?? 0) + 1;
  }
  const sizes = { "1-15": 0, "16-25": 0, "26-35": 0, "36+": 0 };
  for (const room of classrooms) {
    const count = students.filter((s) => s.currentClass === room.name || s.StudentAcademicLevel[0]?.classRoomId === room.id).length;
    if (!count) continue;
    sizes[count <= 15 ? "1-15" : count <= 25 ? "16-25" : count <= 35 ? "26-35" : "36+"]++;
  }
  const eventTypes = new Map<string, { count: number; next: Date }>();
  for (const e of events) {
    const seen = eventTypes.get(e.eventType);
    eventTypes.set(e.eventType, { count: (seen?.count || 0) + 1, next: seen?.next || e.startDateTime });
  }

  return {
    overallStats: {
      totalStudents: students.length.toLocaleString(),
      totalTeachers: totalTeachers.toLocaleString(),
      totalClasses: classrooms.length.toLocaleString(),
      averageAttendance: attendance.rate === null ? "Not taken" : `${attendance.rate}%`,
    },
    studentPerformanceData: {
      gradeDistribution: Object.entries(distribution).map(([label, value]) => ({ label, value })),
      // A month in which nobody took the register is a gap in the line.
      attendanceTrend: { labels: months.map((m) => m.label), data: trend.map((t) => t.rate) },
      topPerformingGrades: Array.from(byClass, ([grade, marks]) => ({ grade, avgGPA: gpa(mean(marks)) })).sort((a, b) => b.avgGPA - a.avgGPA).slice(0, 3),
      lowPerformingStudents: students
        .filter((s) => byStudent.has(s.id))
        .map((s) => ({ name: `${s.firstName} ${s.lastName}`.trim(), grade: classOf.get(s.id)!, average: mean(byStudent.get(s.id)!) }))
        .filter((s) => s.average < 50)
        .sort((a, b) => a.average - b.average)
        .slice(0, 5)
        .map(({ name, grade, average }) => ({ name, grade, gpa: gpa(average) })),
    },
    staffReportsData: {
      teachersByDepartment: Object.entries(departments).map(([department, count]) => ({ department, count })),
      teacherActivity: { labels: ["Homework set", "Attendance entries", "Marks recorded", "Subjects"], data: [homework, registers, grades.length, courses.length] },
    },
    academicReportsData: {
      classEnrollmentDistribution: Object.entries(sizes).map(([size, count]) => ({ size, count })),
      coursePopularity: courses.map((c) => ({ course: c.title, enrollments: c._count.enrollments })).sort((a, b) => b.enrollments - a.enrollments).slice(0, 5),
    },
    upcomingEventsSummary: Array.from(eventTypes, ([type, e]) => ({ type, count: e.count, nextDate: e.next.toLocaleDateString() })),
  };
}
