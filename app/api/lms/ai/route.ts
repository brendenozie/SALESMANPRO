import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import {
  askOnlineLearnerTutor,
  generateInstructorCourseOutline,
  getAcademyAdminQualitySummary,
} from "@/lib/lms/onlineCoursesAIService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const requestedCompanyId = context.companyId || context.user?.companyId || body.companyId;
  const {
    action, courseId, lessonId, question, topic, targetAudience, moduleCount } = body;

  const scope = await resolveAuthorizedCompany(auth.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  if (!action) {
    return formatResponse(false, null, "action is required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Online Courses AI"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  const userRole = (auth.user.role || "STUDENT").toUpperCase();

  if (action === "LEARNER_ASK") {
    if (!courseId || !question?.trim()) {
      return formatResponse(false, null, "courseId and question are required", 400);
    }
    const res = await askOnlineLearnerTutor({
      companyId,
      userId: auth.user.id,
      userRole,
      courseId,
      lessonId,
      question: question.trim(),
    });
    return formatResponse(true, res, "AI tutor response generated", 200);
  }

  if (action === "INSTRUCTOR_OUTLINE") {
    if (!["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER"].includes(userRole)) {
      return formatResponse(false, null, "Forbidden: Instructor or Admin role required", 403);
    }
    if (!topic?.trim()) {
      return formatResponse(false, null, "topic is required", 400);
    }
    const res = await generateInstructorCourseOutline({
      companyId,
      userId: auth.user.id,
      userRole,
      topic: topic.trim(),
      targetAudience,
      moduleCount,
    });
    return formatResponse(true, res, "Draft course outline generated", 200);
  }

  if (action === "ADMIN_QUALITY_SUMMARY") {
    if (!["SUPER_ADMIN", "ADMIN"].includes(userRole)) {
      return formatResponse(false, null, "Forbidden: Academy Admin role required", 403);
    }
    const res = await getAcademyAdminQualitySummary({
      companyId,
      userId: auth.user.id,
      userRole,
    });
    return formatResponse(true, res, "Academy quality summary generated", 200);
  }

  return formatResponse(false, null, "Unsupported AI action", 400);
});
