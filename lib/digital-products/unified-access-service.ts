/**
 * lib/digital-products/unified-access-service.ts
 *
 * Unified Access Fulfillment, Revocation & Complimentary Grant Service across:
 *   1. Digital Products (DigitalProductAsset -> DownloadEntitlement)
 *   2. Online Courses (Course -> CourseEnrollment)
 *   3. Fitness & Gym Classes / Programs / Memberships (FitnessEntitlement & FitnessMembership)
 *
 * Used by:
 *   - lib/payments/syncPayment.ts (on COMPLETED payment & REFUNDED revocation)
 *   - app/api/site/[slug]/access/claim/route.ts (Free price === 0 & 100%-off promo codes)
 *   - app/api/admin/entitlements/grant/route.ts (Store owner manual complimentary grants & revocations)
 */

import prisma from "@/server/db/prismadb";
import { createConsumerMembership } from "@/server/services/fitnessService";
import {
  issueDownloadEntitlementsForPaidOrder,
  revokeEntitlementsForOrder,
} from "./entitlement-service";

export type UnifiedGrantTargetType =
  | "DIGITAL"
  | "COURSE"
  | "FITNESS_PROGRAM"
  | "FITNESS_MEMBERSHIP";

export type UnifiedGrantSource =
  | "PURCHASE"
  | "FREE_CLAIM"
  | "PROMO_100"
  | "ADMIN_GRANT"
  | "BUNDLE";

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

function isObjectId(val?: string | null): val is string {
  return Boolean(val && OBJECT_ID_RE.test(val));
}

function normalizeEmail(email?: string | null): string {
  return String(email || "").trim().toLowerCase();
}

/**
 * Resolves or creates a tenant-scoped Consumer record for Fitness entitlements/memberships.
 */
async function resolveOrCreateConsumer(params: {
  companyId: string;
  customerEmail?: string | null;
  customerUserId?: string | null;
  customerName?: string | null;
}): Promise<string | null> {
  const email = normalizeEmail(params.customerEmail);
  const userId = isObjectId(params.customerUserId) ? params.customerUserId : null;

  if (userId) {
    // An account has one customer record, whichever store made it.
    const byUser = await prisma.consumer.findFirst({
      where: { userId },
      select: { id: true },
    });
    if (byUser) return byUser.id;
  }

  if (email) {
    const byEmail = await prisma.consumer.findFirst({
      where: { companyId: params.companyId, user: { email: { equals: email, mode: "insensitive" } } },
      select: { id: true },
    });
    if (byEmail) return byEmail.id;
  }

  if (!email && !userId) return null;

  // A customer record belongs to an account. Someone who bought without one is served by the emailed link.
  const ownerId = userId || (await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } }))?.id;
  if (!ownerId) return null;
  const known = await prisma.consumer.findUnique({ where: { userId: ownerId }, select: { id: true } });
  if (known) return known.id;
  return prisma.consumer
    .create({ data: { companyId: params.companyId, userId: ownerId }, select: { id: true } })
    .then((c) => c.id, () => null);
}

/**
 * Authoritative post-payment fulfillment across Digital Products, Online Courses,
 * and Fitness Memberships/Programs. Safe for async webhooks (idempotent).
 */
