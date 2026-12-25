import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { courseAccess, isActiveEnrolment } from "@/lib/lms/access";
import { answer } from "@/lib/lms/http";

/** Whether the signed-in person already has a course, so its page can say "continue" instead of "enrol". */
export const GET = withApiHandler(async (request: Request, context: any) =>
  answer(async () => {
    const access = await courseAccess(context.user, new URL(request.url).searchParams.get("courseId"));
    return formatResponse(true, { enrolled: isActiveEnrolment(access.enrollment?.status), progress: access.enrollment?.progress ?? 0 }, null, 200);
  }),
);
