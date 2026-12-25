import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { recordActivityOutcome } from "@/lib/learning-engine/engagementAndMasteryService";
import { dripDaysOf, isActiveEnrolment, LMS_MODELS, LmsError, requireCourseAccess } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { enrolmentFor, issueCertificate, recountProgress } from "@/lib/lms/progress";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({
  lessonId: z.string(),
  courseId: z.string(),
  progressPercentage: z.coerce.number().finite().optional(),
}).passthrough();

/** Records the signed-in learner's own progress. The company is the course's, whatever the browser says. */
export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsed = await parseJsonBody(request, payloadSchema);
    if (!parsed.success) return parsed.response;
    const { lessonId, courseId, progressPercentage = 100 } = parsed.data;
    const user = context.user;
    const access = await requireCourseAccess(user, courseId);
    const { companyId } = access.course;
    await assertEducationModel(companyId, [...LMS_MODELS], "LMS progress tracking");

    const lesson = isValidObjectId(lessonId)
      ? await prisma.lesson.findFirst({ where: { id: lessonId, module: { courseId } }, select: { id: true, title: true, objectives: true } })
      : null;
    if (!lesson) throw new LmsError("Lesson not found for this course", 404);

    const enrollment = await enrolmentFor(access, user.id);
    const dripDays = dripDaysOf(lesson.objectives);
    if (dripDays > 0 && !access.staff) {
      const unlockAt = enrollment && isActiveEnrolment(enrollment.status) ? new Date(enrollment.enrolledAt.getTime() + dripDays * 86_400_000) : null;
      if (!unlockAt || Date.now() < unlockAt.getTime()) {
        throw new LmsError(unlockAt ? `This lesson unlocks on ${unlockAt.toLocaleDateString()}.` : `This lesson unlocks ${dripDays} day(s) after enrolment.`, 403, { dripDays, unlockAt: unlockAt?.toISOString() || null });
      }
    }

    const pct = Math.min(100, Math.max(0, Math.round(progressPercentage)));
    const existing = await prisma.userProgress.findFirst({ where: { userId: user.id, lessonId } });
    // Watching a finished lesson again does not unfinish it.
    const kept = Math.max(pct, existing?.progressPercentage ?? 0);
    const progress = existing
      ? await prisma.userProgress.update({ where: { id: existing.id }, data: { progressPercentage: kept, lastAccessed: new Date(), companyId } })
      : await prisma.userProgress.create({ data: { userId: user.id, lessonId, companyId, progressPercentage: pct } });

    const tally = await recountProgress(access, user.id);

    if (pct >= 100 && (existing?.progressPercentage ?? 0) < 100) {
      await recordActivityOutcome({
        companyId,
        userId: user.id,
        contextType: "ONLINE_COURSE",
        activity: {
          id: `lms-lesson-${lesson.id}`,
          title: lesson.title,
          topic: lesson.title,
          type: "MULTIPLE_CHOICE",
          points: 15,
          payload: { question: lesson.title, options: ["Completed", "Incomplete"], correctIndex: 0 },
        },
        response: { selectedIndex: 0 },
      }).catch(() => {});
    }

    // A certificate that cannot be made now can be claimed later, so it never loses the lesson.
    const certificate = tally.finished && tally.enrollment
      ? await issueCertificate({ companyId, courseId, userId: user.id, studentId: tally.enrollment.studentId, enrollmentId: tally.enrollment.id }).then((r) => r.certificate, () => null)
      : null;

    return formatResponse(
      true,
      { progress, overallProgress: tally.overallProgress, completedLessons: tally.completedLessons, totalLessons: tally.totalLessons, unpassedQuizzes: tally.missingQuizzes, certificate },
      tally.missingQuizzes.length ? `All lessons done. Pass ${tally.missingQuizzes.join(", ")} to finish the course.` : "Lesson progress recorded",
      200,
    );
  }),
);
