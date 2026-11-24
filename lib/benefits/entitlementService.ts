/**
 * lib/benefits/entitlementService.ts
 *
 * Centralized Entitlement & Access Management Service.
 * Connects all benefit mechanisms (Grants, Scholarships, Coupons, Promotions,
 * Free Access, Sponsored Group Access, Paid Orders) to one authoritative,
 * auditable BenefitEntitlement ledger and delegates resource fulfillment to
 * existing SalesmanPro / Ghuba / LMS services.
 */

import prisma from "@/server/db/prismadb";
import {
  fulfillOrderAccessEntitlements,
  revokeOrderAccessEntitlements,
} from "@/lib/digital-products/unified-access-service";
import { recordBenefitAudit } from "./auditService";
import {
  commitBenefitReservation,
  releaseOrRefundBenefitReservation,
} from "./reservationService";
import {
  BenefitEntitlementStatusValue,
  BenefitResourceTypeValue,
  isObjectId,
  normalizeEmail,
  roundMoney,
} from "./types";

export interface ActivateEntitlementInput {
  idempotencyKey: string;
  companyId?: string | null;
  userId?: string | null;
  beneficiaryEmail: string;
  resourceType: BenefitResourceTypeValue;
  resourceId: string;
  orderId?: string | null;
  bookingId?: string | null;
  reservationId?: string | null;
  programmeId?: string | null;
  couponId?: string | null;
  awardId?: string | null;
  grantSource:
    | "PURCHASE"
    | "GRANT"
    | "SCHOLARSHIP"
    | "COUPON"
    | "PROMOTION"
    | "FREE_ACCESS"
    | "SPONSORED_GROUP"
    | "REFERRAL"
    | "ADMIN_GRANT";
  originalPrice: number;
  discountAmount: number;
  sponsoredAmount: number;
  paidAmount: number;
  currency?: string;
  expiresAt?: Date | null;
  actorUserId?: string | null;
  metadata?: Record<string, any> | null;
}

/**
 * Idempotently activates a BenefitEntitlement and provisions the underlying
 * resource access (CourseEnrollment, DownloadEntitlement, etc.) without
 * duplicating orders, enrollments, or ledger entries.
 */
