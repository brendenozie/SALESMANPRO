import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import {
  askOnlineLearnerTutor,
  generateInstructorCourseOutline,
  getAcademyAdminQualitySummary,
} from "@/lib/lms/onlineCoursesAIService";

export const POST = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const body = await request.json();
  const { companyId, action, courseId, lessonId, question, topic, targetAudience, moduleCount } = body;

  if (!companyId || !action) {
    return formatResponse(false, null, "companyId and action are required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Online Courses AI"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      return formatResponse(false, null, err.message, err.statusCode);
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
