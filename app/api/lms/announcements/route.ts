import { randomUUID } from "crypto";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { ACTIVE_ENROLMENT, LMS_MANAGE, LMS_MODELS, LmsError, staffCourse } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { notifyLearners } from "@/lib/lms/notifications";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const schema = z.object({ companyId: z.string(), courseId: z.string(), title: z.string().trim().min(1).max(150), message: z.string().trim().min(1).max(1000) });

/** Sends a course update to everyone enrolled in it, in the app and by email. */
export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsed = await parseJsonBody(request, schema);
    if (!parsed.success) return parsed.response;
    const { courseId, title, message } = parsed.data;
    await assertEducationModel(context.companyId, [...LMS_MODELS], "Course announcements");
    const course = await staffCourse(context.authContext, context.companyId, courseId);
    const learners = await prisma.courseEnrollment.findMany({ where: { courseId: course.id, status: { in: [...ACTIVE_ENROLMENT] }, userId: { not: null } }, select: { userId: true }, take: 5000 });
    if (learners.length === 0) throw new LmsError("Nobody is enrolled in this course yet.", 400);
    const sent = await notifyLearners({ companyId: context.companyId, courseId: course.id, userIds: learners.map((l) => l.userId), title: `${course.title}: ${title}`, message, key: `lms-announcement:${randomUUID()}` });
    return formatResponse(true, { recipients: sent }, `Sent to ${sent} learner${sent === 1 ? "" : "s"}`, 201);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE },
);