export async function activateBenefitEntitlement(input: ActivateEntitlementInput) {
  const cleanKey = String(input.idempotencyKey || "").trim();
  if (!cleanKey) {
    throw new Error("idempotencyKey is required to activate a benefit entitlement.");
  }

  const existing = await prisma.benefitEntitlement.findUnique({
    where: { idempotencyKey: cleanKey },
  });
  if (existing && (existing.status === "ACTIVE" || existing.status === "COMPLETED")) {
    return { entitlement: existing, created: false };
  }

  // Commit reservation first if attached
  if (isObjectId(input.reservationId)) {
    await commitBenefitReservation({
      reservationId: input.reservationId,
      orderId: input.orderId,
      actorUserId: input.actorUserId,
    });
  }

  let enrollmentId: string | undefined;

  // Education entitlement activation (Course / Class)
  if (
    (input.resourceType === "COURSE" || input.resourceType === "CLASS") &&
    isObjectId(input.companyId) &&
    isObjectId(input.resourceId)
  ) {
    const course = await prisma.course.findFirst({
      where: { id: input.resourceId, companyId: input.companyId },
      select: { id: true, companyId: true },
    });

    if (course) {
      // Check seat capacity if linked to a BenefitProgramme with seatCapacity
      if (isObjectId(input.programmeId)) {
        const prog = await prisma.benefitProgramme.findUnique({
          where: { id: input.programmeId },
          select: { id: true, seatCapacity: true, seatsFilled: true },
        });
        if (prog?.seatCapacity && prog.seatsFilled >= prog.seatCapacity) {
          throw new Error("All sponsored seats for this course/class programme have been filled.");
        }
        if (prog?.seatCapacity) {
          const seatGuard = await prisma.benefitProgramme.updateMany({
            where: { id: prog.id, seatsFilled: { lt: prog.seatCapacity } },
            data: { seatsFilled: { increment: 1 } },
          });
          if (seatGuard.count === 0) {
            throw new Error("Seat capacity was just reached concurrently.");
          }
        }
      }

      // Prevent duplicate enrollment
      const existingEnrollment = await prisma.courseEnrollment.findFirst({
        where: {
          companyId: course.companyId,
          courseId: course.id,
          OR: [
            ...(isObjectId(input.userId) ? [{ userId: input.userId }] : []),
            ...(isObjectId(input.orderId) ? [{ orderId: input.orderId }] : []),
          ],
        },
      });

      if (existingEnrollment) {
        if (existingEnrollment.status !== "ENROLLED" && existingEnrollment.status !== "COMPLETED") {
          await prisma.courseEnrollment.update({
            where: { id: existingEnrollment.id },
            data: {
              status: "ENROLLED",
              ...(isObjectId(input.orderId) ? { orderId: input.orderId } : {}),
            },
          });
        }
        enrollmentId = existingEnrollment.id;
      } else {
        const createdEnrollment = await prisma.courseEnrollment.create({
          data: {
            companyId: course.companyId,
            courseId: course.id,
            userId: isObjectId(input.userId) ? input.userId : undefined,
            orderId: isObjectId(input.orderId) ? input.orderId : undefined,
            status: "ENROLLED",
            progress: 0,
            lessonsCompleted: 0,
          },
        });
        enrollmentId = createdEnrollment.id;
      }
    }
  }

  // Digital product entitlement delegation when backed by an order
  if (
    input.resourceType === "DIGITAL_PRODUCT" &&
    isObjectId(input.companyId) &&
    isObjectId(input.orderId)
  ) {
    const order = await prisma.customerOrder.findUnique({
      where: { id: input.orderId },
      include: { items: true },
    });
    if (order) {
      await fulfillOrderAccessEntitlements({
        companyId: input.companyId,
        order,
        customerEmail: input.beneficiaryEmail,
        customerUserId: input.userId,
        grantSource: input.paidAmount <= 0 ? "PROMO_100" : "PURCHASE",
      });
    }
  }

  const entitlement = existing
    ? await prisma.benefitEntitlement.update({
        where: { id: existing.id },
        data: {
          status: "ACTIVE",
          activatedAt: new Date(),
          enrollmentId: enrollmentId || existing.enrollmentId,
          orderId: isObjectId(input.orderId) ? input.orderId : existing.orderId,
          paidAmount: roundMoney(input.paidAmount),
        },
      })
    : await prisma.benefitEntitlement.create({
        data: {
          idempotencyKey: cleanKey,
          companyId: isObjectId(input.companyId) ? input.companyId : undefined,
          userId: isObjectId(input.userId) ? input.userId : undefined,
          beneficiaryEmail: normalizeEmail(input.beneficiaryEmail) || "guest@ghuba.local",
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          orderId: isObjectId(input.orderId) ? input.orderId : undefined,
          enrollmentId: enrollmentId || undefined,
          bookingId: isObjectId(input.bookingId) ? input.bookingId : undefined,
          reservationId: isObjectId(input.reservationId) ? input.reservationId : undefined,
          programmeId: isObjectId(input.programmeId) ? input.programmeId : undefined,
          couponId: isObjectId(input.couponId) ? input.couponId : undefined,
          awardId: isObjectId(input.awardId) ? input.awardId : undefined,
          grantSource: input.grantSource,
          status: "ACTIVE",
          originalPrice: roundMoney(input.originalPrice),
          discountAmount: roundMoney(input.discountAmount),
          sponsoredAmount: roundMoney(input.sponsoredAmount),
          paidAmount: roundMoney(input.paidAmount),
          currency: input.currency || "KES",
          activatedAt: new Date(),
          expiresAt: input.expiresAt || undefined,
          metadata: input.metadata ?? undefined,
        },
      });

  await recordBenefitAudit({
    companyId: entitlement.companyId,
    actorUserId: input.actorUserId || entitlement.userId,
    action: "BENEFIT_ENTITLEMENT_ACTIVATED",
    entityType: "ENTITLEMENT",
    entityId: entitlement.id,
    afterState: {
      status: entitlement.status,
      resourceType: entitlement.resourceType,
      resourceId: entitlement.resourceId,
      grantSource: entitlement.grantSource,
      enrollmentId: entitlement.enrollmentId,
      orderId: entitlement.orderId,
    },
    currency: entitlement.currency,
  });

  return { entitlement, created: !existing };
}

