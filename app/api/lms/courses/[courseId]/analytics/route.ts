import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import { getCourseAnalytics } from "@/lib/lms/lmsService";

export const GET = withApiHandler(
  async (request: Request, context: { params: Promise<{ courseId: string }> | { courseId: string } }) => {
    const auth = await verifyAuth(request);
    if (!auth.success || !auth.user?.id) {
      return formatResponse(false, null, auth.error || "Unauthorized", 401);
    }

    const userRole = (auth.user.role || "").toUpperCase();
    if (!["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TEACHER", "TUTOR", "LECTURER"].includes(userRole)) {
      return formatResponse(false, null, "Forbidden: Instructor or Admin role required", 403);
    }

    const { courseId } = await Promise.resolve(context.params);
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");

    if (!companyId || !courseId) {
      return formatResponse(false, null, "companyId and courseId are required", 400);
    }

    try {
      await assertEducationModel(
        companyId,
        ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
        "Course analytics"
      );
    } catch (err: any) {
      if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
      throw err;
    }

    const analytics = await getCourseAnalytics(companyId, courseId);
    if (!analytics) {
      return formatResponse(false, null, "Course not found", 404);
    }

    return formatResponse(true, analytics, "Course analytics retrieved", 200);
  }
);
