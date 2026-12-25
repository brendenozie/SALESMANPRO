/**
 * lib/lms/progress.ts
 *
 * Progress, completion and certificates. One place decides whether a course is finished, so the lesson button,
 * the certificate button and the admin all agree.
 */
import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";
import { LmsError, visibleLessonIds, type CourseAccess } from "./access";
import { announceEnrolment, notifyAcademy, notifyLearners } from "./notifications";

/** Quizzes a learner must pass (half marks) and has not. Empty when the course has none. */
export async function unpassedQuizzes(companyId: string, courseId: string, userId: string): Promise<string[]> {
  const quizzes = await prisma.courseAssignment.findMany({
    where: { courseId, type: "QUIZ", status: "Published", courseAssignmentQuestions: { some: {} } },
    select: { id: true, title: true, maxGrade: true },
    take: 100,
  });
  if (quizzes.length === 0) return [];
  const marks = await prisma.assignmentSubmission.findMany({
    where: { assignmentId: { in: quizzes.map((q) => q.id) }, student: { is: { userId, companyId } } },
    select: { assignmentId: true, grade: true },
  });
  const best = new Map(marks.map((m) => [m.assignmentId, m.grade]));
  return quizzes.filter((q) => (best.get(q.id) ?? -1) < (q.maxGrade || 100) * 0.5).map((q) => q.title);
}

/** The learner's enrolment, opened now if the course is free and they simply started it. */
export async function enrolmentFor(access: CourseAccess, userId: string) {
  if (access.enrollment && access.enrollment.status !== "DROPPED" && access.enrollment.status !== "PENDING") return access.enrollment;
  if (access.staff && !access.enrollment) return null; // Previewing a course does not make staff a learner.
  if (!access.full) return null;
  if (access.enrollment) {
    access.enrollment = await prisma.courseEnrollment.update({ where: { id: access.enrollment.id }, data: { status: "ENROLLED" } });
  } else {
    // The same person and course give the same id, so two requests at once cannot enrol them twice.
    const id = createHash("sha256").update(`enrolment:${access.course.id}:${userId}`).digest("hex").slice(0, 24);
    access.enrollment = await prisma.courseEnrollment
      .create({ data: { id, companyId: access.course.companyId, courseId: access.course.id, userId, status: "ENROLLED" } })
      .catch(async (error) => {
        const other = await prisma.courseEnrollment.findUnique({ where: { id } });
        if (!other) throw error;
        return other;
      });
  }
  const enrollment = access.enrollment;
  await announceEnrolment({ companyId: access.course.companyId, courseId: access.course.id, userId, enrollmentId: enrollment.id });
  return enrollment;
}

/** Counts finished lessons again and writes them on the enrolment. */
export async function recountProgress(access: CourseAccess, userId: string) {
  const lessonIds = await visibleLessonIds(access.course.id);
  const done = lessonIds.length
    ? await prisma.userProgress.findMany({ where: { userId, lessonId: { in: lessonIds }, progressPercentage: { gte: 100 } }, select: { lessonId: true } })
    : [];
  const completedLessons = new Set(done.map((d) => d.lessonId)).size;
  const totalLessons = lessonIds.length;
  const overallProgress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const lessonsDone = totalLessons > 0 && completedLessons >= totalLessons;
  const missingQuizzes = lessonsDone ? await unpassedQuizzes(access.course.companyId, access.course.id, userId) : [];
  const finished = lessonsDone && missingQuizzes.length === 0;
  const enrollment = await enrolmentFor(access, userId);
  if (enrollment) {
    // Someone the academy marked as completed stays completed.
    const status = finished || enrollment.status === "COMPLETED" ? "COMPLETED" : completedLessons > 0 ? "IN_PROGRESS" : enrollment.status;
    await prisma.courseEnrollment.update({
      where: { id: enrollment.id },
      data: { progress: enrollment.status === "COMPLETED" ? Math.max(enrollment.progress, overallProgress) : overallProgress, lessonsCompleted: completedLessons, status },
    });
  }
  return { totalLessons, completedLessons, overallProgress, finished, missingQuizzes, enrollment };
}

/** The same course, person and attempt always give the same number, so two clicks cannot make two certificates. */
const certificateNumber = (courseId: string, holder: string, attempt: number) =>
  `CERT-${createHash("sha256").update(`${courseId}:${holder}:${attempt}`).digest("hex").slice(0, 12).toUpperCase()}`;

export async function issueCertificate(input: { companyId: string; courseId: string; userId?: string | null; studentId?: string | null; enrollmentId?: string | null; recipientName?: string; byStaff?: boolean }) {
  const course = await prisma.course.findFirst({ where: { id: input.courseId, companyId: input.companyId }, select: { id: true, title: true } });
  if (!course) throw new LmsError("Course not found", 404);
  const user = input.userId ? await prisma.user.findUnique({ where: { id: input.userId }, select: { name: true, email: true } }) : null;
  const recipientName = (input.byStaff && input.recipientName?.trim()) || user?.name || user?.email || input.recipientName?.trim() || "";
  if (!recipientName) throw new LmsError("Name the person the certificate is for.", 400);
  const mine = input.userId ? { userId: input.userId } : { recipientName, AND: [isUnset("userId")] };
  const earlier = await prisma.courseCertificate.findMany({ where: { companyId: input.companyId, courseId: course.id, ...mine } as any, orderBy: { issuedAt: "desc" } });
  const live = earlier.find((c) => !c.revokedAt);
  if (live) return { certificate: live, created: false };
  if (earlier.length && !input.byStaff) throw new LmsError("Your certificate was withdrawn. Please contact the academy.", 403);
  const certificateNo = certificateNumber(course.id, input.userId || recipientName.toLowerCase(), earlier.length);
  try {
    const certificate = await prisma.courseCertificate.create({
      data: { certificateNo, companyId: input.companyId, courseId: course.id, enrollmentId: input.enrollmentId || null, userId: input.userId || null, studentId: input.studentId || null, recipientName, courseTitle: course.title },
    });
    await notifyLearners({
      companyId: input.companyId, userIds: [input.userId], courseId: course.id, path: "/courses/profile?tab=certificates", key: `lms-certificate:${certificate.id}`,
      title: `Your certificate for ${course.title}`, message: `Well done. Certificate ${certificateNo} is ready to download from your account.`,
    });
    await notifyAcademy({ companyId: input.companyId, courseId: course.id, page: "certificates", key: `lms-certificate:${certificate.id}`, title: "Course completed", message: `${recipientName} received a certificate for "${course.title}".` });
    return { certificate, created: true };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const certificate = await prisma.courseCertificate.findUnique({ where: { certificateNo } });
      if (certificate) return { certificate, created: false };
    }
    throw error;
  }
}
