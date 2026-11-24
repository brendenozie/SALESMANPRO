/**
 * app/api/lms/checkout/route.ts
 *
 * Real server-authoritative Course & Class Co-Payment / Full-Scholarship Checkout.
 * - Resolves authoritative Course price from DB (never trusts client totals).
 * - Evaluates & reserves scholarships, grants, coupons, and offers via Unified Benefits Engine.
 * - Zero-payment (100% funded / free): activates BenefitEntitlement + CourseEnrollment immediately.
 * - Co-payment (> 0): creates CustomerOrder + attaches BenefitReservation + initiates M-Pesa / Paystack.
 *   On verified payment webhook, syncAuthoritativePayment commits the reservation and unlocks CourseEnrollment.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { evaluateCheckoutBenefits } from "@/lib/benefits/pricingEngine";
import { attachReservationToOrder, reserveCheckoutBenefits } from "@/lib/benefits/reservationService";
import { activateBenefitEntitlement } from "@/lib/benefits/entitlementService";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { isObjectId } from "@/lib/benefits/types";

const checkoutSchema = z.object({
  courseId: z.string().min(1),
  companyId: z.string().optional().nullable(),
  paymentOption: z.enum(["mpesa", "paystack", "benefit_grant"]).default("mpesa"),
  phone: z.string().max(30).optional().nullable(),
  couponCode: z.string().max(64).optional().nullable(),
  awardCode: z.string().max(64).optional().nullable(),
  awardId: z.string().optional().nullable(),
  callbackOrigin: z.string().optional().nullable(),
});

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const user = context?.user;
    if (!user?.id) {
      return formatResponse(false, null, "Authentication required for course checkout", 401);
    }

    const parsed = await parseJsonBody(request, checkoutSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    if (!isObjectId(data.courseId)) {
      return formatResponse(false, null, "Valid courseId is required", 400);
    }

    const course = await prisma.course.findUnique({
      where: { id: data.courseId },
      select: { id: true, title: true, price: true, status: true, companyId: true },
    });
    if (!course) {
      return formatResponse(false, null, "Course not found", 404);
    }
    if (course.status !== "PUBLISHED") {
      return formatResponse(false, null, "Course is not currently open for enrollment", 403);
    }

    const existingEnrollment = await prisma.courseEnrollment.findFirst({
      where: { companyId: course.companyId, courseId: course.id, userId: user.id },
    });
    if (existingEnrollment && ["ENROLLED", "IN_PROGRESS", "COMPLETED"].includes(existingEnrollment.status)) {
      return formatResponse(true, { completed: true, enrollment: existingEnrollment }, "Already enrolled", 200);
    }

    const coursePrice = Math.max(0, Number(course.price ?? 0));
    const breakdown = await evaluateCheckoutBenefits({
      companyId: course.companyId,
      resourceType: "COURSE",
      resourceId: course.id,
      originalPrice: coursePrice,
      userId: user.id,
      beneficiaryEmail: user.email,
      couponCode: data.couponCode || undefined,
      awardCode: data.awardCode || undefined,
      awardId: data.awardId || undefined,
    });

    const idempotencyKey =
      request.headers.get("idempotency-key") ||
      `lms-chk:${course.id}:${user.id}:${data.couponCode || data.awardCode || "std"}:${Math.floor(Date.now() / 60000)}`;

    let reservationId: string | undefined;
    if (breakdown.appliedBenefits.length > 0) {
      const reserved = await reserveCheckoutBenefits({
        idempotencyKey: `res:${idempotencyKey}`,
        companyId: course.companyId,
        resourceType: "COURSE",
        resourceId: course.id,
        originalPrice: coursePrice,
        userId: user.id,
        beneficiaryEmail: user.email,
        couponCode: data.couponCode || undefined,
        awardCode: data.awardCode || undefined,
        awardId: data.awardId || undefined,
      });
      reservationId = reserved.reservation?.id;
    }

    // Zero-payment completion (free course, 100% scholarship, or 100% coupon)
    if (breakdown.isZeroPayment) {
      const primary = breakdown.appliedBenefits[0];
      const grantSource =
        primary?.benefitType === "SCHOLARSHIP"
          ? "SCHOLARSHIP"
          : primary?.benefitType === "GRANT"
            ? "GRANT"
            : primary?.source === "COUPON" || primary?.source === "LEGACY_PROMO"
              ? "COUPON"
              : coursePrice <= 0
                ? "FREE_ACCESS"
                : "PROMOTION";

      const { entitlement } = await activateBenefitEntitlement({
        idempotencyKey: `ent:${idempotencyKey}`,
        companyId: course.companyId,
        userId: user.id,
        beneficiaryEmail: user.email || "learner@salesmanpro.local",
        resourceType: "COURSE",
        resourceId: course.id,
        reservationId,
        programmeId: primary?.programmeId || undefined,
        couponId: primary?.source === "COUPON" ? primary.id : undefined,
        awardId: primary?.source === "AWARD" ? primary.id : undefined,
        grantSource,
        originalPrice: breakdown.originalPrice,
        discountAmount: breakdown.promotionalDiscount + breakdown.couponDiscount,
        sponsoredAmount: breakdown.grantContribution,
        paidAmount: 0,
        currency: breakdown.currency,
        actorUserId: user.id,
      });

      return formatResponse(
        true,
        { completed: true, entitlement, breakdown },
        "Course enrollment activated",
        201
      );
    }

    // Co-payment / Paid course: create authoritative CustomerOrder & initiate M-Pesa / Paystack
    if (data.paymentOption === "mpesa" && !data.phone) {
      return formatResponse(false, { breakdown }, "M-Pesa phone number is required", 400);
    }

    const trackingNumber = `CRS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const order = await prisma.customerOrder.create({
      data: {
        companyId: course.companyId,
        name: user.name || user.email || "Learner",
        email: user.email || "learner@salesmanpro.local",
        phone: data.phone || undefined,
        mpesaPhone: data.phone || undefined,
        paymentOption: data.paymentOption,
        paymentMethod: data.paymentOption === "mpesa" ? "MPESA" : "PAYSTACK",
        paymentStatus: "PENDING",
        status: "PENDING",
        orderSource: "WEBSITE",
        channel: "WEBSITE",
        trackingNumber,
        promoCode: data.couponCode || undefined,
        totalPrice: breakdown.originalPrice,
        totalDiscount: breakdown.totalBenefitValue,
        totalTax: breakdown.taxAmount,
        totalShipping: 0,
        totalFinalPrice: breakdown.finalPayableAmount,
        idempotencyKey,
        channelMetadata: {
          courseId: course.id,
          courseTitle: course.title,
          userId: user.id,
          email: user.email,
          benefitReservationId: reservationId || null,
          benefitBreakdown: breakdown,
        } as any,
        items: {
          create: [
            {
              productId: course.id,
              quantity: 1,
              price: breakdown.originalPrice,
              totalPrice: breakdown.finalPayableAmount,
              discount: breakdown.totalBenefitValue,
              tax: breakdown.taxAmount,
            },
          ],
        },
      },
      include: { items: true },
    });

    if (reservationId) {
      await attachReservationToOrder(reservationId, order.id);
    }

    const paymentResult = await processOrderPayment({
      order,
      paymentOption: data.paymentOption,
      companyId: course.companyId,
      paymentData: {
        mpesaPhone: data.phone || undefined,
        email: user.email || undefined,
        initialUrl: data.callbackOrigin || undefined,
      },
    });

    return formatResponse(
      true,
      {
        completed: paymentResult?.status === "COMPLETED",
        order: {
          id: order.id,
          trackingNumber: order.trackingNumber,
          totalFinalPrice: order.totalFinalPrice,
        },
        payment: paymentResult,
        authorizationUrl: (paymentResult as any)?.authorizationUrl || null,
        breakdown,
      },
      paymentResult?.message || "Payment initiated — complete payment to unlock course access",
      200
    );
  },
  { requireAuth: true, requireTenant: false }
);
