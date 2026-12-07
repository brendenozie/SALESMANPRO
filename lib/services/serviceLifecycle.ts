/**
 * lib/services/serviceLifecycle.ts
 *
 * Authoritative Service Booking & Job Card Lifecycle Engine.
 * - Enforces atomic slot reservation with distributed lock + Prisma transaction
 * - Enforces idempotent booking creation (prevents duplicate WhatsApp/checkout retries)
 * - Enforces strict state machine transitions and audit history logging
 * - Dispatches non-blocking tenant-isolated notifications via NotificationService
 */

import prisma from "../../server/db/prismadb";
import {
  parseDateBoundsUTC,
  timeStringToMinutes,
  minutesToTimeString,
} from "./availabilityEngine";
import {
  acquireIdempotencyLock,
  releaseIdempotencyLock,
} from "../idempotency";
import { NotificationService } from "../notifications/notificationService";
import { buildTenantCacheKey, cacheDel } from "../cache";

async function invalidateBookingDashboardCache(companyId: string) {
  await Promise.allSettled([
    cacheDel(buildTenantCacheKey(companyId, "booking", {})),
    cacheDel(buildTenantCacheKey(companyId, "booking", { range: "7d" })),
    cacheDel(buildTenantCacheKey(companyId, "booking", { range: "30d" })),
    cacheDel(buildTenantCacheKey(companyId, "booking", { range: "90d" })),
  ]);
}

// In-process fallback mutex in case Redis is offline during local/single-node runs
const localSlotLocks = new Map<string, Promise<void>>();

async function withSlotLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
  // Wait for any in-process lock on the same key
  while (localSlotLocks.has(lockKey)) {
    await localSlotLocks.get(lockKey);
  }

  let releaseLocal!: () => void;
  const localPromise = new Promise<void>((resolve) => {
    releaseLocal = resolve;
  });
  localSlotLocks.set(lockKey, localPromise);

  // Also acquire distributed Redis lock if available
  const distLock = await acquireIdempotencyLock(lockKey, "slot-lock").catch(() => ({
    state: "PROCEED" as const,
  }));

  if (distLock.state === "IN_FLIGHT") {
    localSlotLocks.delete(lockKey);
    releaseLocal();
    throw new SlotConflictError(
      "This time slot is currently being reserved by another request. Please try again."
    );
  }

  try {
    return await fn();
  } finally {
    await releaseIdempotencyLock(lockKey, "slot-lock").catch(() => { });
    localSlotLocks.delete(lockKey);
    releaseLocal();
  }
}

export class SlotConflictError extends Error {
  statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "SlotConflictError";
  }
}

export class StateTransitionError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "StateTransitionError";
  }
}

