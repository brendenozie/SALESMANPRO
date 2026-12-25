/**
 * lib/school/schoolService.ts
 *
 * Canonical school data service — provides shared computation functions used
 * by dashboard APIs, report card generation, and reporting modules.
 *
 * All functions are company-scoped (multi-tenant) and read-only aggregations
 * over authoritative Prisma records. They do NOT generate AI content;
 * see lib/school/schoolAIService.ts for that.
 */

import prisma from "@/server/db/prismadb";
import { markPercent } from "@/lib/school/portalData";
import { isUnset } from "@/lib/isUnset";
import { computeWeightedSubjectAverage, getEffectiveGradingPolicy } from "@/lib/school/assessmentPolicyService";

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

export interface SchoolDashboardStats {
  totalStudents: number;
  totalTeachers: number;
  totalCourses: number;
  totalClassrooms: number;
  attendanceRateToday: number; // 0-100
  pendingAssignments: number;
  upcomingEvents: number;
  pendingFees: number; // outstanding fee amount
}

export interface TeacherWorkload {
  totalStudents: number;
  classesCount: number;
  coursesCount: number;
  pendingGrading: number;
  todaySchedule: Array<{
    id: string;
    subject: string;
    classroom: string;
    startTime: string;
    endTime: string;
  }>;
  recentSubmissions: Array<{
    id: string;
    studentName: string;
    assignment: string;
    submittedAt: Date;
    isGraded: boolean;
  }>;
}

export interface StudentOverview {
  enrolledCourses: number;
  pendingAssignments: number;
  averageGrade: number | null;
  completedLessons: number;
  attendanceRate: number | null; // 0-100, null without a register
  upcomingAssignments: Array<{
    id: string;
    title: string;
    courseName: string;
    dueDate: Date;
  }>;
  recentGrades: Array<{
    subject: string;
    score: number;
    gradedAt: Date;
  }>;
}

export interface ParentChildSummary {
  child: {
    id: string;
    firstName: string;
    lastName: string;
    admissionNumber: string;
    currentClass?: string;
  };
  attendanceRate: number | null;
  averageGrade: number | null;
  pendingFeeBalance: number;
  pendingAssignments: number;
  recentGrades: Array<{ subject: string; score: number; gradedAt: Date }>;
}

export interface ReportCardData {
  student: {
    id: string;
    firstName: string;
    lastName: string;
    admissionNumber: string;
    currentClass?: string;
  };
  term: { id: string; name: string; year: string };
  subjects: Array<{
    courseId: string;
    courseName: string;
    assignments: number;
    exams: number;
    averageScore: number;
    letterGrade: string;
    teacherComment?: string;
  }>;
  overallAverage: number;
  overallLetterGrade: string;
  totalAbsences: number;
  attendance: { present: number; absent: number; total: number };
  classRank: number | null;
  principalComment?: string;
  generatedAt: Date;
}

// ─────────────────────────────────────────────────────────────────────────────
// GRADE BOUNDARY UTILITY
// ─────────────────────────────────────────────────────────────────────────────

export function scoreToLetterGrade(score: number): string {
  if (score >= 90) return "A+";
  if (score >= 85) return "A";
  if (score >= 80) return "A-";
  if (score >= 75) return "B+";
  if (score >= 70) return "B";
  if (score >= 65) return "B-";
  if (score >= 60) return "C+";
  if (score >= 55) return "C";
  if (score >= 50) return "C-";
  if (score >= 45) return "D+";
  if (score >= 40) return "D";
  return "E";
}

// ─────────────────────────────────────────────────────────────────────────────
// SCHOOL ADMIN / PRINCIPAL DASHBOARD STATS
// ─────────────────────────────────────────────────────────────────────────────

export async function getSchoolDashboardStats(
  companyId: string
): Promise<SchoolDashboardStats> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const nextWeek = new Date(today);
  nextWeek.setDate(nextWeek.getDate() + 7);

  const [
    totalStudents,
    totalTeachers,
    totalCourses,
    totalClassrooms,
    todayAttendance,
    todayExpectedAttendance,
    pendingAssignments,
    upcomingEvents,
    outstandingFees,
  ] = await Promise.all([
    prisma.student.count({ where: { companyId } }),

    prisma.educator.count({ where: { companyId, status: "ACTIVE" } }),

    prisma.course.count({ where: { companyId, status: "PUBLISHED" } }),

    prisma.classroom.count({ where: { companyId } }),

    // Attendance: present records today
    prisma.attendanceRecord.count({
      where: {
        student: { companyId },
        date: { gte: today, lt: tomorrow },
        status: "PRESENT",
      },
    }),

    // Expected attendance: all students
    prisma.student.count({ where: { companyId } }),

    // Assignments due in next 7 days
    prisma.courseAssignment.count({
      where: {
        companyId,
        dueDate: { gte: today, lte: nextWeek },
        status: "Published",
      },
    }),

    // Events in next 7 days
    prisma.event.count({
      where: {
        companyId,
        startDateTime: { gte: today, lte: nextWeek },
      },
    }),

    // Outstanding fees
    prisma.studentFeeRecord.findMany({
      where: { student: { companyId } },
      select: { amountPaid: true, appliedFeeItems: true },
    }),
  ]);

  const attendanceRateToday =
    todayExpectedAttendance > 0
      ? Math.round((todayAttendance / todayExpectedAttendance) * 100)
      : 0;

  let pendingFees = 0;
  for (const f of outstandingFees) {
    const items = (f.appliedFeeItems as any[]) || [];
    const totalDue = items.reduce((sum: number, it: any) => sum + (Number(it?.amount) || 0), 0);
    pendingFees += Math.max(0, totalDue - (f.amountPaid || 0));
  }

  return {
    totalStudents,
    totalTeachers,
    totalCourses,
    totalClassrooms,
    attendanceRateToday,
    pendingAssignments,
    upcomingEvents,
    pendingFees,
  };
}

export interface PrincipalActionableInsights {
  markingBacklogCount: number;
  unmarkedClassroomsToday: Array<{ id: string; name: string }>;
  subjectPerformance: Array<{
    courseName: string;
    change: number;
    currentAvg: number;
    keyExam: string;
  }>;
  feeCollectionRate: number;
}

