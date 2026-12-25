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
import { attachReservationToOrder, releaseOrRefundBenefitReservation, reserveCheckoutBenefits } from "@/lib/benefits/reservationService";
import { activateBenefitEntitlement } from "@/lib/benefits/entitlementService";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { isObjectId } from "@/lib/benefits/types";
import { randomBytes } from "crypto";
import { verifyAuth } from "@/lib/verifyAuth";
import { returnUrl } from "@/lib/travel/customerAccess";
import { ACTIVE_ENROLMENT, findEnrolment, isActiveEnrolment, isOnSale, usesLms } from "@/lib/lms/access";
import { announceEnrolment } from "@/lib/lms/notifications";

/** A prompt sent this recently is still on the learner's phone, so asking again must not send a second one. */
const PROMPT_OPEN_MS = 90_000;

const checkoutSchema = z.object({
  courseId: z.string().min(1),
  bumpCourseIds: z.array(z.string()).max(5).optional(),
  companyId: z.string().optional().nullable(),
  paymentOption: z.enum(["mpesa", "paystack", "benefit_grant"]).default("mpesa"),
  phone: z.string().max(30).optional().nullable(),
  couponCode: z.string().max(64).optional().nullable(),
  awardCode: z.string().max(64).optional().nullable(),
  awardId: z.string().optional().nullable(),
  callbackOrigin: z.string().optional().nullable(),
});