export async function fulfillOrderAccessEntitlements(params: {
  companyId: string;
  order: any;
  customerEmail?: string | null;
  customerUserId?: string | null;
  metadata?: Record<string, any> | null;
  grantSource?: UnifiedGrantSource;
}): Promise<{
  digitalCount: number;
  courseEnrollments: number;
  fitnessMemberships: number;
  fitnessEntitlements: number;
}> {
  const { companyId, order, metadata } = params;
  const grantSource = params.grantSource || "PURCHASE";
  // The course checkout notes the buyer's account on the order; callers often only have the customer record.
  if (isObjectId(order?.channelMetadata?.userId)) params = { ...params, customerUserId: order.channelMetadata.userId };
  const email = normalizeEmail(
    params.customerEmail ||
      order?.customerEmail ||
      order?.email ||
      metadata?.email ||
      metadata?.customerEmail
  );
  const userId = isObjectId(params.customerUserId)
    ? params.customerUserId
    : isObjectId(order?.consumerId)
      ? null
      : null;

  const summary = {
    digitalCount: 0,
    courseEnrollments: 0,
    fitnessMemberships: 0,
    fitnessEntitlements: 0,
  };

  if (!companyId || !order?.id) return summary;

  // 1. Digital Downloads (DigitalProductAsset -> DownloadEntitlement)
  const listingIds = Array.from(
    new Set(
      (order.items || [])
        .flatMap((i: any) => [i.marketplaceListingId, i.productId])
        .filter((id: any) => isObjectId(id))
    )
  ) as string[];

  if (listingIds.length > 0 && email) {
    const res = await issueDownloadEntitlementsForPaidOrder({
      companyId,
      orderId: order.id,
      customerEmail: email,
      customerUserId: isObjectId(params.customerUserId) ? params.customerUserId : null,
      listingIds,
      paymentVerified: true,
      grantSource,
    });
    summary.digitalCount = res.createdCount;
  }

  // 2. Online Courses (Course -> CourseEnrollment)
  const candidateCourseIds = new Set<string>();
  if (isObjectId(metadata?.courseId)) candidateCourseIds.add(metadata!.courseId);
  if (Array.isArray(metadata?.courseIds)) {
    for (const cid of metadata!.courseIds) {
      if (isObjectId(cid)) candidateCourseIds.add(cid);
    }
  }
  for (const id of listingIds) {
    candidateCourseIds.add(id);
  }

  if (candidateCourseIds.size > 0) {
    const matchedCourses = await prisma.course.findMany({
      where: { companyId, id: { in: Array.from(candidateCourseIds) } },
      select: { id: true },
    });

    const consumerId = isObjectId(order?.consumerId)
      ? order.consumerId
      : await resolveOrCreateConsumer({
          companyId,
          customerEmail: email,
          customerUserId: params.customerUserId,
        });

    for (const course of matchedCourses) {
      const existing = await prisma.courseEnrollment.findFirst({
        where: {
          companyId,
          courseId: course.id,
          OR: [
            { orderId: order.id },
            ...(isObjectId(params.customerUserId) ? [{ userId: params.customerUserId }] : []),
            ...(consumerId ? [{ consumerId }] : []),
          ],
        },
      });

      let enrollmentId = existing?.id;
      if (existing) {
        if (!["ENROLLED", "IN_PROGRESS", "COMPLETED"].includes(existing.status)) {
          await prisma.courseEnrollment.update({
            where: { id: existing.id },
            data: { status: "ENROLLED", orderId: order.id },
          });
        }
      } else {
        const created = await prisma.courseEnrollment.create({
          data: {
            companyId,
            courseId: course.id,
            orderId: order.id,
            userId: isObjectId(params.customerUserId) ? params.customerUserId : undefined,
            consumerId: consumerId || undefined,
            status: "ENROLLED",
            progress: 0,
            lessonsCompleted: 0,
          },
        });
        enrollmentId = created.id;
      }
      summary.courseEnrollments++;
      // Said once per order, however often the gateway confirms it. Only academies send it.
      import("@/lib/lms/notifications")
        .then(({ announceEnrolment }) =>
          announceEnrolment({ companyId, courseId: course.id, userId: isObjectId(params.customerUserId) ? params.customerUserId : existing?.userId, enrollmentId: enrollmentId!, reason: order.id }))
        .catch((err) => console.warn("[unifiedAccess] Enrolment message:", err?.message || err));
    }
  }

  // 3. Fitness Memberships & Class/Program Entitlements
  const planId = isObjectId(metadata?.planId)
    ? metadata!.planId
    : isObjectId(metadata?.membershipPlanId)
      ? metadata!.membershipPlanId
      : null;
  const fitnessProgramId = isObjectId(metadata?.fitnessProgramId)
    ? metadata!.fitnessProgramId
    : isObjectId(metadata?.programId)
      ? metadata!.programId
      : null;

  if (planId || fitnessProgramId) {
    const consumerId = isObjectId(order?.consumerId)
      ? order.consumerId
      : await resolveOrCreateConsumer({
          companyId,
          customerEmail: email,
          customerUserId: params.customerUserId,
        });

    if (consumerId && planId) {
      const existingMem = await prisma.fitnessMembership.findFirst({
        where: { companyId, orderId: order.id },
      });
      if (!existingMem) {
        await createConsumerMembership(companyId, {
          consumerId,
          planId,
          orderId: order.id,
          notes: `Activated via ${grantSource} order ${order.id}`,
        });
        summary.fitnessMemberships++;
      }
    }

    if (consumerId && fitnessProgramId) {
      const existingEnt = await prisma.fitnessEntitlement.findFirst({
        where: {
          companyId,
          consumerId,
          targetId: fitnessProgramId,
          sourceRefId: order.id,
        },
      });
      if (!existingEnt) {
        await prisma.fitnessEntitlement.create({
          data: {
            companyId,
            consumerId,
            targetType: (metadata?.targetType as any) || "PROGRAM",
            targetId: fitnessProgramId,
            source: grantSource === "PROMO_100" ? "PROMOTIONAL" : "PURCHASE",
            sourceRefId: order.id,
            status: "ACTIVE",
          },
        });
        summary.fitnessEntitlements++;
      }
    }
  }

  return summary;
}

