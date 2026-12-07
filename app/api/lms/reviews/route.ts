import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (request: Request, context: any) => {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId");
  const courseId = searchParams.get("courseId");

  if (!companyId || !courseId) {
    return formatResponse(false, null, "companyId and courseId are required", 400);
  }

  const rows = await prisma.aIAgentTask.findMany({
    where: { companyId, taskType: "LMS_COURSE_REVIEW" },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const reviews = rows
    .filter((r: any) => (r.output || r.result)?.courseId === courseId)
    .map((r: any) => {
      const payload = r.output || r.result || {};
      return {
        id: r.id,
        rating: payload.rating ?? 5,
        comment: payload.comment || "",
        reviewerName: payload.reviewerName || "Learner",
        createdAt: r.createdAt,
      };
    });

  return formatResponse(true, reviews, "Course reviews fetched", 200);
});

export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = { success: Boolean(context?.user?.id), user: context?.user as any, error: "Unauthorized" };
  if (!auth.success || !auth.user?.id) return formatResponse(false, null, "Authentication required", 401);
  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const requestedCompanyId = context.companyId || context.user?.companyId || body.companyId;
  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;
  const { courseId, rating, comment } = body;

  if (!courseId || !rating) {
    return formatResponse(false, null, "courseId and rating are required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Course reviews"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  const enrollment = await prisma.courseEnrollment.findFirst({
    where: { companyId, courseId, userId: auth.user.id },
  });

  if (!enrollment) {
    return formatResponse(
      false,
      null,
      "Only enrolled learners can submit a course review.",
      403
    );
  }

  const cleanRating = Math.min(5, Math.max(1, Math.round(Number(rating))));

  const lmsAgent = await prisma.aIAgent.upsert({
    where: {
      companyId_agentKey: {
        companyId,
        agentKey: "LMS_OPERATIONS_ASSISTANT",
      },
    },
    update: {},
    create: {
      companyId,
      agentKey: "LMS_OPERATIONS_ASSISTANT",
      name: "LMS Operations Assistant",
      description: "Tracks LMS reviews, live sessions, and learning paths.",
    },
    select: { id: true },
  });

  const created = await prisma.aIAgentTask.create({
    data: {
      agentId: lmsAgent.id,
      companyId,
      userId: auth.user.id,
      taskType: "LMS_COURSE_REVIEW",
      title: `Course review (${cleanRating}/5)`,
      status: "COMPLETED",
      output: {
        courseId,
        rating: cleanRating,
        comment: (comment || "").trim(),
        reviewerName: auth.user.name || "Verified Learner",
      },
    },
  });

  // Update Course.rating average
  const allRows = await prisma.aIAgentTask.findMany({
    where: { companyId, taskType: "LMS_COURSE_REVIEW" },
    select: { output: true },
  });
  const courseRatings = allRows
    .filter((r: any) => r.output?.courseId === courseId && typeof r.output?.rating === "number")
    .map((r: any) => Number(r.output.rating));

  if (courseRatings.length > 0) {
    const avg = Number((courseRatings.reduce((a, b) => a + b, 0) / courseRatings.length).toFixed(2));
    await prisma.course.update({
      where: { id: courseId },
      data: { rating: avg },
    });
  }

  return formatResponse(true, created, "Review submitted", 201);
});
