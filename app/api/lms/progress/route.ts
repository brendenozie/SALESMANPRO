import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import { recordActivityOutcome } from "@/lib/learning-engine/engagementAndMasteryService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isUnset } from "@/lib/isUnset";

const payloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = { success: Boolean(context?.user?.id), user: context?.user as any, error: "Unauthorized" };
  if (!auth.success || !auth.user?.id) return formatResponse(false, null, "Authentication required", 401);
  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const {
    lessonId,
    courseId, progressPercentage = 100 } = body;

  if (!lessonId || !courseId || !companyId) {
    return formatResponse(false, null, "lessonId, courseId, and companyId are required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "LMS progress tracking"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: { module: { select: { courseId: true, companyId: true } } },
  });

  if (!lesson || lesson.module.courseId !== courseId || lesson.module.companyId !== companyId) {
    return formatResponse(false, null, "Lesson not found for this course and tenant", 404);
  }

  const userId = auth.user.id;
  const userRole = String(auth.user?.role || "").toUpperCase();
  const isStaff = ["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER"].includes(userRole);
  const dripTag = (lesson.objectives || []).find((o) => o.startsWith("__dripDays:"));
  const dripDays = dripTag ? Math.max(0, Number(dripTag.replace("__dripDays:", "")) || 0) : 0;

  if (dripDays > 0 && !isStaff) {
    const enrCheck = await prisma.courseEnrollment.findFirst({
      where: { courseId, companyId, OR: [{ userId }, ...(body.studentId ? [{ studentId: body.studentId }] : [])] },
      select: { enrolledAt: true },
    });
    const unlockAt = enrCheck?.enrolledAt
      ? new Date(enrCheck.enrolledAt.getTime() + dripDays * 86_400_000)
      : null;
    if (!unlockAt || Date.now() < unlockAt.getTime()) {
      return formatResponse(
        false,
        { dripDays, unlockAt: unlockAt?.toISOString() || null },
        unlockAt
          ? `This lesson unlocks on ${unlockAt.toLocaleDateString()}.`
          : `This lesson unlocks ${dripDays} day(s) after enrolment.`,
        403
      );
    }
  }

  const pct = Math.min(100, Math.max(0, Number(progressPercentage)));

  const existing = await prisma.userProgress.findFirst({
    where: { userId, lessonId, companyId },
  });

  const progress = existing
    ? await prisma.userProgress.update({
        where: { id: existing.id },
        data: { progressPercentage: pct, lastAccessed: new Date() },
      })
    : await prisma.userProgress.create({
        data: { userId, lessonId, companyId, progressPercentage: pct },
      });

  const totalLessons = await prisma.lesson.count({
    where: { module: { courseId } },
  });

  const completedLessons = await prisma.userProgress.count({
    where: {
      userId,
      companyId,
      progressPercentage: { gte: 100 },
      lesson: { module: { courseId } },
    },
  });

  const overallProgress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  const enrollment = await prisma.courseEnrollment.findFirst({
    where: {
      courseId,
      companyId,
      OR: [{ userId }, ...(body.studentId ? [{ studentId: body.studentId }] : [])],
    },
  });

  if (enrollment) {
    await prisma.courseEnrollment.update({
      where: { id: enrollment.id },
      data: {
        progress: overallProgress,
        lessonsCompleted: completedLessons,
        status: overallProgress >= 100 ? "COMPLETED" : "IN_PROGRESS",
      },
    });
  }

  if (pct >= 100) {
    await recordActivityOutcome({
      companyId,
      userId,
      contextType: "ONLINE_COURSE",
      activity: {
        id: `lms-lesson-${lesson.id}`,
        title: lesson.title,
        topic: lesson.title,
        type: "MULTIPLE_CHOICE",
        points: 15,
        payload: {
          question: lesson.title,
          options: ["Completed", "Incomplete"],
          correctIndex: 0,
        },
      },
      response: { selectedIndex: 0 },
    }).catch(() => {});
  }

  let issuedCertificate: any = null;
  if (overallProgress >= 100 && totalLessons > 0) {
    try {
      const existingCert = await prisma.courseCertificate.findFirst({
        where: { companyId, courseId, userId, AND: isUnset("revokedAt") },
      });
      if (existingCert) {
        issuedCertificate = existingCert;
      } else {
        const [courseRecord, userRecord] = await Promise.all([
          prisma.course.findUnique({ where: { id: courseId }, select: { title: true } }),
          prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }),
        ]);
        const certificateNo = `CERT-${courseId.slice(-4).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
        issuedCertificate = await prisma.courseCertificate.create({
          data: {
            certificateNo,
            companyId,
            courseId,
            enrollmentId: enrollment?.id || null,
            userId,
            studentId: enrollment?.studentId || null,
            recipientName: userRecord?.name || userRecord?.email || auth.user?.name || "Online Learner",
            courseTitle: courseRecord?.title || "Online Course",
            metadata: { autoIssued: true, completedLessons, totalLessons },
          },
        });
        await prisma.notification
          .create({
            data: {
              companyId,
              eventType: "COURSE_COMPLETED",
              resourceType: "course",
              resourceId: courseId,
              title: `Congratulations! You completed ${courseRecord?.title || "your course"}`,
              message: `Your certificate (${certificateNo}) has been issued. Share a review to help fellow learners!`,
              recipients: {
                create: { userId },
              },
            },
          })
          .catch(() => null);
      }
    } catch {
      // Do not fail lesson progress if certificate creation encounters a transient error
    }
  }

  return formatResponse(
    true,
    { progress, overallProgress, completedLessons, totalLessons, certificate: issuedCertificate },
    "Lesson progress recorded",
    200
  );
});
