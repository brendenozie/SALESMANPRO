/**
 * lib/school/portalData.ts: what the parent and student portals show. The portal pages and /api/school/[slug]/*-portal
 * use the same functions, so both follow one rule for what has been released.
 */
import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import { visibleModules } from "@/lib/lms/access";
import { scoreToCbcRating } from "@/lib/school/cbcEngine";
import { RELEASED_GRADES, visibleAnnouncements } from "@/lib/school/portalAccess";

export const PORTAL_SCHOOL_SELECT = {
  id: true,
  userId: true,
  name: true,
  slug: true,
  logoUrl: true,
  contactPhone: true,
  contactEmail: true,
  currency: true,
  address: true,
} as const;

type School = { id: string; name: string; slug: string; logoUrl: string | null; contactPhone: string | null; contactEmail: string | null; currency?: string | null; address?: string | null };

/** The register over the current term. The rate is null while nobody has taken it, rather than a perfect score. */
export async function registerSummary(studentId: string, companyId: string) {
  const term = await prisma.term.findFirst({ where: { companyId, isActive: true }, orderBy: { startDate: "desc" }, select: { startDate: true } });
  const rows = await prisma.attendanceRecord.findMany({
    where: { studentId, ...(term ? { date: { gte: term.startDate } } : {}) },
    orderBy: { date: "desc" },
    take: 200,
    select: { id: true, date: true, status: true },
  });
  const count = (status: string) => rows.filter((r) => r.status === status).length;
  const late = count("TARDY");
  const present = count("PRESENT") + late;
  return {
    total: rows.length,
    present,
    absent: count("ABSENT"),
    late,
    rate: rows.length ? Math.round((present / rows.length) * 100) : null,
    recent: rows.slice(0, 10).map((r) => ({ id: r.id, date: r.date.toISOString().split("T")[0], status: r.status === "TARDY" ? "LATE" : r.status })),
  };
}

/** Marks as a percentage of what the paper was out of. */
export function markPercent(score: number, maxScore?: number | null): number {
  const max = maxScore && maxScore > 0 ? maxScore : 100;
  return Math.round(Math.max(0, Math.min(100, (score / max) * 100)));
}

export async function releasedGrades(studentId: string, companyId: string, take = 30) {
  const rows = await prisma.grade.findMany({
    where: { studentId, companyId, AND: [RELEASED_GRADES] },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      course: { select: { id: true, title: true, code: true } },
      exam: { select: { title: true, totalPoints: true } },
      courseAssignment: { select: { title: true, maxGrade: true } },
    },
  });
  return rows.map((g) => {
    const assessed = !g.assessmentStatus || g.assessmentStatus === "ASSESSED";
    const outOf = g.maxScore && g.maxScore !== 100 ? g.maxScore : g.exam?.totalPoints ?? g.courseAssignment?.maxGrade ?? g.maxScore ?? 100;
    const percent = assessed ? markPercent(g.score, outOf) : null;
    return {
      id: g.id,
      courseId: g.courseId,
      subject: g.course?.title || "Learning Area",
      title: g.exam?.title || g.courseAssignment?.title || null,
      percent,
      score: g.score,
      outOf,
      letterGrade: g.gradeValue || (percent === null ? "Not assessed" : `${percent}%`),
      cbcRating: percent === null ? "—" : scoreToCbcRating(percent).code,
      comments: g.comments,
      date: g.createdAt,
    };
  });
}

const feeTotals = (record: { appliedFeeItems: any; amountPaid: number | null }) => {
  const items = (record.appliedFeeItems as any[]) || [];
  const totalDue = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const amountPaid = record.amountPaid || 0;
  return { items, totalDue, amountPaid, balance: Math.max(0, totalDue - amountPaid) };
};

/** The open payment link of a fee record, for what is still owed. */
async function feePayLink(school: School, studentId: string, record: any, balance: number): Promise<string | null> {
  if (balance <= 0) return null;
  const open = await prisma.schoolFeePaymentLink.findFirst({
    where: { studentFeeRecordId: record.id, companyId: school.id, status: { in: ["ACTIVE", "PARTIALLY_PAID"] } },
    select: { code: true },
  });
  if (open) return open.code;
  // Whoever has the code sees the invoice, so it must not be guessable.
  const created = await prisma.schoolFeePaymentLink.create({
    data: {
      code: `fee_${crypto.randomBytes(12).toString("hex")}`,
      companyId: school.id,
      studentFeeRecordId: record.id,
      studentId,
      academicYear: record.academicYear,
      term: record.term,
      title: `${record.academicYear} ${record.term} Fees`,
      amountDue: balance,
      allowPartial: true,
      currency: school.currency || "KES",
      status: "ACTIVE",
    },
    select: { code: true },
  });
  return created.code;
}

