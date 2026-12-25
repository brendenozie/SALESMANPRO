/** lib/school/childClasses.ts: one pupil's subjects with their lessons, homework and released marks, for parents and pupils. */
import prisma from "@/server/db/prismadb";
import { computeWeightedSubjectAverage, getEffectiveGradingPolicy, resolveGradeLabel } from "@/lib/school/assessmentPolicyService";
import { authorizeStudent, RELEASED_GRADES } from "@/lib/school/portalAccess";

const DAY_ORDER = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
/** Lesson times are a time of day kept in UTC. */
export const lessonTime = (value: Date | string) => new Date(value).toISOString().slice(11, 16);

export async function getChildClasses(student: { id: string; companyId: string; firstName: string; lastName: string }) {
  const [placement, enrolments, policy] = await Promise.all([
    prisma.studentAcademicLevel.findFirst({
      where: { studentId: student.id },
      orderBy: { assignedAt: "desc" },
      select: { academicLevelId: true, classRoomId: true, academicLevel: { select: { name: true } }, classRoom: { select: { name: true } } },
    }),
    prisma.courseEnrollment.findMany({ where: { studentId: student.id }, select: { courseId: true } }),
    getEffectiveGradingPolicy(student.companyId),
  ]);
  const roomId = placement?.classRoomId || null;
  const inRoom = [...(roomId ? [{ classroomId: roomId }] : []), { classroomId: { isSet: false } }, { classroomId: null }] as any[];

  const courses = await prisma.course.findMany({
    where: {
      companyId: student.companyId,
      OR: [
        { id: { in: enrolments.map((e) => e.courseId) } },
        ...(placement ? [{ academicLevels: { some: { academicLevelId: placement.academicLevelId } } }] : []),
        ...(roomId ? [{ CourseEducatorAssignment: { some: { classRoomId: roomId } } }] : []),
      ],
    },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      CourseEducatorAssignment: { select: { classRoomId: true, educator: { select: { id: true, user: { select: { name: true } } } } } },
      classSchedules: {
        where: roomId ? { classroomId: roomId } : { classroomId: { in: [] } },
        select: { id: true, dayOfWeek: true, startTime: true, endTime: true, topic: true, educator: { select: { user: { select: { name: true } } } } },
      },
      assignments: {
        where: { status: "Published", OR: inRoom },
        orderBy: { dueDate: "asc" },
        select: { id: true, title: true, description: true, type: true, dueDate: true, maxGrade: true, submissions: { where: { studentId: student.id }, take: 1, select: { submittedAt: true, grade: true, comments: true } } },
      },
      grades: {
        where: { studentId: student.id, AND: [RELEASED_GRADES] },
        orderBy: { createdAt: "desc" },
        select: { score: true, maxScore: true, assessmentStatus: true, examId: true, courseAssignmentId: true, comments: true },
      },
    },
  });

  const now = new Date();
  return {
    studentId: student.id,
    studentName: `${student.firstName} ${student.lastName}`.trim(),
    studentGradeLevel: [placement?.classRoom?.name, placement?.academicLevel?.name].filter(Boolean).join(" • ") || "Not placed in a class yet",
    enrolledClasses: courses.map((course) => {
      const teacher = course.CourseEducatorAssignment.find((a) => a.classRoomId === roomId) || course.CourseEducatorAssignment[0];
      const lessons = [...course.classSchedules].sort(
        (a, b) => DAY_ORDER.indexOf(a.dayOfWeek.toUpperCase()) - DAY_ORDER.indexOf(b.dayOfWeek.toUpperCase()) || a.startTime.getTime() - b.startTime.getTime(),
      );
      const assignments = course.assignments.map((a) => {
        const sub = a.submissions[0];
        const status = sub ? (sub.grade !== null && sub.grade !== undefined ? "Marked" : "Handed in") : a.dueDate < now ? "Overdue" : "To do";
        return { id: a.id, title: a.title, description: a.description, type: a.type, dueDate: a.dueDate.toISOString(), maxGrade: a.maxGrade, status, grade: sub?.grade ?? null, feedback: sub?.comments ?? null };
      });
      const open = assignments.filter((a) => a.status === "To do");
      const { finalPercent } = computeWeightedSubjectAverage(course.grades, policy);
      return {
        id: course.id,
        name: course.title,
        teacher: teacher?.educator.user?.name || lessons[0]?.educator.user?.name || "Not assigned yet",
        room: placement?.classRoom?.name || "Not assigned yet",
        schedule: lessons.length ? lessons.map((l) => `${l.dayOfWeek.slice(0, 1).toUpperCase()}${l.dayOfWeek.slice(1, 3).toLowerCase()} ${lessonTime(l.startTime)}`).join(", ") : "No lessons set",
        currentGrade: finalPercent === null ? "N/A" : resolveGradeLabel(finalPercent, policy).label,
        currentPercent: finalPercent === null ? null : Math.round(finalPercent),
        latestPercents: course.grades.slice(0, 6).map((g) => Math.round((g.score / (g.maxScore && g.maxScore > 0 ? g.maxScore : 100)) * 100)),
        teacherComment: course.grades.find((g) => g.comments)?.comments || null,
        upcomingAssignmentsCount: open.length,
        nextAssignmentDue: open[0] ? new Date(open[0].dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "None",
        assignments,
        classSchedules: lessons.map((l) => ({ id: l.id, dayOfWeek: l.dayOfWeek, startTime: lessonTime(l.startTime), endTime: lessonTime(l.endTime), topic: l.topic, teacher: l.educator.user?.name || "Not assigned yet" })),
      };
    }),
  };
}

/** For a page about one child at this school. Null when the visitor may not see that child here. */
export async function childOfVisitor(user: any, companyId: string, studentId: string) {
  const access = await authorizeStudent(user, studentId);
  return access.ok && access.student.companyId === companyId ? access.student : null;
}