export async function getPrincipalActionableInsights(
  companyId: string
): Promise<PrincipalActionableInsights> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const [markingBacklogCount, classrooms, todayAttendanceRecords, grades, feeRecords] =
    await Promise.all([
      prisma.assignmentSubmission.count({
        where: { course: { companyId }, AND: isUnset("grade") },
      }),
      prisma.classroom.findMany({
        where: { companyId },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.attendanceRecord.findMany({
        where: { companyId, date: { gte: today, lt: tomorrow } },
        select: { classroomId: true },
      }),
      prisma.grade.findMany({
        where: { companyId, assessmentStatus: "ASSESSED" },
        include: { course: { select: { title: true } } },
        take: 200,
      }),
      prisma.studentFeeRecord.findMany({
        where: { student: { companyId } },
        select: { amountPaid: true, appliedFeeItems: true },
      }),
    ]);

  const markedClassroomIds = new Set(
    todayAttendanceRecords.map((r) => r.classroomId).filter(Boolean) as string[]
  );
  const unmarkedClassroomsToday = classrooms.filter((c) => !markedClassroomIds.has(c.id));

  // Subject averages from real Grade rows
  const byCourse = new Map<string, number[]>();
  for (const g of grades) {
    const title = g.course?.title;
    if (!title || typeof g.score !== "number") continue;
    if (!byCourse.has(title)) byCourse.set(title, []);
    byCourse.get(title)!.push(markPercent(g.score, g.maxScore));
  }
  const subjectPerformance = Array.from(byCourse.entries())
    .slice(0, 5)
    .map(([courseName, scores]) => {
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      const passed = scores.filter((s) => s >= 50).length;
      const passRate = Math.round((passed / scores.length) * 100);
      return {
        courseName,
        change: passRate - 50,
        currentAvg: avg,
        keyExam: `${scores.length} graded (${passRate}% pass)`,
      };
    });

  let totalBilled = 0;
  let totalPaid = 0;
  for (const f of feeRecords) {
    const items = (f.appliedFeeItems as any[]) || [];
    totalBilled += items.reduce((sum: number, it: any) => sum + (Number(it?.amount) || 0), 0);
    totalPaid += f.amountPaid || 0;
  }
  const feeCollectionRate = totalBilled > 0 ? Math.min(100, Math.round((totalPaid / totalBilled) * 100)) : 0;

  return {
    markingBacklogCount,
    unmarkedClassroomsToday,
    subjectPerformance,
    feeCollectionRate,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// TEACHER WORKLOAD SUMMARY
// ─────────────────────────────────────────────────────────────────────────────

export async function getTeacherWorkload(
  educatorId: string,
  companyId: string
): Promise<TeacherWorkload> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  // Courses taught by this educator
  const courseAssignments = await prisma.courseEducatorAssignment.findMany({
    where: { educatorId, companyId },
    include: { course: { select: { id: true, title: true } } },
  });
  const courseIds = courseAssignments.map((ca) => ca.courseId);

  const dayNames = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const currentDayName = dayNames[today.getDay()];

  const [
    totalEnrolled,
    classesCount,
    pendingGrading,
    todaySchedule,
    recentSubmissions,
  ] = await Promise.all([
    prisma.courseEnrollment.count({
      where: { courseId: { in: courseIds }, companyId },
    }),

    prisma.classroom.count({
      where: {
        companyId,
        classSchedules: { some: { courseId: { in: courseIds } } },
      },
    }),

    prisma.assignmentSubmission.count({
      where: {
        courseId: { in: courseIds },
        companyId,
        AND: isUnset("grade"),
      },
    }),

    prisma.classSchedule.findMany({
      where: {
        companyId,
        dayOfWeek: { equals: currentDayName, mode: "insensitive" },
        course: { id: { in: courseIds } },
      },
      include: {
        course: { select: { title: true } },
        classroom: { select: { name: true } },
      },
      orderBy: { startTime: "asc" },
      take: 10,
    }),

    prisma.assignmentSubmission.findMany({
      where: {
        courseId: { in: courseIds },
        companyId,
      },
      include: {
        student: { select: { firstName: true, lastName: true } },
        assignment: { select: { title: true } },
      },
      orderBy: { submittedAt: "desc" },
      take: 10,
    }),
  ]);

  return {
    totalStudents: totalEnrolled,
    classesCount,
    coursesCount: courseIds.length,
    pendingGrading,
    todaySchedule: todaySchedule.map((s) => ({
      id: s.id,
      subject: s.course?.title ?? "—",
      classroom: s.classroom?.name ?? "—",
      startTime: s.startTime instanceof Date ? s.startTime.toISOString().slice(11, 16) : String(s.startTime),
      endTime: s.endTime instanceof Date ? s.endTime.toISOString().slice(11, 16) : String(s.endTime),
    })),
    recentSubmissions: recentSubmissions.map((sub) => ({
      id: sub.id,
      studentName: `${sub.student.firstName} ${sub.student.lastName}`,
      assignment: sub.assignment.title,
      submittedAt: sub.submittedAt,
      isGraded: sub.grade !== null,
    })),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// STUDENT OVERVIEW
// ─────────────────────────────────────────────────────────────────────────────

export async function getStudentOverview(
  studentId: string,
  companyId: string
): Promise<StudentOverview> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const nextWeek = new Date(today);
  nextWeek.setDate(nextWeek.getDate() + 7);

  // Get enrolled courses
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { studentId, companyId },
    select: { courseId: true },
  });
  const courseIds = enrollments.map((e) => e.courseId);

  const [
    pendingAssignments,
    grades,
    attendanceRecords,
    completedLessons,
    upcomingAssignments,
    recentGrades,
  ] = await Promise.all([
    prisma.courseAssignment.count({
      where: {
        courseId: { in: courseIds },
        companyId,
        dueDate: { gte: today, lte: nextWeek },
        status: "Published",
        submissions: { none: { studentId } },
      },
    }),

    prisma.grade.findMany({
      where: { studentId, companyId },
      select: { score: true },
    }),

    prisma.attendanceRecord.findMany({
      where: {
        studentId,
        date: { gte: thirtyDaysAgo },
      },
      select: { status: true },
    }),

    prisma.userProgress.count({
      where: {
        userId: studentId,
        companyId,
        progressPercentage: { gte: 100 },
      },
    }),

    prisma.courseAssignment.findMany({
      where: {
        courseId: { in: courseIds },
        companyId,
        dueDate: { gte: today, lte: nextWeek },
        status: "Published",
        submissions: { none: { studentId } },
      },
      include: { course: { select: { title: true } } },
      orderBy: { dueDate: "asc" },
      take: 5,
    }),

    prisma.grade.findMany({
      where: { studentId, companyId },
      include: { course: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const totalScores = grades.map((g) => g.score).filter(Boolean) as number[];
  const averageGrade =
    totalScores.length > 0
      ? Math.round(totalScores.reduce((a, b) => a + b, 0) / totalScores.length)
      : null;

  const presentDays = attendanceRecords.filter(
    (a) => a.status === "PRESENT" || a.status === "TARDY"
  ).length;
  const attendanceRate =
    attendanceRecords.length > 0
      ? Math.round((presentDays / attendanceRecords.length) * 100)
      : null;

  return {
    enrolledCourses: enrollments.length,
    pendingAssignments,
    averageGrade,
    completedLessons,
    attendanceRate,
    upcomingAssignments: upcomingAssignments.map((a) => ({
      id: a.id,
      title: a.title,
      courseName: a.course.title,
      dueDate: a.dueDate,
    })),
    recentGrades: recentGrades.map((g) => ({
      subject: g.course?.title ?? "—",
      score: g.score ?? 0,
      gradedAt: g.createdAt ?? new Date(),
    })),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// PARENT DASHBOARD — CHILDREN SUMMARIES
// ─────────────────────────────────────────────────────────────────────────────

export async function getParentChildrenSummaries(
  parentId: string,
  companyId: string
): Promise<ParentChildSummary[]> {
  const children = await prisma.student.findMany({
    where: { parentId, companyId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      admissionNumber: true,
      currentClass: true,
    },
  });

  const summaries = await Promise.all(
    children.map(async (child) => {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const [attendanceRecords, grades, feeRecord] =
        await Promise.all([
          prisma.attendanceRecord.findMany({
            where: {
              studentId: child.id,
              date: { gte: thirtyDaysAgo },
            },
            select: { status: true },
          }),
          prisma.grade.findMany({
            where: { studentId: child.id, companyId },
            include: { course: { select: { title: true } } },
            orderBy: { createdAt: "desc" },
            take: 5,
          }),
          prisma.studentFeeRecord.findMany({
            where: {
              studentId: child.id,
            },
            select: { amountPaid: true, appliedFeeItems: true },
          }),
        ]);

      const presentDays = attendanceRecords.filter(
        (a) => a.status === "PRESENT" || a.status === "TARDY"
      ).length;
      const attendanceRate =
        attendanceRecords.length > 0
          ? Math.round((presentDays / attendanceRecords.length) * 100)
          : null;

      const scores = grades.map((g) => g.score).filter(Boolean) as number[];
      const averageGrade =
        scores.length > 0
          ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
          : null;

      let pendingFeeBalance = 0;
      for (const f of feeRecord) {
        const items = (f.appliedFeeItems as any[]) || [];
        const totalDue = items.reduce((sum: number, it: any) => sum + (Number(it?.amount) || 0), 0);
        pendingFeeBalance += Math.max(0, totalDue - (f.amountPaid || 0));
      }

      return {
        child: {
          id: child.id,
          firstName: child.firstName,
          lastName: child.lastName,
          admissionNumber: child.admissionNumber,
          currentClass: child.currentClass ?? undefined,
        },
        attendanceRate,
        averageGrade,
        pendingFeeBalance,
        pendingAssignments: await prisma.courseAssignment.count({
          where: { status: "Published", dueDate: { gte: new Date() }, course: { companyId, enrollments: { some: { studentId: child.id } } }, submissions: { none: { studentId: child.id } } },
        }),
        recentGrades: grades.map((g) => ({
          subject: g.course?.title ?? "—",
          score: g.score ?? 0,
          gradedAt: g.createdAt ?? new Date(),
        })),
      };
    })
  );

  return summaries;
}

// ─────────────────────────────────────────────────────────────────────────────
// REPORT CARD GENERATION
// ─────────────────────────────────────────────────────────────────────────────

export async function generateReportCard(
  studentId: string,
  termId: string,
  companyId: string
): Promise<ReportCardData> {
  const [student, term, policy] = await Promise.all([
    prisma.student.findFirstOrThrow({
      where: { id: studentId, companyId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNumber: true,
        currentClass: true,
      },
    }),
    prisma.term.findFirstOrThrow({
      where: { id: termId, companyId },
      select: { id: true, name: true, startDate: true, endDate: true, academicYear: { select: { name: true } } },
    }),
    getEffectiveGradingPolicy(companyId),
  ]);

  const [grades, examSubmissions, register] = await Promise.all([
    prisma.grade.findMany({
      where: { studentId, companyId, termId },
      select: { courseId: true, score: true, maxScore: true, assessmentStatus: true, examId: true, courseAssignmentId: true, comments: true, course: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.examSubmission.findMany({
      where: { studentId, exam: { companyId, termId } },
      select: { score: true, examId: true, exam: { select: { totalPoints: true, courseId: true, course: { select: { title: true } } } } },
    }),
    prisma.attendanceRecord.findMany({
      where: { studentId, date: { gte: term.startDate, lte: new Date(term.endDate.getTime() + 24 * 60 * 60 * 1000 - 1) } },
      select: { status: true },
    }),
  ]);

  const bySubject = new Map<string, { title: string; marks: any[] }>();
  const add = (courseId: string, title: string, mark: any) => {
    const entry = bySubject.get(courseId) || { title, marks: [] };
    entry.marks.push(mark);
    bySubject.set(courseId, entry);
  };
  for (const g of grades) add(g.courseId, g.course?.title || "Subject", g);
  // An exam already in the mark book is not counted a second time.
  const examsInMarkBook = new Set(grades.map((g) => g.examId).filter(Boolean));
  for (const sub of examSubmissions) {
    if (typeof sub.score !== "number" || !sub.exam?.courseId || examsInMarkBook.has(sub.examId)) continue;
    add(sub.exam.courseId, sub.exam.course?.title || "Subject", { score: sub.score, maxScore: sub.exam.totalPoints, examId: sub.examId });
  }

  // Subjects nobody has marked are left off rather than shown as a zero.
  const subjectResults = Array.from(bySubject.entries()).flatMap(([courseId, { title, marks }]) => {
    const { finalPercent } = computeWeightedSubjectAverage(marks, policy);
    if (finalPercent === null) return [];
    const averageScore = Math.round(finalPercent);
    return [{
      courseId,
      courseName: title,
      assignments: marks.filter((m) => !m.examId).length,
      exams: marks.filter((m) => m.examId).length,
      averageScore,
      letterGrade: scoreToLetterGrade(averageScore),
      teacherComment: marks.find((m) => m.comments)?.comments ?? undefined,
    }];
  });

  const overallAverage = subjectResults.length
    ? Math.round(subjectResults.reduce((a, s) => a + s.averageScore, 0) / subjectResults.length)
    : 0;
  const absences = register.filter((r) => r.status === "ABSENT").length;

  return {
    student: {
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNumber: student.admissionNumber,
      currentClass: student.currentClass ?? undefined,
    },
    term: {
      id: term.id,
      name: term.name,
      year: term.academicYear?.name ?? "—",
    },
    subjects: subjectResults,
    overallAverage,
    overallLetterGrade: subjectResults.length ? scoreToLetterGrade(overallAverage) : "N/A",
    totalAbsences: absences,
    attendance: {
      present: register.filter((r) => r.status === "PRESENT" || r.status === "TARDY").length,
      absent: absences,
      total: register.length,
    },
    classRank: null, // computed separately when bulk-generating
    generatedAt: new Date(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// BULK REPORT CARDS — for all students in a classroom
// ─────────────────────────────────────────────────────────────────────────────

export async function bulkGenerateReportCards(
  classroomId: string,
  termId: string,
  companyId: string
): Promise<ReportCardData[]> {
  // Get all students in the classroom via StudentAcademicLevel
  const studentLinks = await prisma.studentAcademicLevel.findMany({
    where: { classRoomId: classroomId, student: { companyId } },
    select: { studentId: true },
    distinct: ["studentId"],
  });

  const cards = await Promise.all(
    studentLinks.map(({ studentId }) =>
      generateReportCard(studentId, termId, companyId)
    )
  );

  // Compute class rank by overallAverage descending
  const sorted = [...cards].sort((a, b) => b.overallAverage - a.overallAverage);
  sorted.forEach((card, idx) => {
    card.classRank = idx + 1;
  });

  return sorted;
}

// ─────────────────────────────────────────────────────────────────────────────
// ATTENDANCE SUMMARY
// ─────────────────────────────────────────────────────────────────────────────

export async function getAttendanceSummary(
  companyId: string,
  options: {
    classroomId?: string;
    startDate?: Date;
    endDate?: Date;
  } = {}
) {
  const { classroomId, startDate, endDate } = options;

  // Through the pupils: older register entries were saved without the school's id.
  const pupils = await prisma.student.findMany({ where: { companyId }, select: { id: true } });
  const where: Record<string, unknown> = { studentId: { in: pupils.map((p) => p.id) } };
  if (classroomId) where.classroomId = classroomId;
  if (startDate || endDate) {
    where.date = {};
    if (startDate) (where.date as Record<string, Date>).gte = startDate;
    if (endDate) (where.date as Record<string, Date>).lte = endDate;
  }

  const [present, absent, late, total] = await Promise.all([
    prisma.attendanceRecord.count({ where: { ...where, status: "PRESENT" } }),
    prisma.attendanceRecord.count({ where: { ...where, status: "ABSENT" } }),
    prisma.attendanceRecord.count({ where: { ...where, status: "TARDY" } }),
    prisma.attendanceRecord.count({ where }),
  ]);

  return {
    present,
    absent,
    late,
    total,
    rate: total > 0 ? Math.round(((present + late) / total) * 100) : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// FINANCIAL SUMMARY
// ─────────────────────────────────────────────────────────────────────────────

export async function getFinancialSummary(
  companyId: string,
  termId?: string
) {
  const records = await prisma.studentFeeRecord.findMany({
    where: {
      student: { companyId },
      ...(termId ? { term: termId } : {}),
    },
    select: {
      amountPaid: true,
      paymentStatus: true,
      appliedFeeItems: true,
    },
  });

  let totalBilled = 0;
  let totalCollected = 0;

  for (const r of records) {
    totalCollected += r.amountPaid || 0;
    const items = (r.appliedFeeItems as any[]) || [];
    const recordBilled = items.reduce((sum: number, it: any) => sum + (Number(it?.amount) || 0), 0);
    totalBilled += recordBilled > 0 ? recordBilled : (r.amountPaid || 0);
  }

  const expensesAgg = await prisma.expense.aggregate({
    where: { companyId },
    _sum: { amount: true },
  });
  const totalExpenses = expensesAgg._sum.amount ?? 0;

  return {
    totalBilled,
    totalCollected,
    outstanding: Math.max(0, totalBilled - totalCollected),
    totalExpenses,
    netRevenue: totalCollected - totalExpenses,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPREHENSIVE PRINCIPAL / SCHOOL ADMIN DASHBOARD DATA (100% LIVE DB)
// ─────────────────────────────────────────────────────────────────────────────

/** The day's register entry of each pupil. A lesson's entry stands in only when the day's register was not taken. */
function oneEntryPerPupil<T extends { studentId: string; classScheduleId: string | null }>(rows: T[]): T[] {
  const chosen = new Map<string, T>();
  for (const row of rows) {
    const kept = chosen.get(row.studentId);
    if (!kept || !row.classScheduleId || kept.classScheduleId) chosen.set(row.studentId, row);
  }
  return Array.from(chosen.values());
}

export interface PrincipalDashboardFilters {
  academicYears: Array<{ id: string; name: string; isActive: boolean }>;
  terms: Array<{ id: string; name: string; academicYearId: string; isActive: boolean }>;
  academicLevels: Array<{ id: string; name: string }>;
  activeAcademicYearId: string | null;
  activeTermId: string | null;
  selectedAcademicLevelId: string | null;
  activeTermLabel: string | null;
}

export interface PrincipalDashboardAlert {
  id: string;
  title: string;
  detail: string;
  href: string;
  severity: "critical" | "warning" | "info";
}

export interface PrincipalDashboardPayload {
  companyId: string;
  adminSlug: string;
  generatedAt: string;
  filters: PrincipalDashboardFilters;
  overview: {
    totalStudents: number;
    newAdmissionsThisMonth: number;
    newAdmissionsLastMonth: number;
    activeTeachers: number;
    onLeaveTeachers: number;
    inactiveTeachers: number;
    activeStaff: number;
    totalClassrooms: number;
    totalAcademicLevels: number;
    totalCourses: number;
    incompleteStudentRecordsCount: number;
    /** Admission applications and website enquiries nobody has opened. */
    newApplications: number;
    newEnquiries: number;
  };
  attendance: {
    rateToday: number | null;
    previousDayRate: number | null;
    previousDayLabel: string | null;
    presentToday: number;
    tardyToday: number;
    absentToday: number;
    excusedToday: number;
    markedToday: number;
    unmarkedToday: number;
    unmarkedClassroomsToday: Array<{ id: string; name: string }>;
  };
  finance: {
    totalBilled: number;
    totalCollected: number;
    outstandingFees: number;
    collectionRate: number | null;
    overdueCount: number;
    collectedThisMonth: number;
    collectedLastMonth: number;
    totalExpenses: number;
    recentPayments: Array<{
      id: string;
      studentName: string;
      amount: number;
      date: string;
      method: string;
    }>;
  } | null;
  academics: {
    averageScore: number | null;
    totalGradesRecorded: number;
    markingBacklogCount: number;
    pendingExamGradingCount: number;
    subjectPerformance: Array<{
      courseName: string;
      currentAvg: number;
      passRate: number;
      gradedCount: number;
    }>;
    spotlight: {
      student: { name: string; detail: string } | null;
      teacher: { name: string; detail: string } | null;
    };
  };
  trends: {
    attendanceDaily: Array<{ label: string; rate: number; present: number; total: number }>;
    monthlyCollections: Array<{ label: string; collected: number }>;
  };
  upcoming: {
    exams: Array<{ id: string; title: string; date: string; courseName: string | null; levelName: string | null }>;
    events: Array<{ id: string; title: string; startDateTime: string; location: string | null }>;
    announcements: Array<{ id: string; title: string; text: string; type: "warning" | "info"; publishedAt: string }>;
  };
  actionableAlerts: PrincipalDashboardAlert[];
  recentActivity: Array<{
    id: string;
    category: "admission" | "payment" | "announcement" | "attendance";
    title: string;
    detail: string;
    timestamp: string;
  }>;
}

export async function getPrincipalDashboardData(
  companyId: string,
  adminSlug: string,
  options: {
    academicYearId?: string | null;
    termId?: string | null;
    academicLevelId?: string | null;
    includeFinance?: boolean;
  } = {}
): Promise<PrincipalDashboardPayload> {
  const now = new Date();
  // Registers are stored by calendar day in UTC (lib/school/register.ts), so the dashboard's day is the same one.
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

  const fourteenDaysAhead = new Date(today);
  fourteenDaysAhead.setDate(fourteenDaysAhead.getDate() + 14);

  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const includeFinance = options.includeFinance !== false;

  // 1. Load filter metadata first
  const [academicYears, terms, academicLevels] = await Promise.all([
    prisma.academicYear.findMany({
      where: { companyId },
      select: { id: true, name: true, isActive: true },
      orderBy: { startDate: "desc" },
    }),
    prisma.term.findMany({
      where: { companyId },
      select: { id: true, name: true, academicYearId: true, isActive: true },
      orderBy: { termNumber: "asc" },
    }),
    prisma.academicLevel.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  const activeAcademicYear =
    (options.academicYearId ? academicYears.find((y) => y.id === options.academicYearId) : undefined) ||
    academicYears.find((y) => y.isActive) ||
    academicYears[0] ||
    null;

  const activeTerm =
    (options.termId ? terms.find((t) => t.id === options.termId) : undefined) ||
    terms.find((t) => t.isActive && (!activeAcademicYear || t.academicYearId === activeAcademicYear.id)) ||
    terms.find((t) => !activeAcademicYear || t.academicYearId === activeAcademicYear.id) ||
    null;

  const selectedLevelId = options.academicLevelId || null;

  // Student filter when academicLevelId is selected
  let filteredStudentIds: string[] | null = null;
  if (selectedLevelId) {
    const links = await prisma.studentAcademicLevel.findMany({
      where: { academicLevelId: selectedLevelId, student: { companyId } },
      select: { studentId: true },
    });
    filteredStudentIds = links.map((l) => l.studentId);
  }

  const studentWhere: any = {
    companyId,
    ...(filteredStudentIds !== null ? { id: { in: filteredStudentIds } } : {}),
  };

  // Through the pupils: older register entries were saved without the school's id, and some without a level.
  const pupilIds = filteredStudentIds ?? (await prisma.student.findMany({ where: { companyId }, select: { id: true } })).map((s) => s.id);
  const attendanceWhereBase: any = { studentId: { in: pupilIds } };

  const gradeWhereBase: any = {
    companyId,
    ...(activeAcademicYear && options.academicYearId ? { academicYearId: activeAcademicYear.id } : {}),
    ...(activeTerm && options.termId ? { termId: activeTerm.id } : {}),
    ...(filteredStudentIds ? { studentId: { in: filteredStudentIds } } : {}),
    assessmentStatus: "ASSESSED",
  };

  const feeWhereBase: any = {
    student: studentWhere,
    ...(options.academicYearId && activeAcademicYear ? { academicYear: activeAcademicYear.name } : {}),
    ...(options.termId && activeTerm ? { term: activeTerm.name } : {}),
  };

  const [
    totalStudents,
    newAdmissionsThisMonth,
    newAdmissionsLastMonth,
    incompleteStudentRecordsCount,
    recentStudents,
    educators,
    activeStaff,
    classrooms,
    totalCourses,
    todayAttendanceRows,
    recentAttendanceRows,
    prevAttendanceRow,
    markingBacklogCount,
    pendingExamGradingCount,
    newApplications,
    newEnquiries,
    grades,
    upcomingExams,
    upcomingEvents,
    announcementsRaw,
    feeRecords,
    expensesAgg,
  ] = await Promise.all([
    prisma.student.count({ where: studentWhere }),
    prisma.student.count({ where: { ...studentWhere, createdAt: { gte: startOfThisMonth } } }),
    prisma.student.count({
      where: { ...studentWhere, createdAt: { gte: startOfLastMonth, lt: startOfThisMonth } },
    }),
    prisma.student.count({
      where: {
        ...studentWhere,
        OR: [{ parentId: { isSet: false } }, { parentId: null }, { currentClass: { isSet: false } }, { currentClass: null }, { currentClass: "" }],
      },
    }),
    prisma.student.findMany({
      where: studentWhere,
      select: { id: true, firstName: true, lastName: true, currentClass: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.educator.findMany({
      where: { companyId },
      select: {
        id: true,
        status: true,
        user: { select: { name: true } },
      },
    }),
    prisma.staffProfile.count({ where: { companyId, employmentStatus: "ACTIVE" } }),
    prisma.classroom.findMany({
      where: {
        companyId,
        ...(selectedLevelId ? { academicLevelId: selectedLevelId } : {}),
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.course.count({ where: { companyId, status: "PUBLISHED" } }),
    prisma.attendanceRecord.findMany({
      where: { ...attendanceWhereBase, date: { gte: today, lt: tomorrow } },
      orderBy: { createdAt: "asc" },
      select: { studentId: true, status: true, classroomId: true, classScheduleId: true },
    }),
    prisma.attendanceRecord.findMany({
      where: { ...attendanceWhereBase, date: { gte: sevenDaysAgo, lt: tomorrow } },
      orderBy: { createdAt: "asc" },
      select: { studentId: true, date: true, status: true, classScheduleId: true },
    }),
    prisma.attendanceRecord.findFirst({
      where: { ...attendanceWhereBase, date: { lt: today } },
      orderBy: { date: "desc" },
      select: { date: true },
    }),
    prisma.assignmentSubmission.count({
      where: { course: { companyId }, AND: isUnset("grade") },
    }),
    prisma.examSubmission.count({
      where: { exam: { companyId }, AND: isUnset("score") },
    }),
    prisma.inquiry.count({ where: { companyId, status: "New", kind: "ADMISSION" } }),
    prisma.inquiry.count({ where: { companyId, status: "New", OR: [{ kind: { isSet: false } }, { kind: { not: "ADMISSION" } }] } }),
    prisma.grade.findMany({
      where: gradeWhereBase,
      select: {
        score: true,
        maxScore: true,
        studentId: true,
        recordedById: true,
        course: { select: { title: true } },
        student: { select: { firstName: true, lastName: true } },
        recordedBy: { select: { user: { select: { name: true } } } },
      },
    }),
    prisma.exam.findMany({
      where: {
        companyId,
        date: { gte: today, lte: fourteenDaysAhead },
        ...(selectedLevelId ? { academicLevelId: selectedLevelId } : {}),
      },
      select: {
        id: true,
        title: true,
        date: true,
        course: { select: { title: true } },
        academicLevel: { select: { name: true } },
      },
      orderBy: { date: "asc" },
      take: 5,
    }),
    prisma.event.findMany({
      where: { companyId, startDateTime: { gte: today, lte: fourteenDaysAhead } },
      select: { id: true, title: true, startDateTime: true, location: true },
      orderBy: { startDateTime: "asc" },
      take: 5,
    }),
    prisma.announcement.findMany({
      where: { companyId },
      select: { id: true, title: true, summary: true, content: true, type: true, publishedAt: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    includeFinance
      ? prisma.studentFeeRecord.findMany({
          where: feeWhereBase,
          select: {
            id: true,
            amountPaid: true,
            paymentStatus: true,
            dueDate: true,
            appliedFeeItems: true,
            payments: true,
            student: { select: { firstName: true, lastName: true } },
          },
        })
      : Promise.resolve([]),
    includeFinance
      ? prisma.expense.aggregate({ where: { companyId }, _sum: { amount: true } })
      : Promise.resolve({ _sum: { amount: 0 } }),
  ]);

  // Educator status breakdown
  let activeTeachers = 0;
  let onLeaveTeachers = 0;
  let inactiveTeachers = 0;
  for (const ed of educators) {
    if (ed.status === "ACTIVE") activeTeachers++;
    else if (ed.status === "ON_LEAVE") onLeaveTeachers++;
    else inactiveTeachers++;
  }

  // Attendance today
  let presentToday = 0;
  let tardyToday = 0;
  let absentToday = 0;
  let excusedToday = 0;
  const markedClassroomIds = new Set<string>();
  // One entry a day for each pupil, however many lessons were also marked.
  const todayByPupil = oneEntryPerPupil(todayAttendanceRows);
  for (const row of todayByPupil) {
    if (row.classroomId) markedClassroomIds.add(row.classroomId);
    if (row.status === "PRESENT") presentToday++;
    else if (row.status === "TARDY") tardyToday++;
    else if (row.status === "ABSENT") absentToday++;
    else if (row.status === "EXCUSED") excusedToday++;
  }
  const markedToday = todayByPupil.length;
  const unmarkedToday = Math.max(0, totalStudents - markedToday);
  const rateToday =
    markedToday > 0 ? Math.round(((presentToday + tardyToday) / markedToday) * 100) : null;
  const unmarkedClassroomsToday = classrooms.filter((c) => !markedClassroomIds.has(c.id));

  // Previous school day attendance comparison
  let previousDayRate: number | null = null;
  let previousDayLabel: string | null = null;
  if (prevAttendanceRow?.date) {
    const prevStart = new Date(prevAttendanceRow.date);
    prevStart.setUTCHours(0, 0, 0, 0);
    const prevEnd = new Date(prevStart);
    prevEnd.setDate(prevEnd.getDate() + 1);
    const prevEntries = await prisma.attendanceRecord.findMany({
      where: { ...attendanceWhereBase, date: { gte: prevStart, lt: prevEnd } },
      orderBy: { createdAt: "asc" },
      select: { studentId: true, status: true, classScheduleId: true },
    });
    const prevRows = oneEntryPerPupil(prevEntries);
    if (prevRows.length > 0) {
      const prevPresent = prevRows.filter((r) => r.status === "PRESENT" || r.status === "TARDY").length;
      previousDayRate = Math.round((prevPresent / prevRows.length) * 100);
      previousDayLabel = prevStart.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    }
  }

  // Real 7-day attendance trend
  const dailyMap = new Map<string, { present: number; total: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { present: 0, total: 0 });
  }
  const recentByDay = new Map<string, typeof recentAttendanceRows>();
  for (const r of recentAttendanceRows) {
    const day = new Date(r.date).toISOString().slice(0, 10);
    recentByDay.set(day, [...(recentByDay.get(day) || []), r]);
  }
  for (const [key, entries] of Array.from(recentByDay)) for (const r of oneEntryPerPupil(entries)) {
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.total++;
      if (r.status === "PRESENT" || r.status === "TARDY") bucket.present++;
    }
  }
  const attendanceDaily = Array.from(dailyMap.entries()).map(([iso, counts]) => {
    const d = new Date(iso + "T00:00:00Z");
    return {
      label: d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", timeZone: "UTC" }),
      rate: counts.total > 0 ? Math.round((counts.present / counts.total) * 100) : 0,
      present: counts.present,
      total: counts.total,
    };
  });

  // Finance aggregation (if permitted)
  const monthBuckets = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthBuckets.set(key, 0);
  }

  let financeBlock: PrincipalDashboardPayload["finance"] = null;
  const recentPaymentActivities: PrincipalDashboardPayload["recentActivity"] = [];

  if (includeFinance) {
    let totalBilled = 0;
    let totalCollected = 0;
    let overdueCount = 0;
    let collectedThisMonth = 0;
    let collectedLastMonth = 0;
    const todayIso = today.toISOString().slice(0, 10);
    const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthKey = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, "0")}`;
    const allPayments: Array<{ id: string; studentName: string; amount: number; date: string; method: string }> = [];

    for (const rec of feeRecords as any[]) {
      const items = (rec.appliedFeeItems as any[]) || [];
      const billed = items.reduce((s: number, it: any) => s + (Number(it?.amount) || 0), 0);
      const paid = Number(rec.amountPaid) || 0;
      totalBilled += billed > 0 ? billed : paid;
      totalCollected += paid;

      const balance = Math.max(0, billed - paid);
      if (balance > 0 && rec.dueDate && String(rec.dueDate) < todayIso) {
        overdueCount++;
      }

      const studentName = `${rec.student?.firstName || ""} ${rec.student?.lastName || ""}`.trim() || "Student";
      const payments = (rec.payments as any[]) || [];
      for (const p of payments) {
        const amt = Number(p?.amount) || 0;
        const dateStr = String(p?.date || "").slice(0, 10);
        if (amt <= 0 || !dateStr) continue;
        const ym = dateStr.slice(0, 7);
        if (monthBuckets.has(ym)) {
          monthBuckets.set(ym, (monthBuckets.get(ym) || 0) + amt);
        }
        if (ym === thisMonthKey) collectedThisMonth += amt;
        else if (ym === lastMonthKey) collectedLastMonth += amt;

        allPayments.push({
          id: String(p?.paymentId || `${rec.id}-${dateStr}-${amt}`),
          studentName,
          amount: amt,
          date: dateStr,
          method: String(p?.method || "Cash"),
        });
      }
    }

    allPayments.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
    const recentPayments = allPayments.slice(0, 5);
    for (const p of recentPayments.slice(0, 3)) {
      recentPaymentActivities.push({
        id: `pay-${p.id}`,
        category: "payment",
        title: `Fee payment: KES ${p.amount.toLocaleString()}`,
        detail: `${p.studentName} via ${p.method}`,
        timestamp: p.date,
      });
    }

    financeBlock = {
      totalBilled,
      totalCollected,
      outstandingFees: Math.max(0, totalBilled - totalCollected),
      collectionRate: totalBilled > 0 ? Math.min(100, Math.round((totalCollected / totalBilled) * 100)) : null,
      overdueCount,
      collectedThisMonth,
      collectedLastMonth,
      totalExpenses: (expensesAgg as any)?._sum?.amount ?? 0,
      recentPayments,
    };
  }

  const monthlyCollections = Array.from(monthBuckets.entries()).map(([ym, collected]) => {
    const [y, m] = ym.split("-");
    const d = new Date(Number(y), Number(m) - 1, 1);
    return {
      label: d.toLocaleDateString("en-US", { month: "short" }),
      collected: Math.round(collected),
    };
  });

  // Academics & real Spotlight
  const byCourse = new Map<string, number[]>();
  const byStudent = new Map<string, { name: string; scores: number[] }>();
  const byTeacher = new Map<string, { name: string; count: number }>();
  let totalScoreSum = 0;

  for (const raw of grades as any[]) {
    if (typeof raw.score !== "number") continue;
    // As a percentage of what the paper was out of.
    const g = { ...raw, score: Math.max(0, Math.min(100, (raw.score / (raw.maxScore > 0 ? raw.maxScore : 100)) * 100)) };
    totalScoreSum += g.score;

    const courseTitle = g.course?.title;
    if (courseTitle) {
      if (!byCourse.has(courseTitle)) byCourse.set(courseTitle, []);
      byCourse.get(courseTitle)!.push(g.score);
    }

    if (g.student) {
      const sName = `${g.student.firstName} ${g.student.lastName}`.trim();
      if (!byStudent.has(g.studentId)) byStudent.set(g.studentId, { name: sName, scores: [] });
      byStudent.get(g.studentId)!.scores.push(g.score);
    }

    if (g.recordedBy?.user?.name) {
      const tName = g.recordedBy.user.name;
      if (!byTeacher.has(g.recordedById)) byTeacher.set(g.recordedById, { name: tName, count: 0 });
      byTeacher.get(g.recordedById)!.count++;
    }
  }

  const subjectPerformance = Array.from(byCourse.entries())
    .slice(0, 6)
    .map(([courseName, scores]) => {
      const currentAvg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      const passRate = Math.round((scores.filter((s) => s >= 50).length / scores.length) * 100);
      return {
        courseName,
        currentAvg,
        passRate,
        gradedCount: scores.length,
      };
    });

  let topStudent: { name: string; detail: string } | null = null;
  let bestStudentAvg = -1;
  for (const s of byStudent.values()) {
    const avg = s.scores.reduce((a, b) => a + b, 0) / s.scores.length;
    if (avg > bestStudentAvg) {
      bestStudentAvg = avg;
      topStudent = { name: s.name, detail: `${Math.round(avg)}% avg across ${s.scores.length} assessment(s)` };
    }
  }

  let topTeacher: { name: string; detail: string } | null = null;
  let bestTeacherCount = 0;
  for (const t of byTeacher.values()) {
    if (t.count > bestTeacherCount) {
      bestTeacherCount = t.count;
      topTeacher = { name: t.name, detail: `${t.count} assessment(s) graded` };
    }
  }

  const averageScore = grades.length > 0 ? Math.round(totalScoreSum / grades.length) : null;

  // Prioritized Actionable Alerts
  const actionableAlerts: PrincipalDashboardAlert[] = [];
  if (newApplications > 0) {
    actionableAlerts.push({
      id: "new-applications",
      title: `${newApplications} New Admission Application(s)`,
      detail: "Sent from the school website and waiting for a decision",
      href: `/admin/${adminSlug}/inquiries`,
      severity: "warning",
    });
  }
  if (newEnquiries > 0) {
    actionableAlerts.push({
      id: "new-enquiries",
      title: `${newEnquiries} Unanswered Website Enquiry(ies)`,
      detail: "Questions from the school website",
      href: `/admin/${adminSlug}/inquiries`,
      severity: "info",
    });
  }
  if (unmarkedClassroomsToday.length > 0) {
    actionableAlerts.push({
      id: "unmarked-attendance",
      title: `${unmarkedClassroomsToday.length} Unmarked Attendance Register(s) Today`,
      detail: unmarkedClassroomsToday.slice(0, 3).map((c) => c.name).join(", "),
      href: `/admin/${adminSlug}/attendance`,
      severity: "critical",
    });
  }
  if (financeBlock && financeBlock.overdueCount > 0) {
    actionableAlerts.push({
      id: "overdue-fees",
      title: `${financeBlock.overdueCount} Overdue Fee Account(s)`,
      detail: `Total outstanding: KES ${financeBlock.outstandingFees.toLocaleString()}`,
      href: `/admin/${adminSlug}/fee`,
      severity: "critical",
    });
  }
  if (incompleteStudentRecordsCount > 0) {
    actionableAlerts.push({
      id: "incomplete-students",
      title: `${incompleteStudentRecordsCount} Student Record(s) Missing Parent or Class`,
      detail: "Update guardian links and class placement",
      href: `/admin/${adminSlug}/students`,
      severity: "warning",
    });
  }
  if (markingBacklogCount > 0 || pendingExamGradingCount > 0) {
    actionableAlerts.push({
      id: "grading-backlog",
      title: `${markingBacklogCount + pendingExamGradingCount} Pending Submission(s) to Grade`,
      detail: `${markingBacklogCount} assignment(s), ${pendingExamGradingCount} exam(s)`,
      href: `/admin/${adminSlug}/assignments`,
      severity: "warning",
    });
  }
  if (financeBlock && financeBlock.outstandingFees > 0 && financeBlock.overdueCount === 0) {
    actionableAlerts.push({
      id: "fee-collection-progress",
      title: `Fee Collection: ${financeBlock.collectionRate ?? 0}% Collected`,
      detail: `Outstanding balance: KES ${financeBlock.outstandingFees.toLocaleString()}`,
      href: `/admin/${adminSlug}/fee`,
      severity: "info",
    });
  }

  const announcements = (announcementsRaw as any[]).map((a) => ({
    id: a.id,
    title: a.title || "Announcement",
    text: a.summary || a.content || a.title || "Announcement",
    type: (a.type === "ALERT" || a.type === "POLICY_UPDATE" ? "warning" : "info") as "warning" | "info",
    publishedAt: (a.publishedAt || a.createdAt || now).toISOString(),
  }));

  const recentActivity: PrincipalDashboardPayload["recentActivity"] = [
    ...recentStudents.slice(0, 4).map((s) => ({
      id: `stu-${s.id}`,
      category: "admission" as const,
      title: `Enrolled ${s.firstName} ${s.lastName}`,
      detail: s.currentClass || "Unassigned class",
      timestamp: (s.createdAt || now).toISOString(),
    })),
    ...recentPaymentActivities,
    ...announcements.slice(0, 2).map((a) => ({
      id: `ann-${a.id}`,
      category: "announcement" as const,
      title: a.title,
      detail: a.text,
      timestamp: a.publishedAt,
    })),
  ]
    .sort((a, b) => (b.timestamp > a.timestamp ? 1 : b.timestamp < a.timestamp ? -1 : 0))
    .slice(0, 8);

  return {
    companyId,
    adminSlug,
    generatedAt: now.toISOString(),
    filters: {
      academicYears,
      terms,
      academicLevels,
      activeAcademicYearId: activeAcademicYear?.id || null,
      activeTermId: activeTerm?.id || null,
      selectedAcademicLevelId: selectedLevelId,
      activeTermLabel: activeTerm
        ? `${activeAcademicYear?.name || ""} • ${activeTerm.name}`.trim()
        : activeAcademicYear?.name || null,
    },
    overview: {
      totalStudents,
      newAdmissionsThisMonth,
      newAdmissionsLastMonth,
      activeTeachers,
      onLeaveTeachers,
      inactiveTeachers,
      activeStaff,
      totalClassrooms: classrooms.length,
      totalAcademicLevels: academicLevels.length,
      totalCourses,
      incompleteStudentRecordsCount,
      newApplications,
      newEnquiries,
    },
    attendance: {
      rateToday,
      previousDayRate,
      previousDayLabel,
      presentToday,
      tardyToday,
      absentToday,
      excusedToday,
      markedToday,
      unmarkedToday,
      unmarkedClassroomsToday,
    },
    finance: financeBlock,
    academics: {
      averageScore,
      totalGradesRecorded: grades.length,
      markingBacklogCount,
      pendingExamGradingCount,
      subjectPerformance,
      spotlight: {
        student: topStudent,
        teacher: topTeacher,
      },
    },
    trends: {
      attendanceDaily,
      monthlyCollections,
    },
    upcoming: {
      exams: (upcomingExams as any[]).map((e) => ({
        id: e.id,
        title: e.title,
        date: new Date(e.date).toISOString(),
        courseName: e.course?.title || null,
        levelName: e.academicLevel?.name || null,
      })),
      events: (upcomingEvents as any[]).map((ev) => ({
        id: ev.id,
        title: ev.title,
        startDateTime: new Date(ev.startDateTime).toISOString(),
        location: ev.location || null,
      })),
      announcements,
    },
    actionableAlerts,
    recentActivity,
  };
}
