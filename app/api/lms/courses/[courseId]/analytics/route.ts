import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel } from "@/lib/education/educationModelGuard";
import { getCourseAnalytics } from "@/lib/lms/lmsService";
import { LMS_MODELS, LMS_VIEW, LmsError, staffCourse } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";

export const GET = withApiHandler(async (_request: Request, context: any) =>
  answer(async () => {
    await assertEducationModel(context.companyId, [...LMS_MODELS], "Course analytics");
    const course = await staffCourse(context.authContext, context.companyId, context.params.courseId);
    const analytics = await getCourseAnalytics(context.companyId, course.id);
    if (!analytics) throw new LmsError("Course not found", 404);
    return formatResponse(true, analytics, "Course analytics retrieved", 200);
  }),
  { requireAuth: true, requireTenant: true, requiredPermissions: LMS_VIEW },
);