export async function getParentPortalData(school: School, parent: { id: string; phone: string | null; loginCode: string }) {
  const children = await prisma.student.findMany({
    where: { parentId: parent.id, companyId: school.id },
    orderBy: { firstName: "asc" },
    include: {
      feeRecords: { orderBy: { id: "desc" } },
      enrolledCourses: { include: { course: { select: { id: true, title: true, code: true } } } },
      StudentAcademicLevel: { select: { academicLevelId: true, classRoom: { select: { name: true } } }, orderBy: { assignedAt: "desc" } },
    },
  });

  const [enriched, announcements, events] = await Promise.all([
    Promise.all(
      children.map(async (child) => {
        const [register, grades] = await Promise.all([registerSummary(child.id, school.id), releasedGrades(child.id, school.id)]);
        const latestFee = child.feeRecords[0] || null;
        const totals = latestFee && feeTotals(latestFee);
        const arrears = child.feeRecords.slice(1).reduce((sum, r) => sum + feeTotals(r).balance, 0);
        return {
          id: child.id,
          name: `${child.firstName} ${child.lastName}`.trim(),
          firstName: child.firstName,
          lastName: child.lastName,
          admissionNumber: child.admissionNumber,
          currentClass: child.currentClass || child.StudentAcademicLevel[0]?.classRoom?.name || "Not placed yet",
          academicLevel: child.academicLevel,
          profilePicture: child.profilePicture,
          attendance: { rate: register.rate, totalSessions: register.total, present: register.present, absent: register.absent, late: register.late, recent: register.recent },
          feeSummary:
            latestFee && totals
              ? {
                  id: latestFee.id,
                  academicYear: latestFee.academicYear,
                  term: latestFee.term,
                  ...totals,
                  /** Owed on earlier terms, which the balance above does not include. */
                  arrears,
                  paymentStatus: totals.balance <= 0 ? "Paid" : totals.amountPaid > 0 ? "Partially Paid" : "Unpaid",
                  dueDate: latestFee.dueDate,
                  invoiceNumber: latestFee.invoiceNumber,
                  // Payments on every term, newest first: this is the family's payment history.
                  paymentHistory: child.feeRecords
                    .flatMap((r) => ((r.payments as any[]) || []).map((p) => ({ ...p, term: `${r.academicYear} ${r.term}` })))
                    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))),
                  payLinkCode: await feePayLink(school, child.id, latestFee, totals.balance),
                }
              : null,
          grades: grades.map((g) => ({ id: g.id, subject: g.subject, title: g.title, numericScore: g.percent, letterGrade: g.letterGrade, cbcRating: g.cbcRating, comments: g.comments, recordedAt: g.date })),
          enrolledSubjects: child.enrolledCourses.map((ec) => ec.course),
        };
      }),
    ),
    prisma.announcement.findMany({
      where: visibleAnnouncements(school.id, {
        parentId: parent.id,
        studentIds: children.map((c) => c.id),
        levels: children.flatMap((c) => c.StudentAcademicLevel.map((l) => l.academicLevelId)),
        courses: children.flatMap((c) => c.enrolledCourses.map((e) => e.courseId)),
      }),
      orderBy: { publishedAt: "desc" },
      take: 20,
      select: { id: true, title: true, summary: true, content: true, type: true, publishedAt: true },
    }),
    upcomingSchoolEvents(school.id, { parentId: parent.id, studentIds: children.map((c) => c.id), levels: children.flatMap((c) => c.StudentAcademicLevel.map((l) => l.academicLevelId)) }),
  ]);

  return { school: { ...publicSchool(school) }, parent: { id: parent.id, phone: parent.phone, loginCode: parent.loginCode }, children: enriched, announcements, events };
}

const publicSchool = (s: School) => ({
  id: s.id, name: s.name, slug: s.slug, logoUrl: s.logoUrl, contactPhone: s.contactPhone, contactEmail: s.contactEmail,
  currency: s.currency, address: s.address, logo: s.logoUrl, phone: s.contactPhone, email: s.contactEmail,
});

/** Coming events meant for these people. */
export async function upcomingSchoolEvents(companyId: string, who: { parentId?: string | null; studentIds?: string[]; levels?: string[] }) {
  const { parentId, studentIds = [], levels = [] } = who;
  const open = (audience: string, field: string, ids: string[]) => ({ audience, OR: [{ [field]: { isEmpty: true } }, { [field]: { hasSome: ids } }] });
  return prisma.event.findMany({
    where: {
      companyId,
      eventStatus: "SCHEDULED",
      startDateTime: { gte: new Date() },
      OR: [
        { audience: "ALL" },
        ...(studentIds.length ? [open("STUDENT", "targetStudentIds", studentIds)] : []),
        ...(parentId ? [open("PARENT", "targetParentIds", [parentId])] : []),
        ...(levels.length ? [{ audience: "ACADEMIC_LEVEL", targetAcademicLevelIds: { hasSome: levels } }] : []),
      ] as any[],
    },
    orderBy: { startDateTime: "asc" },
    take: 10,
    select: { id: true, title: true, summary: true, startDateTime: true, endDateTime: true, location: true },
  });
}