export const GET = withApiHandler(
  async (request: Request) => {
    const { searchParams } = new URL(request.url);
    // The preview is public, but a signed-in learner sees the offers meant for them.
    const viewer = (await verifyAuth(request).catch(() => null))?.user;
    const courseId = searchParams.get("courseId");
    const couponCode = searchParams.get("couponCode") || undefined;
    const bumpIdsParam = searchParams.get("bumpCourseIds");
    const bumpCourseIds = bumpIdsParam ? bumpIdsParam.split(",").filter((id) => isObjectId(id)) : [];

    if (!courseId || !isObjectId(courseId)) {
      return formatResponse(false, null, "Valid courseId is required", 400);
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, title: true, price: true, status: true, companyId: true },
    });
    if (!course || !isOnSale(course.status)) {
      return formatResponse(false, null, "Published course not found", 404);
    }

    const [bumpCourses, recommendedCourses] = await Promise.all([
      bumpCourseIds.length > 0
        ? prisma.course.findMany({
            where: {
              companyId: course.companyId,
              status: "PUBLISHED",
              id: { in: bumpCourseIds, not: course.id },
            },
            select: { id: true, title: true, price: true, imageUrl: true },
          })
        : Promise.resolve([]),
      prisma.course.findMany({
        where: {
          companyId: course.companyId,
          status: "PUBLISHED",
          id: { not: course.id },
        },
        select: { id: true, title: true, price: true, imageUrl: true, rating: true },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
    ]);

    const bumpTotal = bumpCourses.reduce((s, c) => s + Math.max(0, Number(c.price ?? 0)), 0);
    const originalPrice = Math.max(0, Number(course.price ?? 0)) + bumpTotal;

    const breakdown = await evaluateCheckoutBenefits({
      companyId: course.companyId,
      resourceType: "COURSE",
      resourceId: course.id,
      originalPrice,
      userId: viewer?.id || undefined,
      beneficiaryEmail: viewer?.email || undefined,
      couponCode,
    });

    return formatResponse(
      true,
      {
        course: { id: course.id, title: course.title, price: Number(course.price ?? 0) },
        selectedBumps: bumpCourses,
        recommendedUpsells: recommendedCourses.map((c) => ({
          id: c.id,
          title: c.title,
          price: Number(c.price ?? 0),
          imageUrl: c.imageUrl || null,
          rating: c.rating || null,
        })),
        breakdown,
      },
      "Checkout preview calculated",
      200
    );
  },
  { requireAuth: false, requireTenant: false, routeAccess: { skipPolicyCheck: true } }
);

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
    if (!isOnSale(course.status)) {
      return formatResponse(false, null, "Course is not currently open for enrollment", 403);
    }

    const existingEnrollment = await findEnrolment(user.id, course.id);
    if (existingEnrollment && isActiveEnrolment(existingEnrollment.status)) {
      return formatResponse(true, { completed: true, enrollment: existingEnrollment }, "Already enrolled", 200);
    }

    const askedBumpIds = Array.from(new Set((data.bumpCourseIds || []).filter((id) => isObjectId(id) && id !== course.id)));
    const alreadyMine = askedBumpIds.length
      ? await prisma.courseEnrollment.findMany({ where: { userId: user.id, courseId: { in: askedBumpIds }, status: { in: [...ACTIVE_ENROLMENT] } }, select: { courseId: true } })
      : [];
    const validBumpIds = askedBumpIds.filter((id) => !alreadyMine.some((e) => e.courseId === id));
    const bumpCourses = validBumpIds.length
      ? await prisma.course.findMany({
          where: { companyId: course.companyId, status: "PUBLISHED", id: { in: validBumpIds } },
          select: { id: true, title: true, price: true },
        })
      : [];
    const bumpTotal = bumpCourses.reduce((s, c) => s + Math.max(0, Number(c.price ?? 0)), 0);
    const coursePrice = Math.max(0, Number(course.price ?? 0)) + bumpTotal;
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
      `lms-chk:${course.id}:${user.id}:${randomBytes(8).toString("hex")}`;

    const wanted = [course.id, ...bumpCourses.map((b) => b.id)].sort().join();
    if (!breakdown.isZeroPayment) {
      if (data.paymentOption === "mpesa" && !data.phone) {
        return formatResponse(false, { breakdown }, "M-Pesa phone number is required", 400);
      }
      const recent = await prisma.customerOrder.findMany({
        where: { companyId: course.companyId, paymentStatus: "INITIATED", paymentOption: data.paymentOption, email: user.email || undefined, createdAt: { gte: new Date(Date.now() - PROMPT_OPEN_MS) } },
        orderBy: { createdAt: "desc" },
        take: 10,
      });
      const open = recent.find((o) => {
        const meta = o.channelMetadata as any;
        return meta?.userId === user.id && [meta.courseId, ...(meta.bumpCourseIds || [])].sort().join() === wanted && o.totalFinalPrice === breakdown.finalPayableAmount;
      });
      if (open && data.paymentOption === "mpesa") {
        return formatResponse(true, { completed: false, order: { id: open.id, trackingNumber: open.trackingNumber, totalFinalPrice: open.totalFinalPrice }, authorizationUrl: null, breakdown }, "We already sent a prompt to your phone. Enter your M-Pesa PIN to finish.", 200);
      }
    }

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

      // Everything chosen was covered, so the added courses open too.
      for (const bump of bumpCourses) {
        await activateBenefitEntitlement({
          idempotencyKey: `ent:${idempotencyKey}:${bump.id}`,
          companyId: course.companyId, userId: user.id, beneficiaryEmail: user.email || "learner@salesmanpro.local",
          resourceType: "COURSE", resourceId: bump.id, grantSource,
          originalPrice: Number(bump.price ?? 0), discountAmount: Number(bump.price ?? 0), sponsoredAmount: 0, paidAmount: 0,
          currency: breakdown.currency, actorUserId: user.id,
        });
      }
      const opened = await prisma.courseEnrollment.findMany({ where: { userId: user.id, courseId: { in: [course.id, ...bumpCourses.map((b) => b.id)] } }, select: { id: true, courseId: true } });
      for (const e of opened) await announceEnrolment({ companyId: course.companyId, courseId: e.courseId, userId: user.id, enrollmentId: e.id });

      return formatResponse(
        true,
        { completed: true, entitlement, breakdown },
        "Course enrollment activated",
        201
      );
    }

    // Co-payment / Paid course: create authoritative CustomerOrder & initiate M-Pesa / Paystack
    // What each course cost in this order, so reports and instructor shares add up to what was paid.
    const priceOf = (price: number | null | undefined) => Math.max(0, Number(price ?? 0));
    const paidShare = (price: number | null | undefined) => (coursePrice > 0 ? Math.round((priceOf(price) / coursePrice) * breakdown.finalPayableAmount * 100) / 100 : 0);
    const bumpLines = bumpCourses.map((b) => ({ productId: b.id, quantity: 1, price: priceOf(b.price), totalPrice: paidShare(b.price), discount: Math.max(0, Math.round((priceOf(b.price) - paidShare(b.price)) * 100) / 100), tax: 0 }));
    const mainShare = Math.round((breakdown.finalPayableAmount - bumpLines.reduce((sum, l) => sum + l.totalPrice, 0)) * 100) / 100;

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
          bumpCourseIds: bumpCourses.map((b) => b.id),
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
              price: Number(course.price ?? 0),
              totalPrice: mainShare,
              discount: Math.max(0, Math.round((priceOf(course.price) - mainShare) * 100) / 100),
              tax: breakdown.taxAmount,
            },
            ...bumpLines,
          ],
        },
      },
      include: { items: true },
    });

    if (reservationId) {
      await attachReservationToOrder(reservationId, order.id);
    }

    const store = await prisma.company.findUnique({ where: { id: course.companyId }, select: { slug: true, domain: true } });
    let paymentResult: Awaited<ReturnType<typeof processOrderPayment>>;
    try {
      paymentResult = await processOrderPayment({
        order,
        paymentOption: data.paymentOption || "mpesa",
        companyId: course.companyId,
        email: user.email || "learner@salesmanpro.local",
        paymentData: {
          mpesaPhone: data.phone || undefined,
          email: user.email || undefined,
        },
        returnUrl: store && (await usesLms(course.companyId)) ? returnUrl(request, store, `/courses/checkout?courseId=${course.id}&orderId=${order.id}`) : undefined,
      });
      // The M-Pesa helper answers "sent" even when Safaricom refused the prompt; only a prompt with an id was sent.
      if (data.paymentOption === "mpesa" && !(paymentResult as any)?.checkoutRequestId) throw new Error("Safaricom did not accept the prompt");
    } catch (error: any) {
      // Nothing was charged. Free the coupon so the learner can use it on the next try.
      console.error("[lms/checkout] payment not started:", order.id, error?.message || error);
      await prisma.customerOrder.update({ where: { id: order.id }, data: { paymentStatus: "FAILED", deliveryStatus: "Payment could not be started" } });
      if (reservationId) await releaseOrRefundBenefitReservation({ reservationId, mode: "RELEASE", reason: "PAYMENT_NOT_STARTED", actorUserId: user.id }).catch(() => null);
      return formatResponse(false, { order: { id: order.id }, breakdown }, "The payment could not be started and nothing was charged. Please try again or choose another way to pay.", 502);
    }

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
