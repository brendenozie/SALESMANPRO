"use strict";
/**
 * lib/benefits/entitlementService.ts
 *
 * Centralized Entitlement & Access Management Service.
 * Connects all benefit mechanisms (Grants, Scholarships, Coupons, Promotions,
 * Free Access, Sponsored Group Access, Paid Orders) to one authoritative,
 * auditable BenefitEntitlement ledger and delegates resource fulfillment to
 * existing SalesmanPro / Ghuba / LMS services.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.activateBenefitEntitlement = activateBenefitEntitlement;
exports.revokeOrRefundEntitlement = revokeOrRefundEntitlement;
exports.verifyUserResourceEntitlement = verifyUserResourceEntitlement;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const unified_access_service_1 = require("@/lib/digital-products/unified-access-service");
const auditService_1 = require("./auditService");
const reservationService_1 = require("./reservationService");
const types_1 = require("./types");
/**
 * Idempotently activates a BenefitEntitlement and provisions the underlying
 * resource access (CourseEnrollment, DownloadEntitlement, etc.) without
 * duplicating orders, enrollments, or ledger entries.
 */
async function activateBenefitEntitlement(input) {
    const cleanKey = String(input.idempotencyKey || "").trim();
    if (!cleanKey) {
        throw new Error("idempotencyKey is required to activate a benefit entitlement.");
    }
    const existing = await prismadb_1.default.benefitEntitlement.findUnique({
        where: { idempotencyKey: cleanKey },
    });
    if (existing && (existing.status === "ACTIVE" || existing.status === "COMPLETED")) {
        return { entitlement: existing, created: false };
    }
    // Commit reservation first if attached
    if ((0, types_1.isObjectId)(input.reservationId)) {
        await (0, reservationService_1.commitBenefitReservation)({
            reservationId: input.reservationId,
            orderId: input.orderId,
            actorUserId: input.actorUserId,
        });
    }
    let enrollmentId;
    // Education entitlement activation (Course / Class)
    if ((input.resourceType === "COURSE" || input.resourceType === "CLASS") &&
        (0, types_1.isObjectId)(input.companyId) &&
        (0, types_1.isObjectId)(input.resourceId)) {
        const course = await prismadb_1.default.course.findFirst({
            where: { id: input.resourceId, companyId: input.companyId },
            select: { id: true, companyId: true },
        });
        if (course) {
            // Check seat capacity if linked to a BenefitProgramme with seatCapacity
            if ((0, types_1.isObjectId)(input.programmeId)) {
                const prog = await prismadb_1.default.benefitProgramme.findUnique({
                    where: { id: input.programmeId },
                    select: { id: true, seatCapacity: true, seatsFilled: true },
                });
                if (prog?.seatCapacity && prog.seatsFilled >= prog.seatCapacity) {
                    throw new Error("All sponsored seats for this course/class programme have been filled.");
                }
                if (prog?.seatCapacity) {
                    const seatGuard = await prismadb_1.default.benefitProgramme.updateMany({
                        where: { id: prog.id, seatsFilled: { lt: prog.seatCapacity } },
                        data: { seatsFilled: { increment: 1 } },
                    });
                    if (seatGuard.count === 0) {
                        throw new Error("Seat capacity was just reached concurrently.");
                    }
                }
            }
            // Prevent duplicate enrollment
            const existingEnrollment = await prismadb_1.default.courseEnrollment.findFirst({
                where: {
                    companyId: course.companyId,
                    courseId: course.id,
                    OR: [
                        ...((0, types_1.isObjectId)(input.userId) ? [{ userId: input.userId }] : []),
                        ...((0, types_1.isObjectId)(input.orderId) ? [{ orderId: input.orderId }] : []),
                    ],
                },
            });
            if (existingEnrollment) {
                if (existingEnrollment.status !== "ENROLLED" && existingEnrollment.status !== "COMPLETED") {
                    await prismadb_1.default.courseEnrollment.update({
                        where: { id: existingEnrollment.id },
                        data: {
                            status: "ENROLLED",
                            ...((0, types_1.isObjectId)(input.orderId) ? { orderId: input.orderId } : {}),
                        },
                    });
                }
                enrollmentId = existingEnrollment.id;
            }
            else {
                const createdEnrollment = await prismadb_1.default.courseEnrollment.create({
                    data: {
                        companyId: course.companyId,
                        courseId: course.id,
                        userId: (0, types_1.isObjectId)(input.userId) ? input.userId : undefined,
                        orderId: (0, types_1.isObjectId)(input.orderId) ? input.orderId : undefined,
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
    if (input.resourceType === "DIGITAL_PRODUCT" &&
        (0, types_1.isObjectId)(input.companyId) &&
        (0, types_1.isObjectId)(input.orderId)) {
        const order = await prismadb_1.default.customerOrder.findUnique({
            where: { id: input.orderId },
            include: { items: true },
        });
        if (order) {
            await (0, unified_access_service_1.fulfillOrderAccessEntitlements)({
                companyId: input.companyId,
                order,
                customerEmail: input.beneficiaryEmail,
                customerUserId: input.userId,
                grantSource: input.paidAmount <= 0 ? "PROMO_100" : "PURCHASE",
            });
        }
    }
    const entitlement = existing
        ? await prismadb_1.default.benefitEntitlement.update({
            where: { id: existing.id },
            data: {
                status: "ACTIVE",
                activatedAt: new Date(),
                enrollmentId: enrollmentId || existing.enrollmentId,
                orderId: (0, types_1.isObjectId)(input.orderId) ? input.orderId : existing.orderId,
                paidAmount: (0, types_1.roundMoney)(input.paidAmount),
            },
        })
        : await prismadb_1.default.benefitEntitlement.create({
            data: {
                idempotencyKey: cleanKey,
                companyId: (0, types_1.isObjectId)(input.companyId) ? input.companyId : undefined,
                userId: (0, types_1.isObjectId)(input.userId) ? input.userId : undefined,
                beneficiaryEmail: (0, types_1.normalizeEmail)(input.beneficiaryEmail) || "guest@ghuba.local",
                resourceType: input.resourceType,
                resourceId: input.resourceId,
                orderId: (0, types_1.isObjectId)(input.orderId) ? input.orderId : undefined,
                enrollmentId: enrollmentId || undefined,
                bookingId: (0, types_1.isObjectId)(input.bookingId) ? input.bookingId : undefined,
                reservationId: (0, types_1.isObjectId)(input.reservationId) ? input.reservationId : undefined,
                programmeId: (0, types_1.isObjectId)(input.programmeId) ? input.programmeId : undefined,
                couponId: (0, types_1.isObjectId)(input.couponId) ? input.couponId : undefined,
                awardId: (0, types_1.isObjectId)(input.awardId) ? input.awardId : undefined,
                grantSource: input.grantSource,
                status: "ACTIVE",
                originalPrice: (0, types_1.roundMoney)(input.originalPrice),
                discountAmount: (0, types_1.roundMoney)(input.discountAmount),
                sponsoredAmount: (0, types_1.roundMoney)(input.sponsoredAmount),
                paidAmount: (0, types_1.roundMoney)(input.paidAmount),
                currency: input.currency || "KES",
                activatedAt: new Date(),
                expiresAt: input.expiresAt || undefined,
                metadata: input.metadata ?? undefined,
            },
        });
    await (0, auditService_1.recordBenefitAudit)({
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
async function revokeOrRefundEntitlement(params) {
    const entitlement = (0, types_1.isObjectId)(params.entitlementId)
        ? await prismadb_1.default.benefitEntitlement.findUnique({ where: { id: params.entitlementId } })
        : (0, types_1.isObjectId)(params.orderId)
            ? await prismadb_1.default.benefitEntitlement.findFirst({ where: { orderId: params.orderId } })
            : null;
    if (!entitlement)
        return null;
    if (entitlement.status === "REVOKED" || entitlement.status === "REFUNDED") {
        return entitlement;
    }
    const nextStatus = params.mode;
    const updated = await prismadb_1.default.benefitEntitlement.update({
        where: { id: entitlement.id },
        data: {
            status: nextStatus,
            revokedAt: new Date(),
            revokedReason: params.reason,
        },
    });
    // Reverse linked reservation & sponsor funding
    if (entitlement.reservationId) {
        await (0, reservationService_1.releaseOrRefundBenefitReservation)({
            reservationId: entitlement.reservationId,
            mode: "REFUND",
            reason: params.reason,
            actorUserId: params.actorUserId,
        });
    }
    // Revoke CourseEnrollment if applicable
    if (entitlement.enrollmentId) {
        await prismadb_1.default.courseEnrollment.updateMany({
            where: { id: entitlement.enrollmentId, status: { in: ["ENROLLED", "IN_PROGRESS", "PENDING"] } },
            data: { status: "DROPPED" },
        });
    }
    // Revoke order-level digital/fitness entitlements if orderId present
    if (entitlement.orderId && entitlement.companyId) {
        await (0, unified_access_service_1.revokeOrderAccessEntitlements)(entitlement.companyId, entitlement.orderId, params.reason);
    }
    await (0, auditService_1.recordBenefitAudit)({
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
async function verifyUserResourceEntitlement(params) {
    const orConditions = [];
    if ((0, types_1.isObjectId)(params.userId))
        orConditions.push({ userId: params.userId });
    const normEmail = (0, types_1.normalizeEmail)(params.email);
    if (normEmail)
        orConditions.push({ beneficiaryEmail: normEmail });
    if (orConditions.length === 0)
        return false;
    const now = new Date();
    const entitlement = await prismadb_1.default.benefitEntitlement.findFirst({
        where: {
            resourceType: params.resourceType,
            resourceId: params.resourceId,
            status: { in: ["ACTIVE", "COMPLETED"] },
            OR: orConditions,
        },
        select: { id: true, expiresAt: true },
    });
    if (!entitlement)
        return false;
    if (entitlement.expiresAt && now > new Date(entitlement.expiresAt))
        return false;
    return true;
}
