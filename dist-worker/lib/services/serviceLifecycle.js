"use strict";
/**
 * lib/services/serviceLifecycle.ts
 *
 * Authoritative Service Booking & Job Card Lifecycle Engine.
 * - Enforces atomic slot reservation with distributed lock + Prisma transaction
 * - Enforces idempotent booking creation (prevents duplicate WhatsApp/checkout retries)
 * - Enforces strict state machine transitions and audit history logging
 * - Dispatches non-blocking tenant-isolated notifications via NotificationService
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALLOWED_BOOKING_TRANSITIONS = exports.StateTransitionError = exports.SlotConflictError = void 0;
exports.createAuthoritativeServiceBooking = createAuthoritativeServiceBooking;
exports.transitionServiceBookingStatus = transitionServiceBookingStatus;
const prismadb_1 = __importDefault(require("../../server/db/prismadb"));
const availabilityEngine_1 = require("./availabilityEngine");
const idempotency_1 = require("../idempotency");
const notificationService_1 = require("../notifications/notificationService");
const cache_1 = require("../cache");
async function invalidateBookingDashboardCache(companyId) {
    await Promise.allSettled([
        (0, cache_1.cacheDel)((0, cache_1.buildTenantCacheKey)(companyId, "booking", {})),
        (0, cache_1.cacheDel)((0, cache_1.buildTenantCacheKey)(companyId, "booking", { range: "7d" })),
        (0, cache_1.cacheDel)((0, cache_1.buildTenantCacheKey)(companyId, "booking", { range: "30d" })),
        (0, cache_1.cacheDel)((0, cache_1.buildTenantCacheKey)(companyId, "booking", { range: "90d" })),
    ]);
}
// In-process fallback mutex in case Redis is offline during local/single-node runs
const localSlotLocks = new Map();
async function withSlotLock(lockKey, fn) {
    // Wait for any in-process lock on the same key
    while (localSlotLocks.has(lockKey)) {
        await localSlotLocks.get(lockKey);
    }
    let releaseLocal;
    const localPromise = new Promise((resolve) => {
        releaseLocal = resolve;
    });
    localSlotLocks.set(lockKey, localPromise);
    // Also acquire distributed Redis lock if available
    const distLock = await (0, idempotency_1.acquireIdempotencyLock)(lockKey, "slot-lock").catch(() => ({
        state: "PROCEED",
    }));
    if (distLock.state === "IN_FLIGHT") {
        localSlotLocks.delete(lockKey);
        releaseLocal();
        throw new SlotConflictError("This time slot is currently being reserved by another request. Please try again.");
    }
    try {
        return await fn();
    }
    finally {
        await (0, idempotency_1.releaseIdempotencyLock)(lockKey, "slot-lock").catch(() => { });
        localSlotLocks.delete(lockKey);
        releaseLocal();
    }
}
class SlotConflictError extends Error {
    statusCode = 409;
    constructor(message) {
        super(message);
        this.name = "SlotConflictError";
    }
}
exports.SlotConflictError = SlotConflictError;
class StateTransitionError extends Error {
    statusCode = 400;
    constructor(message) {
        super(message);
        this.name = "StateTransitionError";
    }
}
exports.StateTransitionError = StateTransitionError;
exports.ALLOWED_BOOKING_TRANSITIONS = {
    DRAFT: ["REQUESTED", "PENDING_APPROVAL", "AWAITING_DEPOSIT", "CONFIRMED", "CANCELLED"],
    REQUESTED: ["PENDING_APPROVAL", "AWAITING_QUOTE", "AWAITING_DEPOSIT", "CONFIRMED", "REJECTED", "CANCELLED"],
    PENDING_APPROVAL: ["AWAITING_QUOTE", "AWAITING_DEPOSIT", "CONFIRMED", "REJECTED", "CANCELLED"],
    AWAITING_QUOTE: ["QUOTE_SENT", "CANCELLED"],
    QUOTE_SENT: ["AWAITING_CUSTOMER_ACCEPTANCE", "AWAITING_DEPOSIT", "CONFIRMED", "REJECTED", "CANCELLED"],
    AWAITING_CUSTOMER_ACCEPTANCE: ["AWAITING_DEPOSIT", "CONFIRMED", "REJECTED", "CANCELLED"],
    AWAITING_DEPOSIT: ["CONFIRMED", "EXPIRED", "CANCELLED"],
    CONFIRMED: ["RESCHEDULE_REQUESTED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"],
    RESCHEDULE_REQUESTED: ["CONFIRMED", "CANCELLED", "REJECTED"],
    CHECKED_IN: ["IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"],
    IN_PROGRESS: ["COMPLETED", "CANCELLED"],
    COMPLETED: [],
    CANCELLED: [],
    REJECTED: [],
    NO_SHOW: [],
    EXPIRED: [],
};
function generateBookingReference() {
    const rand = Math.floor(100000 + Math.random() * 900000);
    return `BK-${rand}`;
}
const VALID_ORDER_CHANNELS = new Set([
    "WEBSITE",
    "GHUBA",
    "MOBILE",
    "WHATSAPP",
    "FACEBOOK",
    "INSTAGRAM",
    "POS",
    "API",
    "AI",
]);
function normalizeOrderChannel(channel) {
    const upper = String(channel || "WEBSITE").trim().toUpperCase();
    if (VALID_ORDER_CHANNELS.has(upper))
        return upper;
    if (upper === "WALK_IN" || upper === "WALKIN" || upper === "COUNTER")
        return "POS";
    return "WEBSITE";
}
async function createAuthoritativeServiceBooking(input) {
    const { companyId, marketplaceListingId, orderId, consumerId, customerName, customerPhone, customerEmail, assignedStaffId, vertical = "GENERAL_SERVICE", pricingModel = "FIXED", bookingDate, startTime, endTime, durationMinutes = 30, bufferTimeMinutes = 0, basePrice = 0, depositRequired = false, depositAmount = 0, depositPaid = false, totalAmount, channel = "WEBSITE", isWalkIn = false, serviceLocationType = "ON_SITE", serviceAddress, propertyDetails, notes, customerInstructions, idempotencyKey, conversationId, initialStatus, actorId = "SYSTEM", actorRole = "CUSTOMER", } = input;
    // 1. Idempotency check before acquiring slot lock
    if (idempotencyKey) {
        const existing = await prismadb_1.default.serviceBooking.findFirst({
            where: { companyId, idempotencyKey },
            include: {
                marketplaceListing: { select: { id: true, name: true, finalPrice: true, images: true } },
                assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
            },
        });
        if (existing) {
            return { booking: existing, alreadyExists: true };
        }
    }
    const dateStr = bookingDate instanceof Date
        ? bookingDate.toISOString().split("T")[0]
        : String(bookingDate);
    const { valid, dayStart, dayEnd, normalizedDate } = (0, availabilityEngine_1.parseDateBoundsUTC)(dateStr);
    if (!valid) {
        throw new Error("Invalid bookingDate format");
    }
    const startMins = (0, availabilityEngine_1.timeStringToMinutes)(startTime);
    const computedEndTime = endTime || (0, availabilityEngine_1.minutesToTimeString)(startMins + Number(durationMinutes));
    const newStart = startMins;
    const newEndWithBuffer = (0, availabilityEngine_1.timeStringToMinutes)(computedEndTime) + Number(bufferTimeMinutes || 0);
    // Validate marketplaceListingId belongs to company if provided (Ghuba attribution integrity)
    let resolvedPrice = Number(basePrice) || 0;
    let resolvedCapacity = 1;
    if (marketplaceListingId && /^[0-9a-fA-F]{24}$/.test(marketplaceListingId)) {
        const listing = await prismadb_1.default.marketplaceListings.findFirst({
            where: { id: marketplaceListingId, companyId },
            select: { id: true, finalPrice: true, sellingPrice: true, totalCapacity: true },
        });
        if (!listing) {
            throw new Error("Referenced marketplace listing does not belong to this company");
        }
        if (resolvedPrice === 0) {
            resolvedPrice = listing.finalPrice ?? listing.sellingPrice ?? 0;
        }
        if (listing.totalCapacity && listing.totalCapacity > 1) {
            resolvedCapacity = listing.totalCapacity;
        }
    }
    // Validate assignedStaffId belongs to company if provided
    if (assignedStaffId && /^[0-9a-fA-F]{24}$/.test(assignedStaffId)) {
        const staff = await prismadb_1.default.staffProfile.findFirst({
            where: { id: assignedStaffId, companyId, employmentStatus: "ACTIVE" },
            select: { id: true },
        });
        if (!staff) {
            throw new Error("Assigned staff member is not active in this company");
        }
    }
    // Determine initial status from company policies if not explicitly set
    let targetStatus = initialStatus;
    if (!targetStatus) {
        const company = await prismadb_1.default.company.findUnique({
            where: { id: companyId },
            select: { serviceBookingPolicies: true },
        });
        const policies = company?.serviceBookingPolicies || {};
        if (policies.confirmationMode === "MANUAL" && !isWalkIn) {
            targetStatus = "PENDING_APPROVAL";
        }
        else if (depositRequired && !depositPaid) {
            targetStatus = "AWAITING_DEPOSIT";
        }
        else {
            targetStatus = "CONFIRMED";
        }
    }
    const lockKey = `slot:${companyId}:${assignedStaffId || "general"}:${normalizedDate}:${startTime}`;
    const createdBooking = await withSlotLock(lockKey, async () => {
        return await prismadb_1.default.$transaction(async (tx) => {
            // Re-check idempotency inside transaction
            if (idempotencyKey) {
                const dup = await tx.serviceBooking.findFirst({
                    where: { companyId, idempotencyKey },
                });
                if (dup)
                    return dup;
            }
            // Fetch all active bookings on this day for overlap inspection
            const sameDayBookings = await tx.serviceBooking.findMany({
                where: {
                    companyId,
                    bookingDate: { gte: dayStart, lte: dayEnd },
                    status: { notIn: ["CANCELLED", "REJECTED", "EXPIRED"] },
                    ...(assignedStaffId ? { assignedStaffId } : {}),
                },
                select: {
                    id: true,
                    assignedStaffId: true,
                    startTime: true,
                    endTime: true,
                    bufferTimeMinutes: true,
                },
            });
            const overlapping = sameDayBookings.filter((b) => {
                const bStart = (0, availabilityEngine_1.timeStringToMinutes)(b.startTime);
                const bEnd = (0, availabilityEngine_1.timeStringToMinutes)(b.endTime) + (b.bufferTimeMinutes || 0);
                return newStart < bEnd && newEndWithBuffer > bStart;
            });
            if (assignedStaffId && overlapping.length > 0) {
                throw new SlotConflictError("Slot conflict: The selected staff member is already booked for this time window.");
            }
            if (!assignedStaffId && overlapping.length >= resolvedCapacity) {
                throw new SlotConflictError("Slot conflict: No capacity remaining for this time window.");
            }
            const finalTotal = totalAmount !== undefined ? Number(totalAmount) : resolvedPrice;
            const bookingRef = generateBookingReference();
            const initialAudit = [
                {
                    actorId,
                    actorRole,
                    fromStatus: null,
                    toStatus: targetStatus,
                    reason: isWalkIn ? "Walk-in booking created" : `Booking created via ${channel}`,
                    timestamp: new Date().toISOString(),
                },
            ];
            const bookingItemsInput = Array.isArray(input.items) ? input.items : [];
            const itemsDurationSum = bookingItemsInput.reduce((sum, it) => sum + Math.max(0, Number(it.durationMinutes || 0)) * Math.max(1, Number(it.quantity || 1)), 0);
            const itemsPriceSum = bookingItemsInput.reduce((sum, it) => sum + Number(it.unitPrice || 0) * Math.max(1, Number(it.quantity || 1)), 0);
            const effectiveDurationMin = itemsDurationSum > 0 ? itemsDurationSum : Number(durationMinutes);
            const effectiveTotal = itemsPriceSum > 0 ? itemsPriceSum : finalTotal;
            const effectiveEndTime = endTime || (0, availabilityEngine_1.minutesToTimeString)((0, availabilityEngine_1.timeStringToMinutes)(startTime) + effectiveDurationMin);
            return await tx.serviceBooking.create({
                data: {
                    companyId,
                    marketplaceListingId: marketplaceListingId || null,
                    orderId: orderId || null,
                    consumerId: consumerId || null,
                    assignedStaffId: assignedStaffId || null,
                    resourceId: input.resourceId || null,
                    customerName,
                    customerPhone,
                    customerEmail: customerEmail || null,
                    vertical: vertical,
                    pricingModel: pricingModel,
                    bookingDate: dayStart,
                    startTime,
                    endTime: effectiveEndTime,
                    durationMinutes: effectiveDurationMin,
                    bufferTimeMinutes: Number(bufferTimeMinutes),
                    basePrice: resolvedPrice,
                    depositRequired: Boolean(depositRequired),
                    depositAmount: Number(depositAmount),
                    depositPaid: Boolean(depositPaid),
                    totalAmount: effectiveTotal,
                    paymentStatus: depositPaid && Number(depositAmount) >= effectiveTotal && effectiveTotal > 0
                        ? "COMPLETED"
                        : "PENDING",
                    status: targetStatus,
                    channel: normalizeOrderChannel(channel),
                    isWalkIn: Boolean(isWalkIn),
                    serviceLocationType,
                    serviceAddress: serviceAddress || null,
                    propertyDetails: propertyDetails || null,
                    notes: notes || null,
                    customerInstructions: customerInstructions || null,
                    bookingReference: bookingRef,
                    idempotencyKey: idempotencyKey || null,
                    conversationId: conversationId || null,
                    auditHistory: initialAudit,
                    ...(bookingItemsInput.length > 0
                        ? {
                            items: {
                                create: bookingItemsInput.map((it) => {
                                    const qty = Math.max(1, Number(it.quantity || 1));
                                    const unit = Number(it.unitPrice || 0);
                                    return {
                                        marketplaceListingId: it.marketplaceListingId || null,
                                        addonId: it.addonId || null,
                                        title: it.title,
                                        quantity: qty,
                                        unitPrice: unit,
                                        durationMinutes: Number(it.durationMinutes || 30),
                                        totalPrice: Math.round((qty * unit + Number.EPSILON) * 100) / 100,
                                    };
                                }),
                            },
                        }
                        : {}),
                },
                include: {
                    marketplaceListing: {
                        select: { id: true, name: true, finalPrice: true, images: true },
                    },
                    assignedStaff: {
                        select: { id: true, jobTitle: true, user: { select: { name: true } } },
                    },
                },
            });
        }, { timeout: 15000, maxWait: 10000 });
    });
    // Non-blocking notification dispatch
    notificationService_1.NotificationService.publishEvent({
        companyId,
        eventType: "ORDER_CREATED",
        scope: "STORE",
        severity: "INFO",
        title: `New Service Booking (${createdBooking.bookingReference || createdBooking.id.slice(-6)})`,
        message: `${customerName} booked for ${normalizedDate} at ${startTime} (${vertical})`,
        resourceType: "order",
        resourceId: createdBooking.id,
        recipientPolicy: { type: "COMPANY_ADMINS" },
        idempotencyKey: `notif-booking-created-${createdBooking.id}`,
        metadata: {
            bookingId: createdBooking.id,
            bookingReference: createdBooking.bookingReference,
            vertical,
            channel,
        },
    }).catch(() => { });
    invalidateBookingDashboardCache(companyId).catch(() => { });
    return { booking: createdBooking, alreadyExists: false };
}
async function transitionServiceBookingStatus(params) {
    const { bookingId, companyId, toStatus, actorId, actorRole, reason, assignedStaffId, newDate, newStartTime, } = params;
    const existing = await prismadb_1.default.serviceBooking.findFirst({
        where: { id: bookingId, companyId },
    });
    if (!existing) {
        throw new Error("Booking not found for this tenant");
    }
    const allowed = exports.ALLOWED_BOOKING_TRANSITIONS[existing.status] || [];
    if (toStatus !== existing.status && !allowed.includes(toStatus)) {
        throw new StateTransitionError(`Invalid status transition from ${existing.status} to ${toStatus}`);
    }
    const auditEntry = {
        actorId,
        actorRole,
        fromStatus: existing.status,
        toStatus,
        reason: reason || `Status updated to ${toStatus}`,
        timestamp: new Date().toISOString(),
    };
    const prevHistory = Array.isArray(existing.auditHistory)
        ? existing.auditHistory
        : [];
    const updateData = {
        status: toStatus,
        auditHistory: [...prevHistory, auditEntry],
    };
    if (toStatus === "CANCELLED" || toStatus === "REJECTED") {
        updateData.cancellationReason = reason || toStatus;
    }
    if (assignedStaffId !== undefined) {
        updateData.assignedStaffId = assignedStaffId || null;
    }
    const isRescheduling = Boolean(newDate || newStartTime || (assignedStaffId && assignedStaffId !== existing.assignedStaffId));
    if (isRescheduling) {
        const targetDateStr = newDate || existing.bookingDate.toISOString().split("T")[0];
        const targetStartTime = newStartTime || existing.startTime;
        const targetStaffId = assignedStaffId !== undefined ? assignedStaffId : existing.assignedStaffId;
        const { valid, dayStart, dayEnd, dayOfWeek, normalizedDate } = (0, availabilityEngine_1.parseDateBoundsUTC)(targetDateStr);
        if (!valid)
            throw new Error("Invalid newDate");
        const newStart = (0, availabilityEngine_1.timeStringToMinutes)(targetStartTime);
        const duration = existing.durationMinutes || 30;
        const buffer = existing.bufferTimeMinutes || 0;
        const newEndTimeStr = (0, availabilityEngine_1.minutesToTimeString)(newStart + duration);
        const newEndWithBuffer = newStart + duration + buffer;
        const lockKey = `slot:${companyId}:${targetStaffId || "general"}:${normalizedDate}:${targetStartTime}`;
        await withSlotLock(lockKey, async () => {
            // 1. Check staff schedule & approved leave if staff is assigned
            if (targetStaffId && /^[0-9a-fA-F]{24}$/.test(targetStaffId)) {
                const staffProfile = await prismadb_1.default.staffProfile.findFirst({
                    where: { id: targetStaffId, companyId },
                    select: { userId: true },
                }).catch(() => null);
                const [leave, schedule] = await Promise.all([
                    staffProfile?.userId
                        ? prismadb_1.default.staffLeave.findFirst({
                            where: {
                                companyId,
                                userId: staffProfile.userId,
                                status: "APPROVED",
                                startDate: { lte: dayEnd },
                                endDate: { gte: dayStart },
                            },
                            select: { id: true },
                        }).catch(() => null)
                        : Promise.resolve(null),
                    prismadb_1.default.staffSchedule.findFirst({
                        where: { companyId, staffId: targetStaffId, dayOfWeek },
                    }).catch(() => null),
                ]);
                if (leave) {
                    throw new SlotConflictError("Slot conflict: Assigned staff member is on approved leave for this date.");
                }
                if (schedule) {
                    if (!schedule.isWorking) {
                        throw new SlotConflictError("Slot conflict: Assigned staff member is not scheduled to work on this day.");
                    }
                    const shiftStart = (0, availabilityEngine_1.timeStringToMinutes)(schedule.startTime);
                    const shiftEnd = (0, availabilityEngine_1.timeStringToMinutes)(schedule.endTime);
                    if (newStart < shiftStart || newStart + duration > shiftEnd) {
                        throw new SlotConflictError(`Slot conflict: Outside staff working hours (${schedule.startTime}–${schedule.endTime}).`);
                    }
                    if (schedule.breakStart && schedule.breakEnd) {
                        const brkStart = (0, availabilityEngine_1.timeStringToMinutes)(schedule.breakStart);
                        const brkEnd = (0, availabilityEngine_1.timeStringToMinutes)(schedule.breakEnd);
                        if (newStart < brkEnd && newStart + duration > brkStart) {
                            throw new SlotConflictError(`Slot conflict: Overlaps staff break (${schedule.breakStart}–${schedule.breakEnd}).`);
                        }
                    }
                }
            }
            // 2. Check overlapping bookings (excluding this booking)
            let resolvedCapacity = 1;
            if (!targetStaffId && existing.marketplaceListingId) {
                const listing = await prismadb_1.default.marketplaceListings.findFirst({
                    where: { id: existing.marketplaceListingId, companyId },
                    select: { totalCapacity: true },
                }).catch(() => null);
                if (listing?.totalCapacity && listing.totalCapacity > 1) {
                    resolvedCapacity = listing.totalCapacity;
                }
            }
            const sameDayBookings = await prismadb_1.default.serviceBooking.findMany({
                where: {
                    companyId,
                    id: { not: existing.id },
                    bookingDate: { gte: dayStart, lte: dayEnd },
                    status: { notIn: ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"] },
                    ...(targetStaffId ? { assignedStaffId: targetStaffId } : {}),
                },
                select: {
                    id: true,
                    startTime: true,
                    endTime: true,
                    bufferTimeMinutes: true,
                },
            });
            const overlapping = sameDayBookings.filter((b) => {
                const bStart = (0, availabilityEngine_1.timeStringToMinutes)(b.startTime);
                const bEnd = (0, availabilityEngine_1.timeStringToMinutes)(b.endTime) + (b.bufferTimeMinutes || 0);
                return newStart < bEnd && newEndWithBuffer > bStart;
            });
            if (targetStaffId && overlapping.length > 0) {
                throw new SlotConflictError("Slot conflict: The selected staff member is already booked for this time window.");
            }
            if (!targetStaffId && overlapping.length >= resolvedCapacity) {
                throw new SlotConflictError("Slot conflict: No capacity remaining for this time window.");
            }
        });
        updateData.bookingDate = dayStart;
        updateData.startTime = targetStartTime;
        updateData.endTime = newEndTimeStr;
    }
    const updated = await prismadb_1.default.serviceBooking.update({
        where: { id: existing.id },
        data: updateData,
        include: {
            marketplaceListing: { select: { id: true, name: true } },
            assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
        },
    });
    // Notify staff / consumer
    notificationService_1.NotificationService.publishEvent({
        companyId,
        eventType: toStatus === "CANCELLED" || toStatus === "REJECTED"
            ? "ORDER_CANCELLED"
            : toStatus === "COMPLETED"
                ? "ORDER_FULFILLED"
                : "ORDER_UPDATED",
        scope: "STORE",
        severity: toStatus === "CANCELLED" || toStatus === "REJECTED" ? "WARNING" : "INFO",
        title: `Booking ${toStatus.replace(/_/g, " ")}`,
        message: `Booking ${existing.bookingReference || existing.id.slice(-6)} for ${existing.customerName} is now ${toStatus}.`,
        resourceType: "order",
        resourceId: existing.id,
        recipientPolicy: { type: "COMPANY_ADMINS" },
        idempotencyKey: `notif-booking-${existing.id}-${toStatus}-${prevHistory.length}`,
        metadata: { bookingId: existing.id, toStatus },
    }).catch(() => { });
    invalidateBookingDashboardCache(companyId).catch(() => { });
    return updated;
}