export async function getStudentPortalData(school: School, student: any) {
  const [register, grades, placement, enrolments, feeRecord] = await Promise.all([
    registerSummary(student.id, school.id),
    releasedGrades(student.id, school.id),
    prisma.studentAcademicLevel.findMany({ where: { studentId: student.id }, orderBy: { assignedAt: "desc" }, select: { academicLevelId: true, classRoomId: true, classRoom: { select: { name: true } } } }),
    prisma.courseEnrollment.findMany({ where: { studentId: student.id, course: { companyId: school.id } }, select: { courseId: true } }),
    prisma.studentFeeRecord.findFirst({ where: { studentId: student.id }, orderBy: { id: "desc" } }),
  ]);
  const rooms = placement.map((p) => p.classRoomId).filter((id): id is string => Boolean(id));
  const levels = placement.map((p) => p.academicLevelId);

  // A pupil's subjects: those they were enrolled in, and those taught to their class or level.
  const courses = await prisma.course.findMany({
    where: {
      companyId: school.id,
      OR: [
        { id: { in: enrolments.map((e) => e.courseId) } },
        { academicLevels: { some: { academicLevelId: { in: levels } } } },
        { CourseEducatorAssignment: { some: { classRoomId: { in: rooms } } } },
      ],
    },
    select: {
      id: true,
      title: true,
      code: true,
      description: true,
      modules: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" } } } },
      assignments: {
        where: { status: "Published", OR: [{ classroomId: { in: rooms } }, { classroomId: null }, { classroomId: { isSet: false } }] },
        take: 10,
        orderBy: { dueDate: "desc" },
        include: {
          courseAssignmentQuestions: { orderBy: { order: "asc" } },
          submissions: { where: { studentId: student.id }, take: 1, select: { grade: true, comments: true, submittedAt: true } },
        },
      },
    },
  });
  const [exams, announcements, events] = await Promise.all([
    prisma.exam.findMany({
      where: { companyId: school.id, isPublished: true, OR: [{ courseId: { in: courses.map((c) => c.id) } }, { academicLevelId: { in: levels } }] },
      include: {
        course: { select: { id: true, title: true, code: true } },
        questions: { orderBy: { order: "asc" } },
        submissions: { where: { studentId: student.id }, take: 1, select: { score: true } },
      },
      orderBy: { date: "desc" },
      take: 20,
    }),
    prisma.announcement.findMany({
      where: visibleAnnouncements(school.id, { studentIds: [student.id], levels, courses: courses.map((c) => c.id) }),
      orderBy: { publishedAt: "desc" },
      take: 20,
      select: { id: true, title: true, summary: true, content: true, type: true, publishedAt: true },
    }),
    upcomingSchoolEvents(school.id, { studentIds: [student.id], levels }),
  ]);

  // Questions go to the browser without their answers. The server marks what comes back.
  const question = (q: any) => ({ id: q.id, questionText: q.questionText, questionType: q.questionType, options: q.options || [], points: q.points || 1 });
  const fee = feeRecord && feeTotals(feeRecord);

  return {
    school: publicSchool(school),
    student: {
      id: student.id,
      name: `${student.firstName} ${student.lastName}`.trim(),
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNumber: student.admissionNumber,
      currentClass: student.currentClass || placement[0]?.classRoom?.name || "Not placed yet",
      academicLevel: student.academicLevel,
      loginCode: student.loginCode,
    },
    attendance: { rate: register.rate, totalDays: register.total, presentDays: register.present, recent: register.recent },
    feeClearance: fee
      ? { isCleared: fee.balance <= 0, balance: fee.balance, status: fee.balance <= 0 ? "Fully Cleared" : "Balance Outstanding" }
      : { isCleared: true, balance: 0, status: "No fees billed" },
    grades: grades.map((g) => ({ id: g.id, subject: g.title ? `${g.subject} — ${g.title}` : g.subject, score: g.percent, letterGrade: g.letterGrade, cbcRating: g.cbcRating, date: g.date })),
    courses: courses.map((c) => ({
      id: c.id,
      title: c.title,
      code: c.code || "",
      description: c.description,
      // Once a subject has a published lesson, its drafts are hidden. Schools that never used the setting keep showing all.
      lessons: visibleModules(c.modules).flatMap((m) => m.lessons.map((l: any) => ({ id: l.id, title: l.title, description: l.description, duration: l.duration, objectives: l.objectives || [], content: l.content, moduleTitle: m.title }))),
      assignments: c.assignments.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        dueDate: a.dueDate,
        totalPoints: a.maxGrade,
        submitted: a.submissions.length > 0,
        grade: a.submissions[0]?.grade ?? null,
        feedback: a.submissions[0]?.comments ?? null,
        questions: a.courseAssignmentQuestions.map(question),
      })),
    })),
    exams: exams.map((ex) => ({
      id: ex.id,
      title: ex.title,
      description: ex.description,
      durationMinutes: ex.durationMinutes,
      totalMarks: ex.totalPoints,
      courseId: ex.courseId,
      courseTitle: ex.course?.title || "General Assessment",
      courseCode: ex.course?.code || "EXAM",
      date: ex.date,
      isOnline: ex.isOnline,
      submitted: ex.submissions.length > 0,
      questions: ex.isOnline && ex.submissions.length === 0 && ex.date.getTime() <= Date.now() ? ex.questions.map(question) : [],
    })),
    announcements,
    events,
  };
}