/**
 * Revokes all access entitlements tied to a refunded or cancelled order.
 */
export async function revokeOrderAccessEntitlements(
  companyId: string,
  orderId: string,
  reason: string = "PAYMENT_REFUNDED"
) {
  const [digital, courses, fitnessEnts, fitnessMems] = await Promise.all([
    revokeEntitlementsForOrder(companyId, orderId, reason),
    prisma.courseEnrollment.updateMany({
      where: { companyId, orderId },
      data: { status: "DROPPED" },
    }),
    prisma.fitnessEntitlement.updateMany({
      where: { companyId, sourceRefId: orderId },
      data: { status: "REVOKED" },
    }),
    prisma.fitnessMembership.updateMany({
      where: { companyId, orderId },
      data: { status: "CANCELLED", notes: `Revoked: ${reason}` },
    }),
  ]);

  return {
    digitalRevoked: digital.revokedCount,
    coursesRevoked: courses.count,
    fitnessEntitlementsRevoked: fitnessEnts.count,
    fitnessMembershipsRevoked: fitnessMems.count,
  };
}

/**
 * Grants complimentary, free-claim, or 100%-promo access to any Digital Product,
 * Online Course, Fitness Program/Class, or Gym Membership.
 */
export async function grantComplimentaryAccess(params: {
  companyId: string;
  targetType: UnifiedGrantTargetType;
  targetId: string;
  customerEmail: string;
  customerUserId?: string | null;
  customerName?: string | null;
  grantedByUserId?: string | null;
  grantSource: UnifiedGrantSource;
  expiresInDays?: number | null;
  maxDownloads?: number | null;
  note?: string | null;
  referenceId?: string | null;
}): Promise<{ ok: true; createdIds: string[]; targetType: UnifiedGrantTargetType } | { ok: false; status: number; message: string }> {
  const { companyId, targetType, targetId, grantSource } = params;
  const email = normalizeEmail(params.customerEmail);
  if (!email) {
    return { ok: false, status: 400, message: "Customer email is required." };
  }
  if (!isObjectId(targetId)) {
    return { ok: false, status: 400, message: "Invalid targetId." };
  }

  // Try to resolve customerUserId by email if not explicitly provided
  let resolvedUserId = isObjectId(params.customerUserId) ? params.customerUserId : null;
  if (!resolvedUserId) {
    const userRec = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    if (userRec) resolvedUserId = userRec.id;
  }

  const expiresAt =
    typeof params.expiresInDays === "number" && params.expiresInDays > 0
      ? new Date(Date.now() + params.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

  const syntheticOrderId =
    params.referenceId || `${grantSource}_${targetType}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (targetType === "DIGITAL") {
    const assets = await (prisma as any).digitalProductAsset.findMany({
      where: {
        companyId,
        isActive: true,
        OR: [{ id: targetId }, { listingId: targetId }, { productId: targetId }],
      },
    });
    if (!assets.length) {
      return { ok: false, status: 404, message: "No active digital asset found for this listing/product." };
    }

    const createdIds: string[] = [];
    for (const asset of assets) {
      const rec = await (prisma as any).downloadEntitlement.create({
        data: {
          companyId,
          assetId: asset.id,
          listingId: asset.listingId,
          orderId: syntheticOrderId,
          customerEmail: email,
          customerUserId: resolvedUserId,
          status: "ACTIVE",
          downloadCount: 0,
          maxDownloads:
            typeof params.maxDownloads === "number" && params.maxDownloads > 0
              ? params.maxDownloads
              : asset.maxDownloads || 5,
          expiresAt,
          grantSource,
          grantedByUserId: isObjectId(params.grantedByUserId) ? params.grantedByUserId : null,
          grantNote: params.note || null,
        },
        select: { id: true },
      });
      createdIds.push(rec.id);
    }
    return { ok: true, createdIds, targetType };
  }

  if (targetType === "COURSE") {
    const course = await prisma.course.findFirst({
      where: { id: targetId, companyId },
      select: { id: true },
    });
    if (!course) {
      return { ok: false, status: 404, message: "Course not found in this store." };
    }

    const consumerId = await resolveOrCreateConsumer({
      companyId,
      customerEmail: email,
      customerUserId: resolvedUserId,
      customerName: params.customerName,
    });

    const existing = await prisma.courseEnrollment.findFirst({
      where: {
        companyId,
        courseId: course.id,
        OR: [
          ...(resolvedUserId ? [{ userId: resolvedUserId }] : []),
          ...(consumerId ? [{ consumerId }] : []),
        ],
      },
    });

    if (existing) {
      const updated = await prisma.courseEnrollment.update({
        where: { id: existing.id },
        data: { status: "ENROLLED" },
        select: { id: true },
      });
      return { ok: true, createdIds: [updated.id], targetType };
    }

    const enrollment = await prisma.courseEnrollment.create({
      data: {
        companyId,
        courseId: course.id,
        userId: resolvedUserId || undefined,
        consumerId: consumerId || undefined,
        status: "ENROLLED",
        progress: 0,
        lessonsCompleted: 0,
      },
      select: { id: true },
    });
    return { ok: true, createdIds: [enrollment.id], targetType };
  }

  if (targetType === "FITNESS_MEMBERSHIP") {
    const plan = await prisma.membershipPlan.findFirst({
      where: { id: targetId, companyId },
      select: { id: true },
    });
    if (!plan) {
      return { ok: false, status: 404, message: "Membership plan not found in this store." };
    }
    const consumerId = await resolveOrCreateConsumer({
      companyId,
      customerEmail: email,
      customerUserId: resolvedUserId,
      customerName: params.customerName,
    });
    if (!consumerId) {
      return { ok: false, status: 400, message: "Could not resolve member profile." };
    }
    const mem = await createConsumerMembership(companyId, {
      consumerId,
      planId: plan.id,
      orderId: syntheticOrderId,
      notes: params.note || `Granted via ${grantSource}`,
    });
    return { ok: true, createdIds: [mem.id], targetType };
  }

  // FITNESS_PROGRAM (class / program / training plan)
  const consumerId = await resolveOrCreateConsumer({
    companyId,
    customerEmail: email,
    customerUserId: resolvedUserId,
    customerName: params.customerName,
  });
  if (!consumerId) {
    return { ok: false, status: 400, message: "Could not resolve member profile." };
  }

  const ent = await prisma.fitnessEntitlement.create({
    data: {
      companyId,
      consumerId,
      targetType: "PROGRAM",
      targetId,
      source: grantSource === "ADMIN_GRANT" ? "MANUAL_GRANT" : "PROMOTIONAL",
      sourceRefId: syntheticOrderId,
      validUntil: expiresAt,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  return { ok: true, createdIds: [ent.id], targetType };
}

/**
 * Revokes an individual entitlement across Digital, Course, Fitness Program, or Gym Membership.
 */
export async function revokeComplimentaryAccess(params: {
  companyId: string;
  targetType: UnifiedGrantTargetType;
  entitlementId: string;
  reason?: string;
}): Promise<{ ok: boolean }> {
  const { companyId, targetType, entitlementId } = params;
  const reason = params.reason || "ADMIN_REVOKED";
  if (!isObjectId(entitlementId)) return { ok: false };

  if (targetType === "DIGITAL") {
    const r = await (prisma as any).downloadEntitlement.updateMany({
      where: { id: entitlementId, companyId },
      data: { status: "REVOKED", revokedAt: new Date(), revokedReason: reason },
    });
    return { ok: (r?.count || 0) > 0 };
  }
  if (targetType === "COURSE") {
    const r = await prisma.courseEnrollment.updateMany({
      where: { id: entitlementId, companyId },
      data: { status: "DROPPED" },
    });
    return { ok: r.count > 0 };
  }
  if (targetType === "FITNESS_MEMBERSHIP") {
    const r = await prisma.fitnessMembership.updateMany({
      where: { id: entitlementId, companyId },
      data: { status: "CANCELLED", notes: `Revoked: ${reason}` },
    });
    return { ok: r.count > 0 };
  }
  const r = await prisma.fitnessEntitlement.updateMany({
    where: { id: entitlementId, companyId },
    data: { status: "REVOKED" },
  });
  return { ok: r.count > 0 };
}
