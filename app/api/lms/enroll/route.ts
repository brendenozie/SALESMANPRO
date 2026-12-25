import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { assertEducationModel, EducationModelError } from "@/lib/education/educationModelGuard";
import { findEnrolment, isActiveEnrolment, isOnSale, staffAccess } from "@/lib/lms/access";
import { announceEnrolment } from "@/lib/lms/notifications";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { evaluateCheckoutBenefits } from "@/lib/benefits/pricingEngine";
import { reserveCheckoutBenefits } from "@/lib/benefits/reservationService";
import { activateBenefitEntitlement } from "@/lib/benefits/entitlementService";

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
    const { courseId, promoCode, couponCode, awardId, awardCode, programmeId } = body;
    const effectiveCoupon = couponCode || promoCode || undefined;

    if (!isValidObjectId(courseId)) {
      return formatResponse(false, null, "Valid courseId is required", 400);
    }
    // The academy is the course's own. A learner may belong to any other business, or to none.
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, title: true, status: true, price: true, companyId: true },
    });
    if (!course) {
      return formatResponse(false, null, "Course not found for this academy", 404);
    }
    const companyId = course.companyId;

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

    // Staff of this academy only. An admin of another business pays like everyone else.
    const isStaff = Boolean(await staffAccess(user, companyId));
    if (!isOnSale(course.status) && !isStaff) {
      return formatResponse(false, null, "This course is not currently open for enrolment", 403);
    }

    const userId = user.id;

    const existing = await findEnrolment(userId, courseId);

    if (existing && isActiveEnrolment(existing.status)) {
      return formatResponse(true, existing, "Already enrolled in this course", 200);
    }

    const coursePrice = Number(course.price ?? 0);

    // Server-authoritative Unified Benefits evaluation (scholarships, grants, coupons, automatic offers)
    const breakdown = await evaluateCheckoutBenefits({
      companyId,
      resourceType: "COURSE",
      resourceId: course.id,
      originalPrice: coursePrice,
      userId,
      beneficiaryEmail: user.email,
      couponCode: effectiveCoupon,
      awardId: awardId || undefined,
      awardCode: awardCode || undefined,
      programmeId: programmeId || undefined,
    });

    if (coursePrice > 0 && !isStaff && !breakdown.isZeroPayment) {
      const rejectedMsg =
        breakdown.rejectedBenefits.length > 0
          ? breakdown.rejectedBenefits[0].message
          : "Paid course requires checkout completion before enrolment";
      return formatResponse(
        false,
        {
          requiresPayment: true,
          breakdown,
          originalPrice: breakdown.originalPrice,
          discountedPrice: breakdown.finalPayableAmount,
          discountAmount: breakdown.totalBenefitValue,
          couponCode: effectiveCoupon || null,
        },
        breakdown.appliedBenefits.length > 0
          ? "Benefit applied — remaining co-payment balance requires checkout completion"
          : rejectedMsg,
        breakdown.rejectedBenefits.length > 0 && breakdown.appliedBenefits.length === 0 ? 400 : 402
      );
    }

    const idempotencyKey =
      request.headers.get("idempotency-key") ||
      `lms-enroll:${companyId}:${course.id}:${userId}:${effectiveCoupon || awardId || awardCode || "free"}${existing ? `:again-${existing.updatedAt?.getTime() || existing.id}` : ""}`;

    let reservationId: string | undefined;
    if (breakdown.appliedBenefits.length > 0 && !isStaff) {
      const reserved = await reserveCheckoutBenefits({
        idempotencyKey: `res:${idempotencyKey}`,
        companyId,
        resourceType: "COURSE",
        resourceId: course.id,
        originalPrice: coursePrice,
        userId,
        beneficiaryEmail: user.email,
        couponCode: effectiveCoupon,
        awardId: awardId || undefined,
        awardCode: awardCode || undefined,
        programmeId: programmeId || undefined,
      });
      reservationId = reserved.reservation?.id;
    }

    const primaryBenefit = breakdown.appliedBenefits[0];
    const grantSource = isStaff
      ? "ADMIN_GRANT"
      : primaryBenefit?.benefitType === "SCHOLARSHIP"
        ? "SCHOLARSHIP"
        : primaryBenefit?.benefitType === "GRANT"
          ? "GRANT"
          : primaryBenefit?.source === "COUPON" || primaryBenefit?.source === "LEGACY_PROMO"
            ? "COUPON"
            : coursePrice <= 0
              ? "FREE_ACCESS"
              : "PROMOTION";

    const { entitlement } = await activateBenefitEntitlement({
      idempotencyKey: `ent:${idempotencyKey}`,
      companyId,
      userId,
      beneficiaryEmail: user.email || "learner@salesmanpro.local",
      resourceType: "COURSE",
      resourceId: course.id,
      reservationId,
      programmeId: primaryBenefit?.programmeId || undefined,
      couponId: primaryBenefit?.source === "COUPON" ? primaryBenefit.id : undefined,
      awardId: primaryBenefit?.source === "AWARD" ? primaryBenefit.id : undefined,
      grantSource,
      originalPrice: breakdown.originalPrice,
      discountAmount: breakdown.promotionalDiscount + breakdown.couponDiscount,
      sponsoredAmount: breakdown.grantContribution,
      paidAmount: 0,
      currency: breakdown.currency,
      actorUserId: userId,
    });

    const enrollment = entitlement.enrollmentId
      ? await prisma.courseEnrollment.findUnique({ where: { id: entitlement.enrollmentId } })
      : await prisma.courseEnrollment.findFirst({ where: { companyId, courseId, userId } });

    if (enrollment) await announceEnrolment({ companyId, courseId, userId, enrollmentId: enrollment.id });

    return formatResponse(
      true,
      { enrollment, entitlement, breakdown },
      "Enrolled in course successfully",
      201
    );
  },
  { requireAuth: true }
);
