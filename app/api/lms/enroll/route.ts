import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsedBody = await parseJsonBody(request, payloadSchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const { courseId } = body;

  if (!companyId || !courseId) {
    return formatResponse(false, null, "companyId and courseId are required", 400);
  }

  try {
    await assertEducationModel(
      companyId,
      ["ONLINE_COURSES", "TRAINING_INSTITUTE", "HYBRID"],
      "Course enrolment"
    );
  } catch (err: any) {
    if (err instanceof EducationModelError) {
      const modelErrorMsg = err.message || "Education model restriction";
      return formatResponse(false, null, modelErrorMsg, err.statusCode);
    }
    throw err;
  }

  const course = await prisma.course.findFirst({
    where: { id: courseId, companyId },
    select: { id: true, title: true, status: true, price: true },
  });

  if (!course) {
    return formatResponse(false, null, "Course not found for this academy", 404);
  }

  const userRole = (auth.user.role || "").toUpperCase();
  const isStaff = ["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TUTOR", "LECTURER"].includes(userRole);
  if (course.status !== "PUBLISHED" && !isStaff) {
    return formatResponse(false, null, "This course is not currently open for enrolment", 403);
  }

  if ((course.price ?? 0) > 0 && !isStaff) {
    return formatResponse(
      false,
      { requiresPayment: true, price: course.price },
      "Paid course requires checkout completion before enrolment",
      402
    );
  }

  const userId = auth.user.id;

  const existing = await prisma.courseEnrollment.findFirst({
    where: { companyId, courseId, userId },
  });

  if (existing) {
    return formatResponse(true, existing, "Already enrolled in this course", 200);
  }

  const enrollment = await prisma.courseEnrollment.create({
    data: {
      companyId,
      courseId,
      userId,
      status: "ENROLLED",
      progress: 0,
      lessonsCompleted: 0,
    },
  });

  return formatResponse(true, enrollment, "Enrolled in course successfully", 201);
});
