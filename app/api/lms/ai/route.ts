import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { isInstructorOnly, LMS_MANAGE, LMS_MODELS, LmsError, requireCourseAccess, staffAccess } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";
import {
  askOnlineLearnerTutor,
  generateInstructorCourseOutline,
  getAcademyAdminQualitySummary,
} from "@/lib/lms/onlineCoursesAIService";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();

export const POST = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const parsedBody = await parseJsonBody(request, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { action, courseId, lessonId, question, topic, targetAudience, moduleCount, companyId: requested } = parsedBody.data as any;
    const user = context.user;
    const userRole = String(user.role || "STUDENT").toUpperCase();

    // The tutor quotes lessons and spends the academy's AI credit, so it answers only people who may read the course.
    if (action === "LEARNER_ASK") {
      const text = String(question || "").trim().slice(0, 2000);
      if (!courseId || !text) throw new LmsError("courseId and question are required", 400);
      const { course } = await requireCourseAccess(user, courseId);
      await assertEducationModel(course.companyId, [...LMS_MODELS], "Online Courses AI");
      const res = await askOnlineLearnerTutor({ companyId: course.companyId, userId: user.id, userRole, courseId, lessonId, question: text });
      return formatResponse(true, res, "AI tutor response generated", 200);
    }

    if (action !== "INSTRUCTOR_OUTLINE" && action !== "ADMIN_QUALITY_SUMMARY") throw new LmsError("Unsupported AI action", 400);
    const companyId = requested || user.companyId;
    const auth = isValidObjectId(companyId) ? await staffAccess(user, companyId, LMS_MANAGE) : null;
    if (!auth) throw new LmsError("Forbidden: Instructor or Admin role required", 403);
    await assertEducationModel(companyId, [...LMS_MODELS], "Online Courses AI");

    if (action === "INSTRUCTOR_OUTLINE") {
      if (!String(topic || "").trim()) throw new LmsError("topic is required", 400);
      const res = await generateInstructorCourseOutline({ companyId, userId: user.id, userRole, topic: String(topic).trim(), targetAudience, moduleCount });
      return formatResponse(true, res, "Draft course outline generated", 200);
    }
    if (isInstructorOnly(auth)) throw new LmsError("Forbidden: Academy Admin role required", 403);
    const res = await getAcademyAdminQualitySummary({ companyId, userId: user.id, userRole });
    return formatResponse(true, res, "Academy quality summary generated", 200);
  }),
);