export const ALLOWED_BOOKING_TRANSITIONS: Record<string, string[]> = {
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

export interface CreateBookingInput {
  companyId: string;
  marketplaceListingId?: string | null;
  orderId?: string | null;
  consumerId?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  assignedStaffId?: string | null;
  vertical?: string;
  pricingModel?: string;
  bookingDate: string | Date;
  startTime: string;
  endTime?: string;
  durationMinutes?: number;
  bufferTimeMinutes?: number;
  basePrice?: number;
  depositRequired?: boolean;
  depositAmount?: number;
  depositPaid?: boolean;
  totalAmount?: number;
  channel?: string;
  isWalkIn?: boolean;
  serviceLocationType?: string;
  serviceAddress?: string | null;
  propertyDetails?: any;
  notes?: string | null;
  customerInstructions?: string | null;
  idempotencyKey?: string | null;
  conversationId?: string | null;
  initialStatus?: string;
  actorId?: string;
  actorRole?: string;
  resourceId?: string | null;
  items?: Array<{
    marketplaceListingId?: string | null;
    addonId?: string | null;
    title: string;
    quantity?: number;
    unitPrice: number;
    durationMinutes: number;
  }>;
}

function generateBookingReference(): string {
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

function normalizeOrderChannel(channel?: string): string {
  const upper = String(channel || "WEBSITE").trim().toUpperCase();
  if (VALID_ORDER_CHANNELS.has(upper)) return upper;
  if (upper === "WALK_IN" || upper === "WALKIN" || upper === "COUNTER") return "POS";
  return "WEBSITE";
}

export async function createAuthoritativeServiceBooking(input: CreateBookingInput) {
  const {
    companyId,
    marketplaceListingId,
    orderId,
    consumerId,
    customerName,
    customerPhone,
    customerEmail,
    assignedStaffId,
    vertical = "GENERAL_SERVICE",
    pricingModel = "FIXED",
    bookingDate,
    startTime,
    endTime,
    durationMinutes = 30,
    bufferTimeMinutes = 0,
    basePrice = 0,
    depositRequired = false,
    depositAmount = 0,
    depositPaid = false,
    totalAmount,
    channel = "WEBSITE",
    isWalkIn = false,
    serviceLocationType = "ON_SITE",
    serviceAddress,
    propertyDetails,
    notes,
    customerInstructions,
    idempotencyKey,
    conversationId,
    initialStatus,
    actorId = "SYSTEM",
    actorRole = "CUSTOMER",
  } = input;

  // 1. Idempotency check before acquiring slot lock
  if (idempotencyKey) {
    const existing = await prisma.serviceBooking.findFirst({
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

  const dateStr =
    bookingDate instanceof Date
      ? bookingDate.toISOString().split("T")[0]
      : String(bookingDate);
  const { valid, dayStart, dayEnd, normalizedDate } = parseDateBoundsUTC(dateStr);
  if (!valid) {
    throw new Error("Invalid bookingDate format");
  }

  const startMins = timeStringToMinutes(startTime);
  const computedEndTime =
    endTime || minutesToTimeString(startMins + Number(durationMinutes));
  const newStart = startMins;
  const newEndWithBuffer =
    timeStringToMinutes(computedEndTime) + Number(bufferTimeMinutes || 0);

  // Validate marketplaceListingId belongs to company if provided (Ghuba attribution integrity)
  let resolvedPrice = Number(basePrice) || 0;
  let resolvedCapacity = 1;
  if (marketplaceListingId && /^[0-9a-fA-F]{24}$/.test(marketplaceListingId)) {
    const listing = await prisma.marketplaceListings.findFirst({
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

  // Validate assignedStaffId belongs to company & is qualified for the requested service
  if (assignedStaffId && /^[0-9a-fA-F]{24}$/.test(assignedStaffId)) {
    const staff = await prisma.staffProfile.findFirst({
      where: { id: assignedStaffId, companyId, employmentStatus: "ACTIVE" },
      select: { id: true, permissions: true },
    });
    if (!staff) {
      throw new Error("Assigned staff member is not active in this company");
    }
    if (marketplaceListingId && staff.permissions && typeof staff.permissions === "object") {
      const qualified = (staff.permissions as any).qualifiedServiceIds;
      if (Array.isArray(qualified) && qualified.length > 0 && !qualified.includes(marketplaceListingId)) {
        throw new SlotConflictError("Selected staff member is not qualified for this service.");
      }
    }
  }

  // Enforce no-show deposit protection for repeat no-show storefront clients
  let effectiveDepositRequired = Boolean(depositRequired);
  if (!effectiveDepositRequired && !isWalkIn && !depositPaid && customerPhone && channel !== "ADMIN" && channel !== "POS") {
    const priorNoShows = await prisma.serviceBooking
      .count({
        where: { companyId, customerPhone, status: "NO_SHOW" },
      })
      .catch(() => 0);
    if (priorNoShows >= 1) {
      effectiveDepositRequired = true;
    }
  }

  // Determine initial status from company policies if not explicitly set
  let targetStatus = initialStatus;
  if (!targetStatus) {
    const company = await (prisma.company.findUnique as any)({
      where: { id: companyId },
      select: { serviceBookingPolicies: true },
    });
    const policies = (company?.serviceBookingPolicies as any) || {};
    if (policies.confirmationMode === "MANUAL" && !isWalkIn) {
      targetStatus = "PENDING_APPROVAL";
    } else if (effectiveDepositRequired && !depositPaid) {
      targetStatus = "AWAITING_DEPOSIT";
    } else {
      targetStatus = "CONFIRMED";
    }
  }

  const lockKey = `slot:${companyId}:${assignedStaffId || "general"}:${normalizedDate}:${startTime}`;

  const createdBooking = await withSlotLock(lockKey, async () => {
    return await prisma.$transaction(async (tx) => {
      // Re-check idempotency inside transaction
      if (idempotencyKey) {
        const dup = await tx.serviceBooking.findFirst({
          where: { companyId, idempotencyKey },
        });
        if (dup) return dup;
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

      const overlapping = sameDayBookings.filter((b: any) => {
        const bStart = timeStringToMinutes(b.startTime);
        const bEnd = timeStringToMinutes(b.endTime) + (b.bufferTimeMinutes || 0);
        return newStart < bEnd && newEndWithBuffer > bStart;
      });

      if (assignedStaffId && overlapping.length > 0) {
        throw new SlotConflictError(
          "Slot conflict: The selected staff member is already booked for this time window."
        );
      }

      if (!assignedStaffId && overlapping.length >= resolvedCapacity) {
        throw new SlotConflictError(
          "Slot conflict: No capacity remaining for this time window."
        );
      }

      const finalTotal =
        totalAmount !== undefined ? Number(totalAmount) : resolvedPrice;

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
      const itemsDurationSum = bookingItemsInput.reduce(
        (sum, it) => sum + Math.max(0, Number(it.durationMinutes || 0)) * Math.max(1, Number(it.quantity || 1)),
        0
      );
      const itemsPriceSum = bookingItemsInput.reduce(
        (sum, it) => sum + Number(it.unitPrice || 0) * Math.max(1, Number(it.quantity || 1)),
        0
      );
      const effectiveDurationMin = itemsDurationSum > 0 ? itemsDurationSum : Number(durationMinutes);
      const effectiveTotal = itemsPriceSum > 0 ? itemsPriceSum : finalTotal;
      const effectiveEndTime = endTime || minutesToTimeString(timeStringToMinutes(startTime) + effectiveDurationMin);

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
          vertical: vertical as any,
          pricingModel: pricingModel as any,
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
          paymentStatus:
            depositPaid && Number(depositAmount) >= effectiveTotal && effectiveTotal > 0
              ? "COMPLETED"
              : "PENDING",
          status: targetStatus as any,
          channel: normalizeOrderChannel(channel) as any,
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
        } as any,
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
  NotificationService.publishEvent({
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

  invalidateBookingDashboardCache(companyId).catch(() => {});

  return { booking: createdBooking, alreadyExists: false };
}

export async function transitionServiceBookingStatus(params: {
  bookingId: string;
  companyId: string;
  toStatus: string;
  actorId: string;
  actorRole: string;
  reason?: string;
  assignedStaffId?: string;
  newDate?: string;
  newStartTime?: string;
}) {
  const {
    bookingId,
    companyId,
    toStatus,
    actorId,
    actorRole,
    reason,
    assignedStaffId,
    newDate,
    newStartTime,
  } = params;

  const existing = await prisma.serviceBooking.findFirst({
    where: { id: bookingId, companyId },
  });

  if (!existing) {
    throw new Error("Booking not found for this tenant");
  }

  const allowed = ALLOWED_BOOKING_TRANSITIONS[existing.status] || [];
  if (toStatus !== existing.status && !allowed.includes(toStatus)) {
    throw new StateTransitionError(
      `Invalid status transition from ${existing.status} to ${toStatus}`
    );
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
    ? (existing.auditHistory as any[])
    : [];

  const updateData: any = {
    status: toStatus as any,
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

    const { valid, dayStart, dayEnd, dayOfWeek, normalizedDate } = parseDateBoundsUTC(targetDateStr);
    if (!valid) throw new Error("Invalid newDate");

    const newStart = timeStringToMinutes(targetStartTime);
    const duration = existing.durationMinutes || 30;
    const buffer = existing.bufferTimeMinutes || 0;
    const newEndTimeStr = minutesToTimeString(newStart + duration);
    const newEndWithBuffer = newStart + duration + buffer;

    const lockKey = `slot:${companyId}:${targetStaffId || "general"}:${normalizedDate}:${targetStartTime}`;

    await withSlotLock(lockKey, async () => {
      // 1. Check staff schedule & approved leave if staff is assigned
      if (targetStaffId && /^[0-9a-fA-F]{24}$/.test(targetStaffId)) {
        const staffProfile = await prisma.staffProfile.findFirst({
          where: { id: targetStaffId, companyId },
          select: { userId: true },
        }).catch(() => null);

        const [leave, schedule] = await Promise.all([
          staffProfile?.userId
            ? prisma.staffLeave.findFirst({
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
          prisma.staffSchedule.findFirst({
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
          const shiftStart = timeStringToMinutes(schedule.startTime);
          const shiftEnd = timeStringToMinutes(schedule.endTime);
          if (newStart < shiftStart || newStart + duration > shiftEnd) {
            throw new SlotConflictError(
              `Slot conflict: Outside staff working hours (${schedule.startTime}–${schedule.endTime}).`
            );
          }
          if (schedule.breakStart && schedule.breakEnd) {
            const brkStart = timeStringToMinutes(schedule.breakStart);
            const brkEnd = timeStringToMinutes(schedule.breakEnd);
            if (newStart < brkEnd && newStart + duration > brkStart) {
              throw new SlotConflictError(
                `Slot conflict: Overlaps staff break (${schedule.breakStart}–${schedule.breakEnd}).`
              );
            }
          }
        }
      }

      // 2. Check overlapping bookings (excluding this booking)
      let resolvedCapacity = 1;
      if (!targetStaffId && existing.marketplaceListingId) {
        const listing = await prisma.marketplaceListings.findFirst({
          where: { id: existing.marketplaceListingId, companyId },
          select: { totalCapacity: true },
        }).catch(() => null);
        if (listing?.totalCapacity && listing.totalCapacity > 1) {
          resolvedCapacity = listing.totalCapacity;
        }
      }

      const sameDayBookings = await prisma.serviceBooking.findMany({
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

      const overlapping = sameDayBookings.filter((b: any) => {
        const bStart = timeStringToMinutes(b.startTime);
        const bEnd = timeStringToMinutes(b.endTime) + (b.bufferTimeMinutes || 0);
        return newStart < bEnd && newEndWithBuffer > bStart;
      });

      if (targetStaffId && overlapping.length > 0) {
        throw new SlotConflictError(
          "Slot conflict: The selected staff member is already booked for this time window."
        );
      }
      if (!targetStaffId && overlapping.length >= resolvedCapacity) {
        throw new SlotConflictError(
          "Slot conflict: No capacity remaining for this time window."
        );
      }
    });

    updateData.bookingDate = dayStart;
    updateData.startTime = targetStartTime;
    updateData.endTime = newEndTimeStr;
  }

  const updated = await prisma.serviceBooking.update({
    where: { id: existing.id },
    data: updateData,
    include: {
      marketplaceListing: { select: { id: true, name: true, categoryAttributes: true } },
      assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
    },
  });

  // Backbar / consumable auto-deduction when treatment is completed (idempotent)
  if (
    toStatus === "COMPLETED" &&
    !prevHistory.some((h: any) => h?.reason === "BACKBAR_DEDUCTED")
  ) {
    try {
      const props =
        existing.propertyDetails && typeof existing.propertyDetails === "object"
          ? (existing.propertyDetails as Record<string, any>)
          : {};
      const listingAttrs =
        updated.marketplaceListing?.categoryAttributes &&
        typeof updated.marketplaceListing.categoryAttributes === "object"
          ? (updated.marketplaceListing.categoryAttributes as Record<string, any>)
          : {};
      const consumables: Array<{ productId: string; quantity: number }> = [
        ...(Array.isArray(props.backbarConsumables) ? props.backbarConsumables : []),
        ...(Array.isArray(listingAttrs.backbarConsumables) ? listingAttrs.backbarConsumables : []),
      ].filter((c) => c?.productId && Number(c.quantity) > 0);

      if (consumables.length > 0) {
        for (const item of consumables) {
          await prisma.inventoryItem.updateMany({
            where: { companyId, productId: item.productId, quantity: { gte: Number(item.quantity) } },
            data: { quantity: { decrement: Number(item.quantity) } },
          });
        }
        await prisma.serviceBooking.update({
          where: { id: existing.id },
          data: {
            auditHistory: [
              ...((updated.auditHistory as any[]) || []),
              {
                actorId: "SYSTEM",
                actorRole: "SYSTEM",
                fromStatus: toStatus,
                toStatus,
                reason: "BACKBAR_DEDUCTED",
                consumablesCount: consumables.length,
                timestamp: new Date().toISOString(),
              },
            ],
          },
        });
      }
    } catch (backbarErr) {
      console.warn("[BACKBAR_AUTO_DEDUCT_WARN]", backbarErr);
    }
  }

  // Notify staff / consumer
  NotificationService.publishEvent({
    companyId,
    eventType:
      toStatus === "CANCELLED" || toStatus === "REJECTED"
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

  invalidateBookingDashboardCache(companyId).catch(() => {});

  return updated;
}

