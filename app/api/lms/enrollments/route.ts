import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { findEnrolment, isActiveEnrolment, LMS_MANAGE, LMS_MODELS, LMS_VIEW, LmsError, staffCourse } from "@/lib/lms/access";
import { listEnrolments } from "@/lib/lms/enrolmentList";
import { answer } from "@/lib/lms/http";
import { announceEnrolment, notifyLearners } from "@/lib/lms/notifications";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
const STATUSES = ["ENROLLED", "IN_PROGRESS", "COMPLETED", "DROPPED"] as const;

/** The enrolment, if it is on a course this person works on. */
async function ownEnrolment(context: any, id: unknown) {
  const row = isValidObjectId(id as string)
    ? await prisma.courseEnrollment.findFirst({ where: { id: String(id), course: { is: { companyId: context.companyId } } }, include: { course: { select: { id: true, title: true } }, student: { select: { userId: true } } } })
    : null;
  if (!row) throw new LmsError("Enrollment not found", 404);
  await staffCourse(context.authContext, context.companyId, row.courseId);
  const consumer = !row.userId && !row.student?.userId && row.consumerId ? await prisma.consumer.findUnique({ where: { id: row.consumerId }, select: { userId: true } }) : null;
  return { ...row, learnerId: row.userId || row.student?.userId || consumer?.userId || null };
}

/** A granted benefit also opens the course, so it has to end together with the enrolment. */
const endGrants = (enrolment: { id: string; courseId: string; learnerId: string | null }, reason: string) =>
  prisma.benefitEntitlement.updateMany({
    where: { resourceId: enrolment.courseId, resourceType: { in: ["COURSE", "CLASS"] }, status: { in: ["ACTIVE", "COMPLETED"] }, OR: [{ enrollmentId: enrolment.id }, ...(enrolment.learnerId ? [{ userId: enrolment.learnerId }] : [])] },
    data: { status: "REVOKED", revokedAt: new Date(), revokedReason: reason },
  });

export const GET = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const { searchParams } = new URL(request.url);
    await assertEducationModel(context.companyId, [...LMS_MODELS], "Enrolments console");
    const courseId = searchParams.get("courseId");
    const status = searchParams.get("status") as any;
    const rows = await listEnrolments(context.companyId, context.authContext, {
      ...(isValidObjectId(courseId) ? { courseId: courseId! } : {}),
      ...(STATUSES.includes(status) ? { status } : {}),
    });
    return formatResponse(true, rows, "Enrolments retrieved", 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_VIEW },
);

export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsedBody = await parseJsonBody(request, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { courseId, email } = parsedBody.data as any;
    const companyId = context.companyId;
    await assertEducationModel(companyId, [...LMS_MODELS], "Manual enrolment");
    if (typeof email !== "string" || !email.trim()) throw new LmsError("Valid courseId and learner email are required", 400);
    const course = await staffCourse(context.authContext, companyId, courseId);
    const cleanEmail = email.trim().toLowerCase();
    const learner = await prisma.user.findFirst({ where: { email: { equals: cleanEmail, mode: "insensitive" } }, select: { id: true } });
    if (!learner) throw new LmsError(`Nobody has registered with ${cleanEmail} yet. Ask them to create an account on your website first.`, 404);

    const existing = await findEnrolment(learner.id, course.id);
    if (existing && isActiveEnrolment(existing.status)) return formatResponse(true, existing, "This learner is already enrolled", 200);
    const enrolment = existing
      ? await prisma.courseEnrollment.update({ where: { id: existing.id }, data: { status: "ENROLLED", userId: learner.id } })
      : await prisma.courseEnrollment.create({ data: { companyId, courseId: course.id, userId: learner.id, status: "ENROLLED" } });
    await announceEnrolment({ companyId, courseId: course.id, userId: learner.id, enrollmentId: enrolment.id, reason: existing ? `back-${enrolment.updatedAt?.getTime()}` : undefined });
    return formatResponse(true, enrolment, existing ? "Learner enrolment reactivated" : "Learner enrolled successfully", existing ? 200 : 201);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE },
);

export const PATCH = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsedBody = await parseJsonBody(request, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { id, status, resetProgress, nudge } = parsedBody.data as any;
    const existing = await ownEnrolment(context, id);

    if (nudge) {
      if (!existing.learnerId) throw new LmsError("This learner has no account to write to.", 409);
      await notifyLearners({
        companyId: context.companyId, courseId: existing.courseId, userIds: [existing.learnerId], key: `lms-reminder:${existing.id}:${new Date().toISOString().slice(0, 13)}`,
        title: `Continue learning: ${existing.course.title}`, message: `You are at ${existing.progress}% in "${existing.course.title}". Your next lesson is waiting.`,
      });
      return formatResponse(true, { nudged: true }, "Reminder sent", 200);
    }

    let data: any;
    if (resetProgress) {
      // The finished lessons too, or the next one would bring the old percentage back.
      if (existing.learnerId) await prisma.userProgress.deleteMany({ where: { userId: existing.learnerId, lesson: { is: { module: { is: { courseId: existing.courseId } } } } } });
      data = { progress: 0, lessonsCompleted: 0, status: "ENROLLED" };
    } else if (STATUSES.includes(status)) {
      data = { status, ...(status === "COMPLETED" ? { progress: 100 } : {}) };
      if (status === "DROPPED") await endGrants(existing, "Withdrawn by the academy");
    } else {
      throw new LmsError("Choose a status.", 400);
    }
    const updated = await prisma.courseEnrollment.update({ where: { id: existing.id }, data });
    return formatResponse(true, updated, "Enrollment updated", 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE },
);

export const DELETE = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const existing = await ownEnrolment(context, new URL(request.url).searchParams.get("id"));
    await endGrants(existing, "Un-enrolled by the academy");
    // A paid enrolment stays on record as withdrawn, so the sale can still be explained.
    if (existing.orderId) await prisma.courseEnrollment.update({ where: { id: existing.id }, data: { status: "DROPPED" } });
    else await prisma.courseEnrollment.delete({ where: { id: existing.id } });
    return formatResponse(true, { id: existing.id, kept: Boolean(existing.orderId) }, "Learner un-enrolled", 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE },
);
