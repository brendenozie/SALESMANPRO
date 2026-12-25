import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { courseAccess, isActiveEnrolment, isOnSale, LMS_MANAGE, LMS_MODELS, LmsError, staffCourse } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import { notifyAcademy } from "@/lib/lms/notifications";
import { courseReviews, refreshCourseRating } from "@/lib/lms/reviews";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({ courseId: z.string(), rating: z.coerce.number().min(1).max(5), comment: z.string().max(2000).optional().nullable() }).passthrough();

/** Public: reviews are shown beside a course that is on sale. */
export const GET = withApiHandler(async (request: Request) =>
  answer(async () => {
    const courseId = new URL(request.url).searchParams.get("courseId");
    const course = isValidObjectId(courseId) ? await prisma.course.findUnique({ where: { id: courseId! }, select: { companyId: true, status: true } }) : null;
    if (!course || !isOnSale(course.status)) return formatResponse(true, [], "No reviews", 200);
    const reviews = await courseReviews(course.companyId, courseId!);
    return formatResponse(true, reviews.slice(0, 50).map(({ userId: _private, courseId: _c, ...r }) => r), "Course reviews fetched", 200);
  }),
  // The route policy file asks for a sign-in on this address, which its other methods need.
  { requireAuth: false, routeAccess: { skipPolicyCheck: true } },
);

export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsed = await parseJsonBody(request, payloadSchema);
    if (!parsed.success) return parsed.response;
    const { courseId, rating, comment } = parsed.data;
    const { course, enrollment } = await courseAccess(context.user, courseId);
    await assertEducationModel(course.companyId, [...LMS_MODELS], "Course reviews");
    if (!isActiveEnrolment(enrollment?.status)) throw new LmsError("Only enrolled learners can submit a course review.", 403);

    const agent = await prisma.aIAgent.upsert({
      where: { companyId_agentKey: { companyId: course.companyId, agentKey: "LMS_OPERATIONS_ASSISTANT" } },
      update: {},
      create: { companyId: course.companyId, agentKey: "LMS_OPERATIONS_ASSISTANT", name: "LMS Operations Assistant", description: "Tracks LMS reviews, live sessions, and learning paths." },
      select: { id: true },
    });
    const person = await prisma.user.findUnique({ where: { id: context.user.id }, select: { name: true } });
    const cleanRating = Math.round(rating);
    const data = {
      title: `Course review (${cleanRating}/5)`,
      output: { courseId, rating: cleanRating, comment: (comment || "").trim(), reviewerName: person?.name || "Verified Learner" },
    };
    const mine = (await courseReviews(course.companyId, courseId)).find((r) => r.userId === context.user.id);
    const saved = mine
      ? await prisma.aIAgentTask.update({ where: { id: mine.id }, data })
      : await prisma.aIAgentTask.create({ data: { agentId: agent.id, companyId: course.companyId, userId: context.user.id, taskType: "LMS_COURSE_REVIEW", status: "COMPLETED", ...data } });
    await refreshCourseRating(course.companyId, courseId);
    if (!mine) await notifyAcademy({ companyId: course.companyId, courseId, page: "reviews", key: `lms-review-left:${saved.id}`, title: `${cleanRating}/5 for ${course.title}`, message: data.output.comment || `${data.output.reviewerName} rated "${course.title}".` });
    return formatResponse(true, { id: saved.id, rating: cleanRating, updated: Boolean(mine) }, mine ? "Review updated" : "Review submitted", mine ? 200 : 201);
  }),
);

/** The academy removes a review, for example an abusive one. */
export const DELETE = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const id = new URL(request.url).searchParams.get("id");
    const row = isValidObjectId(id) ? await prisma.aIAgentTask.findFirst({ where: { id: id!, companyId: context.companyId, taskType: "LMS_COURSE_REVIEW" }, select: { id: true, output: true } }) : null;
    if (!row) throw new LmsError("Review not found", 404);
    const course = await staffCourse(context.authContext, context.companyId, (row.output as any)?.courseId);
    await prisma.aIAgentTask.delete({ where: { id: row.id } });
    await refreshCourseRating(context.companyId, course.id);
    return formatResponse(true, { id: row.id }, "Review removed", 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_MANAGE },
);
