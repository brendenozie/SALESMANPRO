import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import {
  validateAndPricePromoCode,
  recordPromoCodeRedemption,
} from "@/lib/digital-products/offers-service";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const user = context?.user;
    if (!user?.id) {
      return formatResponse(false, null, "Authentication required to enroll", 401);
    }

    const parsedBody = await parseJsonBody(request, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const companyId = context.companyId || user?.companyId || body.companyId;
    const { courseId, promoCode } = body;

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

    const userRole = String(user.role || "").toUpperCase();
    const isStaff = ["SUPER_ADMIN", "ADMIN", "EDUCATOR", "TUTOR", "LECTURER"].includes(userRole);
    if (course.status !== "PUBLISHED" && !isStaff) {
      return formatResponse(false, null, "This course is not currently open for enrolment", 403);
    }

    let redeemedPromoId: string | null = null;
    const coursePrice = Number(course.price ?? 0);

    if (coursePrice > 0 && !isStaff) {
      if (promoCode) {
        const evalRes = await validateAndPricePromoCode({
          companyId,
          code: String(promoCode),
          subtotal: coursePrice,
          customerEmail: user.email,
          customerUserId: user.id,
          targetType: "COURSE",
          targetId: course.id,
        });
        if (!evalRes.valid) {
          return formatResponse(false, { code: evalRes.code }, evalRes.message, 400);
        }
        if (!evalRes.isFreeOrder) {
          return formatResponse(
            false,
            {
              requiresPayment: true,
              originalPrice: coursePrice,
              discountedPrice: evalRes.finalAmount,
              discountAmount: evalRes.discountAmount,
              promoCode: evalRes.code,
            },
            "Promo applied — remaining balance requires checkout completion",
            402
          );
        }
        redeemedPromoId = evalRes.promoId;
      } else {
        return formatResponse(
          false,
          { requiresPayment: true, price: coursePrice },
          "Paid course requires checkout completion before enrolment",
          402
        );
      }
    }

    const userId = user.id;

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

    if (redeemedPromoId) {
      await recordPromoCodeRedemption({
        promoId: redeemedPromoId,
        customerEmail: user.email,
        customerUserId: userId,
        targetType: "COURSE",
        targetId: course.id,
      }).catch(() => { });
    }

    return formatResponse(true, enrollment, "Enrolled in course successfully", 201);
  },
  { requireAuth: true }
);