/**
 * Revokes or refunds an active BenefitEntitlement and triggers downstream
 * access revocation (CourseEnrollment -> DROPPED, DownloadEntitlement -> REVOKED)
 * plus sponsor funding reversal.
 */
export async function revokeOrRefundEntitlement(params: {
  entitlementId?: string | null;
  orderId?: string | null;
  mode: "REVOKED" | "REFUNDED";
  reason: string;
  actorUserId?: string | null;
}) {
  const entitlement = isObjectId(params.entitlementId)
    ? await prisma.benefitEntitlement.findUnique({ where: { id: params.entitlementId } })
    : isObjectId(params.orderId)
      ? await prisma.benefitEntitlement.findFirst({ where: { orderId: params.orderId } })
      : null;

  if (!entitlement) return null;
  if (entitlement.status === "REVOKED" || entitlement.status === "REFUNDED") {
    return entitlement;
  }

  const nextStatus: BenefitEntitlementStatusValue = params.mode;

  const updated = await prisma.benefitEntitlement.update({
    where: { id: entitlement.id },
    data: {
      status: nextStatus,
      revokedAt: new Date(),
      revokedReason: params.reason,
    },
  });

  // Reverse linked reservation & sponsor funding
  if (entitlement.reservationId) {
    await releaseOrRefundBenefitReservation({
      reservationId: entitlement.reservationId,
      mode: "REFUND",
      reason: params.reason,
      actorUserId: params.actorUserId,
    });
  }

  // Revoke CourseEnrollment if applicable
  if (entitlement.enrollmentId) {
    await prisma.courseEnrollment.updateMany({
      where: { id: entitlement.enrollmentId, status: { in: ["ENROLLED", "IN_PROGRESS", "PENDING"] } },
      data: { status: "DROPPED" },
    });
  }

  // Revoke order-level digital/fitness entitlements if orderId present
  if (entitlement.orderId && entitlement.companyId) {
    await revokeOrderAccessEntitlements(entitlement.companyId, entitlement.orderId, params.reason);
  }

  await recordBenefitAudit({
    companyId: entitlement.companyId,
    actorUserId: params.actorUserId,
    action: `BENEFIT_ENTITLEMENT_${nextStatus}`,
    entityType: "ENTITLEMENT",
    entityId: entitlement.id,
    beforeState: { status: entitlement.status },
    afterState: { status: nextStatus },
    reason: params.reason,
    currency: entitlement.currency,
  });

  return updated;
}

/**
 * Authoritative access check: verifies whether a user holds an ACTIVE/COMPLETED
 * entitlement for a given resource (course, class, digital product, etc.).
 */
export async function verifyUserResourceEntitlement(params: {
  userId?: string | null;
  email?: string | null;
  resourceType: BenefitResourceTypeValue;
  resourceId: string;
}): Promise<boolean> {
  const orConditions: any[] = [];
  if (isObjectId(params.userId)) orConditions.push({ userId: params.userId });
  const normEmail = normalizeEmail(params.email);
  if (normEmail) orConditions.push({ beneficiaryEmail: normEmail });
  if (orConditions.length === 0) return false;

  const now = new Date();
  const entitlement = await prisma.benefitEntitlement.findFirst({
    where: {
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      status: { in: ["ACTIVE", "COMPLETED"] },
      OR: orConditions,
    },
    select: { id: true, expiresAt: true },
  });

  if (!entitlement) return false;
  if (entitlement.expiresAt && now > new Date(entitlement.expiresAt)) return false;
  return true;
}
