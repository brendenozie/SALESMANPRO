/**
 * lib/services/serviceLifecycle.ts
 *
 * Authoritative Service Booking Lifecycle Engine. Every booking is created, moved and closed here.
 * - One transaction per change, alone in writing that company's day (see dayGuard.ts)
 * - Slots are judged by the same `evaluateSlot` the public calendar uses
 * - Strict status transitions with an audit trail
 * - Job cards, the unpaid order and customer/staff updates follow the booking
 */

import { randomInt } from "crypto";
import prisma from "../../server/db/prismadb";
import {
  evaluateSlot,
  leastBusy,
  loadDayContext,
  minutesToTimeString,
  parseDateBoundsUTC,
  resolveBuffer,
  resolveDuration,
  timeStringToMinutes,
  type DayContext,
} from "./availabilityEngine";
import { normalizeBookingPolicies } from "./bookingPolicies";
import { readReturn, shiftReturn } from "./returnVisit";
import { withBookingDays } from "./dayGuard";
import { syncJobCardsFromBooking } from "./jobCardSync";
import { returnPackageVisit } from "../packages/packageFulfilment";
import { notifyAssignedStaff, queueUpdate, sendCustomerUpdates, type BookingEvent } from "./bookingNotifier";
import { NotificationService } from "../notifications/notificationService";
import { buildTenantCacheKey, cacheDel } from "../cache";

export async function invalidateBookingDashboardCache(companyId: string) {
  await Promise.allSettled([
    ...[{}, { range: "7d" }, { range: "30d" }, { range: "90d" }].map((k) =>
      cacheDel(buildTenantCacheKey(companyId, "booking", k))
    ),
    ...["7d", "30d", "90d", "month"].map((period) =>
      cacheDel(buildTenantCacheKey(companyId, "serviceprovider", { period }))
    ),
  ]);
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

/** The request itself is wrong. The message is safe to show. */
export class BookingInputError extends Error {
  statusCode = 400;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "BookingInputError";
    this.statusCode = statusCode;
  }
}

export const ALLOWED_BOOKING_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["REQUESTED", "PENDING_APPROVAL", "AWAITING_DEPOSIT", "CONFIRMED", "CANCELLED"],
  REQUESTED: ["PENDING_APPROVAL", "AWAITING_QUOTE", "AWAITING_DEPOSIT", "CONFIRMED", "REJECTED", "CANCELLED", "EXPIRED"],
  PENDING_APPROVAL: ["AWAITING_QUOTE", "AWAITING_DEPOSIT", "CONFIRMED", "REJECTED", "CANCELLED", "EXPIRED"],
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
  /** Apply opening hours, closed days and notice. Defaults to true for customers. */
  enforceHours?: boolean;
  /** For AWAITING_DEPOSIT: when an unpaid online hold stops blocking the slot. */
  holdExpiresAt?: Date | null;
  /** totalAmount came from the pricing engine, so add-on lines only describe it. */
  totalIsFinal?: boolean;
  /** Record it even though the time is taken, for bookings already promised offline. Pair with PENDING_APPROVAL. */
  allowOverlap?: boolean;
  items?: Array<{
    marketplaceListingId?: string | null;
    addonId?: string | null;
    title: string;
    quantity?: number;
    unitPrice: number;
    durationMinutes: number;
  }>;
}

const generateBookingReference = () => `BK-${randomInt(10_000_000, 100_000_000)}`;
const isObjectId = (v?: string | null): v is string => typeof v === "string" && /^[0-9a-fA-F]{24}$/.test(v);
const CUSTOMER_ROLES = new Set(["CUSTOMER", "CONSUMER", "CLIENT", "USER", "GUEST"]);
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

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
  if (["WALK_IN", "WALKIN", "COUNTER", "ADMIN"].includes(upper)) return "POS";
  return "WEBSITE";
}

const BOOKING_INCLUDE = {
  marketplaceListing: { select: { id: true, name: true, finalPrice: true, images: true, categoryAttributes: true } },
  assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
};

const auditEntry = (actorId: string, actorRole: string, fromStatus: string | null, toStatus: string, reason: string) => ({
  actorId,
  actorRole,
  fromStatus,
  toStatus,
  reason,
  timestamp: new Date().toISOString(),
});

/** Sends queued customer updates without holding up or failing the change that caused them. */
function deliverInBackground(booking: { id: string; companyId: string }) {
  sendCustomerUpdates(booking.id).catch((err) =>
    console.warn("[BOOKING_CUSTOMER_UPDATE]", booking.id, err?.message || err)
  );
  invalidateBookingDashboardCache(booking.companyId).catch(() => {});
}

function notifyAdmins(booking: any, input: { eventType: string; severity?: string; title: string; message: string; key: string }) {
  NotificationService.publishEvent({
    companyId: booking.companyId,
    eventType: input.eventType,
    scope: "STORE",
    severity: input.severity || "INFO",
    title: input.title,
    message: input.message,
    resourceType: "order",
    resourceId: booking.id,
    actionUrl: `/admin/appointments?bookingId=${booking.id}`,
    recipientPolicy: { type: "COMPANY_ADMINS" },
    idempotencyKey: input.key,
    metadata: { bookingId: booking.id, bookingReference: booking.bookingReference, status: booking.status },
  } as any).catch(() => {});
}

export async function createAuthoritativeServiceBooking(input: CreateBookingInput) {
  const {
    companyId,
    orderId,
    consumerId,
    customerEmail,
    vertical = "GENERAL_SERVICE",
    pricingModel = "FIXED",
    bookingDate,
    startTime,
    depositRequired = false,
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
  const customerName = String(input.customerName || "").trim();
  const customerPhone = String(input.customerPhone || "").trim();
  const byCustomer = CUSTOMER_ROLES.has(String(actorRole).toUpperCase());
  const enforceHours = input.enforceHours ?? (byCustomer && !isWalkIn);

  if (!customerName || !customerPhone) throw new BookingInputError("Customer name and phone are required.");
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(startTime || ""))) {
    throw new BookingInputError("Please choose a valid start time (HH:MM).");
  }
  const dateStr = bookingDate instanceof Date ? bookingDate.toISOString().slice(0, 10) : String(bookingDate || "");
  const { valid, dayStart, normalizedDate } = parseDateBoundsUTC(dateStr);
  if (!valid) throw new BookingInputError("Invalid bookingDate format");

  const listingId = input.marketplaceListingId || null;
  if (listingId && !isObjectId(listingId)) throw new BookingInputError("Unknown service.");
  const staffId = input.assignedStaffId || null;
  if (staffId && !isObjectId(staffId)) throw new BookingInputError("Unknown staff member.");
  const resourceId = input.resourceId || null;
  if (resourceId && !isObjectId(resourceId)) throw new BookingInputError("Unknown room or station.");

  const findDuplicate = (client: any) =>
    idempotencyKey
      ? client.serviceBooking.findFirst({ where: { companyId, idempotencyKey }, include: BOOKING_INCLUDE })
      : null;
  const existing = await findDuplicate(prisma);
  if (existing) return { booking: existing, alreadyExists: true };

  const outcome = await withBookingDays(companyId, [normalizedDate], async (tx: any) => {
    const dup = await findDuplicate(tx);
    if (dup) return { booking: dup, alreadyExists: true };

    const [company, listing, staff, resource] = await Promise.all([
      tx.company.findUnique({ where: { id: companyId }, select: { id: true, name: true, serviceBookingPolicies: true } }),
      listingId
        ? tx.marketplaceListings.findFirst({
            where: { id: listingId, companyId },
            select: { id: true, finalPrice: true, sellingPrice: true, status: true },
          })
        : null,
      staffId
        ? tx.staffProfile.findFirst({
            where: { id: staffId, companyId, employmentStatus: "ACTIVE" },
            select: { id: true, permissions: true },
          })
        : null,
      resourceId ? tx.serviceResource.findFirst({ where: { id: resourceId, companyId, isActive: true }, select: { id: true } }) : null,
    ]);
    if (!company) throw new BookingInputError("Business not found.", 404);
    if (listingId && !listing) {
      throw new BookingInputError("Referenced marketplace listing does not belong to this company");
    }
    if (byCustomer && listing?.status && ["INACTIVE", "DRAFT", "Draft", "REJECTED"].includes(listing.status)) {
      throw new BookingInputError("This service is no longer offered.", 409);
    }
    if (staffId && !staff) throw new BookingInputError("Assigned staff member is not active in this company");
    const qualified = (staff?.permissions as any)?.qualifiedServiceIds;
    if (listingId && Array.isArray(qualified) && qualified.length > 0 && !qualified.includes(listingId)) {
      throw new SlotConflictError("Selected staff member is not qualified for this service.");
    }
    if (resourceId && !resource) throw new BookingInputError("The selected room or station is not available.");

    const policies = normalizeBookingPolicies(company.serviceBookingPolicies);
    const ctx = (await loadDayContext({ companyId, serviceId: listingId, resourceId, date: normalizedDate }, tx)) as DayContext;

    const items = Array.isArray(input.items) ? input.items : [];
    const qty = (it: any) => Math.max(1, Number(it.quantity || 1));
    const itemsMinutes = items.reduce((sum, it) => sum + Math.max(0, Number(it.durationMinutes || 0)) * qty(it), 0);
    const itemsTotal = items.reduce((sum, it) => sum + Number(it.unitPrice || 0) * qty(it), 0);

    const startMinute = timeStringToMinutes(startTime);
    const askedMinutes =
      itemsMinutes || Number(input.durationMinutes) || (input.endTime ? timeStringToMinutes(input.endTime) - startMinute : 0);
    // Customers get at least the service's own length; staff may shorten a visit.
    const duration = byCustomer || !(askedMinutes > 0) ? resolveDuration(ctx, askedMinutes) : askedMinutes;
    const buffer = resolveBuffer(ctx, input.bufferTimeMinutes);
    if (startMinute + duration > 24 * 60) throw new BookingInputError("The appointment would run past midnight.");

    let assignee = staffId;
    // A walk-in is already in the building, so it is recorded even when the diary is full.
    if (!isWalkIn && !input.allowOverlap) {
      const decision = evaluateSlot(ctx, {
        startMinute,
        durationMinutes: duration,
        bufferMinutes: buffer,
        staffId,
        resourceId,
        enforceHours,
      });
      if (!decision.available) throw new SlotConflictError(`Slot conflict: ${decision.reason}`);
      if (!assignee && policies.autoAssignStaff) assignee = leastBusy(ctx, decision.freeStaffIds || []);
    }

    const listPrice = listing?.finalPrice || listing?.sellingPrice || 0;
    const price = Number(input.basePrice) || listPrice;
    const total = round2(itemsTotal > 0 && !input.totalIsFinal ? itemsTotal : totalAmount !== undefined ? Number(totalAmount) || 0 : price);

    // Enforce no-show deposit protection for repeat no-show storefront clients
    let needsDeposit = Boolean(depositRequired);
    if (!needsDeposit && byCustomer && !isWalkIn && !depositPaid && total > 0) {
      const priorNoShows = await tx.serviceBooking.count({ where: { companyId, customerPhone, status: "NO_SHOW" } });
      needsDeposit = priorNoShows >= 1;
    }
    const deposit = needsDeposit
      ? Math.min(total, Number(input.depositAmount) || round2((total * policies.depositPercent) / 100))
      : Number(input.depositAmount) || 0;

    const status =
      initialStatus ||
      (needsDeposit && !depositPaid
        ? "AWAITING_DEPOSIT"
        : policies.confirmationMode === "MANUAL" && !isWalkIn && byCustomer
          ? "PENDING_APPROVAL"
          : "CONFIRMED");
    const paid = depositPaid ? deposit || total : 0;

    const base = {
      companyId,
      customerName,
      customerPhone,
      bookingReference: generateBookingReference(),
      bookingDate: dayStart,
      startTime: minutesToTimeString(startMinute),
      marketplaceListing: null as any,
    };
    const named = listingId
      ? await tx.marketplaceListings.findFirst({ where: { id: listingId, companyId }, select: { name: true } })
      : null;
    const event: BookingEvent | null =
      isWalkIn || status === "AWAITING_DEPOSIT" ? null : status === "CONFIRMED" ? "CONFIRMED" : "RECEIVED";

    const booking = await tx.serviceBooking.create({
      data: {
        ...base,
        marketplaceListing: undefined,
        marketplaceListingId: listingId,
        orderId: orderId || null,
        consumerId: consumerId || null,
        assignedStaffId: assignee,
        resourceId,
        customerEmail: customerEmail || null,
        vertical: vertical as any,
        pricingModel: pricingModel as any,
        endTime: minutesToTimeString(startMinute + duration),
        durationMinutes: duration,
        bufferTimeMinutes: buffer,
        basePrice: price,
        depositRequired: needsDeposit,
        depositAmount: deposit,
        depositPaid: Boolean(depositPaid),
        totalAmount: total,
        amountPaid: paid,
        paymentStatus: paid > 0 && paid >= total ? "COMPLETED" : "PENDING",
        status: status as any,
        holdExpiresAt: status === "AWAITING_DEPOSIT" ? input.holdExpiresAt || null : null,
        channel: normalizeOrderChannel(channel) as any,
        isWalkIn: Boolean(isWalkIn),
        serviceLocationType,
        serviceAddress: serviceAddress || null,
        propertyDetails: propertyDetails || null,
        notes: notes || null,
        customerInstructions: customerInstructions || null,
        idempotencyKey: idempotencyKey || null,
        conversationId: conversationId || null,
        auditHistory: [
          auditEntry(actorId, actorRole, null, status, isWalkIn ? "Walk-in booking created" : `Booking created via ${channel}`),
        ],
        ...(event ? queueUpdate({ ...base, marketplaceListing: named }, event, company.name) : {}),
        ...(items.length > 0
          ? {
              items: {
                create: items.map((it) => ({
                  marketplaceListingId: it.marketplaceListingId || null,
                  addonId: it.addonId || null,
                  title: it.title,
                  quantity: qty(it),
                  unitPrice: Number(it.unitPrice || 0),
                  durationMinutes: Number(it.durationMinutes ?? 30),
                  totalPrice: round2(qty(it) * Number(it.unitPrice || 0)),
                })),
              },
            }
          : {}),
      } as any,
      include: BOOKING_INCLUDE,
    });
    return { booking, alreadyExists: false };
  });

  if (!outcome.alreadyExists) {
    const b: any = outcome.booking;
    const when = `${normalizedDate} at ${b.startTime}`;
    notifyAdmins(b, {
      eventType: "ORDER_CREATED",
      title: `New Service Booking (${b.bookingReference})`,
      message: `${customerName} booked ${b.marketplaceListing?.name || "a service"} for ${when}${b.status === "PENDING_APPROVAL" ? ". Approval needed" : ""}${b.assignedStaffId ? "" : ". Nobody is assigned yet"}.`,
      key: `notif-booking-created-${b.id}`,
    });
    if (b.assignedStaffId && b.status !== "AWAITING_DEPOSIT") {
      notifyAssignedStaff(b, `New appointment: ${when}`, `${customerName} - ${b.marketplaceListing?.name || "Service"}`, "created").catch(() => {});
    }
    deliverInBackground(b);
  }
  return outcome;
}

export interface TransitionInput {
  bookingId: string;
  companyId: string;
  toStatus: string;
  actorId: string;
  actorRole: string;
  reason?: string;
  /** undefined keeps the current person, null or "" clears it. */
  assignedStaffId?: string | null;
  newDate?: string;
  newStartTime?: string;
  /** Apply opening hours and notice, as for a customer. Staff may move bookings outside them. */
  enforceHours?: boolean;
}

export async function transitionServiceBookingStatus(params: TransitionInput) {
  const { bookingId, companyId, newDate } = params;
  const current = await prisma.serviceBooking.findFirst({ where: { id: bookingId, companyId } });
  if (!current) throw new BookingInputError("Booking not found for this tenant", 404);
  if (newDate && !parseDateBoundsUTC(newDate).valid) throw new BookingInputError("Invalid newDate");

  const day = (d: Date) => new Date(d).toISOString().slice(0, 10);
  const days = [day(current.bookingDate), ...(newDate ? [parseDateBoundsUTC(newDate).normalizedDate] : [])];
  const change = await withBookingDays(companyId, days, (tx) => applyTransition(tx, params));
  await afterTransition(change, params);
  return change.updated;
}

export interface TransitionChange {
  before: any;
  updated: any;
  moved: boolean;
  staffChanged: boolean;
}

/** The transition itself. The caller's transaction must already hold the booking's days. */
export async function applyTransition(tx: any, params: TransitionInput & { skipJobCards?: boolean }): Promise<TransitionChange> {
  const { bookingId, companyId, toStatus, actorId, actorRole, reason, assignedStaffId, newDate, newStartTime } = params;

  const existing = await tx.serviceBooking.findFirst({
    where: { id: bookingId, companyId },
    include: { company: { select: { name: true } }, marketplaceListing: { select: { name: true } } },
  });
  if (!existing) throw new BookingInputError("Booking not found for this tenant", 404);

  const allowed = ALLOWED_BOOKING_TRANSITIONS[existing.status] || [];
  if (toStatus !== existing.status && !allowed.includes(toStatus)) {
    throw new StateTransitionError(`Invalid status transition from ${existing.status} to ${toStatus}`);
  }

  const history = Array.isArray(existing.auditHistory) ? (existing.auditHistory as any[]) : [];
  const existingDate = new Date(existing.bookingDate).toISOString().slice(0, 10);
  const targetDate = newDate ? parseDateBoundsUTC(newDate).normalizedDate : existingDate;
  const targetStart = newStartTime || existing.startTime;
  const targetStaff = assignedStaffId !== undefined ? assignedStaffId || null : existing.assignedStaffId || null;
  const moved = targetDate !== existingDate || targetStart !== existing.startTime;
  const staffChanged = targetStaff !== (existing.assignedStaffId || null);

  if ((moved || staffChanged) && allowed.length === 0) {
    throw new StateTransitionError(`A ${existing.status.toLowerCase().replace(/_/g, " ")} booking cannot be changed.`);
  }
  if (newStartTime && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(newStartTime)) {
    throw new BookingInputError("Please choose a valid start time (HH:MM).");
  }
  if (targetStaff && !isObjectId(targetStaff)) throw new BookingInputError("Unknown staff member.");

  const assignee = staffChanged && targetStaff
    ? await tx.staffProfile.findFirst({ where: { id: targetStaff, companyId }, select: { jobTitle: true, user: { select: { name: true } } } })
    : null;
  // What changed, in words, for the booking's history.
  const changes = [
    toStatus !== existing.status ? `Status updated to ${toStatus}` : "",
    moved ? `Moved from ${existingDate} ${existing.startTime} to ${targetDate} ${targetStart}` : "",
    staffChanged ? (targetStaff ? `Assigned to ${assignee?.user?.name || assignee?.jobTitle || "staff"}` : "Nobody assigned") : "",
  ].filter(Boolean).join(". ");

  const data: any = {
    status: toStatus as any,
    auditHistory: [...history, auditEntry(actorId, actorRole, existing.status, toStatus, [reason, changes].filter(Boolean).join(": ") || `Status updated to ${toStatus}`)],
  };
  if (toStatus === "CANCELLED" || toStatus === "REJECTED") data.cancellationReason = reason || toStatus;
  if (toStatus !== "AWAITING_DEPOSIT") data.holdExpiresAt = null;
  if (staffChanged) data.assignedStaffId = targetStaff;

  if (moved || (staffChanged && targetStaff)) {
    const ctx = await loadDayContext(
      { companyId, serviceId: existing.marketplaceListingId, resourceId: existing.resourceId, date: targetDate, excludeBookingId: existing.id },
      tx
    );
    if (!ctx) throw new BookingInputError("Invalid newDate");
    const startMinute = timeStringToMinutes(targetStart);
    const duration = existing.durationMinutes || 30;
    const decision = evaluateSlot(ctx, {
      startMinute,
      durationMinutes: duration,
      bufferMinutes: existing.bufferTimeMinutes || 0,
      staffId: targetStaff,
      resourceId: existing.resourceId,
      enforceHours: params.enforceHours,
    });
    if (!decision.available) throw new SlotConflictError(`Slot conflict: ${decision.reason}`);
    if (moved) {
      data.bookingDate = ctx.dayStart;
      data.startTime = minutesToTimeString(startMinute);
      data.endTime = minutesToTimeString(startMinute + duration);
      const props = existing.propertyDetails && typeof existing.propertyDetails === "object" ? existing.propertyDetails : {};
      if (toStatus === "RESCHEDULE_REQUESTED") {
        // Kept so the business can decline the new time without losing the booking.
        data.propertyDetails = {
          ...props,
          previousSlot: (props as any).previousSlot || { date: existingDate, startTime: existing.startTime },
        };
      }
    }
  }
  if (existing.status === "RESCHEDULE_REQUESTED" && toStatus !== "RESCHEDULE_REQUESTED") {
    const { previousSlot: _settled, ...rest } = (existing.propertyDetails as any) || {};
    data.propertyDetails = rest;
  }

  const back = moved && targetDate !== existingDate ? readReturn(existing.propertyDetails) : null;
  if (back) {
    const owner = await tx.company.findUnique({ where: { id: companyId }, select: { serviceBookingPolicies: true } });
    data.propertyDetails = {
      ...(data.propertyDetails || (existing.propertyDetails as any)),
      returnVisit: shiftReturn(back, existingDate, targetDate, normalizeBookingPolicies(owner?.serviceBookingPolicies)),
    };
  }

  const event: BookingEvent | null =
    toStatus === "RESCHEDULE_REQUESTED" && moved
      ? "RESCHEDULE_RECEIVED"
      : toStatus === existing.status || toStatus === "CONFIRMED"
        ? moved
          ? "RESCHEDULED"
          : toStatus === "CONFIRMED" && toStatus !== existing.status
            ? "CONFIRMED"
            : null
        : ["CANCELLED", "REJECTED", "COMPLETED"].includes(toStatus)
          ? (toStatus as BookingEvent)
          : null;
  if (event) {
    const told = reason && ["CANCELLED", "REJECTED"].includes(event) && !CUSTOMER_ROLES.has(String(actorRole).toUpperCase());
    Object.assign(data, queueUpdate({ ...existing, ...data }, event, existing.company?.name || "", told ? `Reason: ${reason}` : undefined));
  }

  let updated = await tx.serviceBooking.update({ where: { id: existing.id }, data, include: BOOKING_INCLUDE });

  if (!params.skipJobCards) await syncJobCardsFromBooking(tx, updated, { id: actorId, role: actorRole });

  if (["CANCELLED", "REJECTED"].includes(toStatus) && existing.status !== toStatus && existing.customerPackageId) {
    await returnPackageVisit(tx, companyId, existing.id, actorId);
  }

  // An order nobody paid for goes with its booking. A paid one is kept for the refund decision.
  if (["CANCELLED", "REJECTED"].includes(toStatus) && existing.status !== toStatus && existing.orderId) {
    const order = await tx.customerOrder.findUnique({ where: { id: existing.orderId }, select: { id: true, paymentStatus: true, status: true } });
    if (order && !["COMPLETED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(String(order.paymentStatus)) && order.status !== "CANCELLED") {
      await tx.customerOrder.update({ where: { id: order.id }, data: { status: "CANCELLED", deliveryStatus: "Booking cancelled" } });
    }
  }

  // Backbar / consumable auto-deduction when treatment is completed (idempotent)
  if (toStatus === "COMPLETED" && !history.some((h: any) => h?.reason === "BACKBAR_DEDUCTED")) {
    const props = existing.propertyDetails && typeof existing.propertyDetails === "object" ? (existing.propertyDetails as any) : {};
    const attrs =
      updated.marketplaceListing?.categoryAttributes && typeof updated.marketplaceListing.categoryAttributes === "object"
        ? (updated.marketplaceListing.categoryAttributes as any)
        : {};
    const consumables: Array<{ productId: string; quantity: number }> = [
      ...(Array.isArray(props.backbarConsumables) ? props.backbarConsumables : []),
      ...(Array.isArray(attrs.backbarConsumables) ? attrs.backbarConsumables : []),
    ].filter((c) => isObjectId(c?.productId) && Number(c.quantity) > 0);
    for (const item of consumables) {
      await tx.inventoryItem.updateMany({
        where: { companyId, productId: item.productId, quantity: { gte: Number(item.quantity) } },
        data: { quantity: { decrement: Number(item.quantity) } },
      });
    }
    if (consumables.length > 0) {
      updated = await tx.serviceBooking.update({
        where: { id: existing.id },
        data: {
          auditHistory: [
            ...((updated.auditHistory as any[]) || []),
            { ...auditEntry("SYSTEM", "SYSTEM", toStatus, toStatus, "BACKBAR_DEDUCTED"), consumablesCount: consumables.length },
          ],
        },
        include: BOOKING_INCLUDE,
      });
    }
  }

  return { before: existing, updated, moved, staffChanged };
}

/** Notices for a committed transition. Never fails the change. */
export async function afterTransition(change: TransitionChange, params: Pick<TransitionInput, "actorRole" | "reason">) {
  const { before, updated, moved, staffChanged } = change;
  const version = Array.isArray(updated.auditHistory) ? updated.auditHistory.length : 0;
  const status = updated.status as string;
  const label = status.replace(/_/g, " ").toLowerCase();
  const when = `${new Date(updated.bookingDate).toISOString().slice(0, 10)} at ${updated.startTime}`;
  const ended = status === "CANCELLED" || status === "REJECTED";
  const statusChanged = before.status !== status;

  if (statusChanged || moved) {
    const paid = Number(updated.amountPaid) > 0 || updated.paymentStatus === "COMPLETED";
    notifyAdmins(updated, {
      eventType: ended ? "ORDER_CANCELLED" : status === "COMPLETED" ? "ORDER_FULFILLED" : "ORDER_UPDATED",
      severity: ended ? "WARNING" : "INFO",
      title: statusChanged ? `Booking ${label}` : "Booking moved",
      message: `${updated.bookingReference || "Booking"} for ${updated.customerName}, ${when}, is now ${label}.${ended && statusChanged && paid ? " It was paid: please decide on a refund." : ""}`,
      key: `notif-booking-${updated.id}-${status}-${version}`,
    });
  }

  const tell = (b: any, title: string, key: string) =>
    notifyAssignedStaff(b, title, `${updated.customerName} - ${updated.marketplaceListing?.name || "Service"}, ${when}`, `${key}-${version}`).catch(() => {});
  if (staffChanged && before.assignedStaffId) tell(before, "Appointment reassigned to someone else", "unassigned");
  if (staffChanged) tell(updated, `You have been assigned an appointment: ${when}`, "assigned");
  else if (moved) tell(updated, `Appointment moved to ${when}`, "moved");
  else if (statusChanged && ended) tell(updated, `Appointment cancelled: ${when}`, "cancelled");
  else if (statusChanged && status === "CONFIRMED") tell(updated, `Appointment confirmed: ${when}`, "confirmed");

  deliverInBackground(updated);
}

/** Cron: releases slots whose online payment never arrived, and tidies old day guards. */
export async function expireUnpaidHolds(limit = 200): Promise<{ expired: number }> {
  const stale = await prisma.serviceBooking.findMany({
    where: { status: "AWAITING_DEPOSIT", holdExpiresAt: { lte: new Date() } },
    select: { id: true, companyId: true },
    take: limit,
  });
  let expired = 0;
  for (const b of stale) {
    try {
      await transitionServiceBookingStatus({
        bookingId: b.id,
        companyId: b.companyId,
        toStatus: "EXPIRED",
        actorId: "SYSTEM",
        actorRole: "SYSTEM",
        reason: "Online payment was not completed in time",
      });
      expired++;
    } catch (err: any) {
      // Paid or cancelled in the meantime.
      if (!(err instanceof StateTransitionError)) console.warn("[BOOKING_HOLD_EXPIRY]", b.id, err?.message || err);
    }
  }
  await prisma.serviceDayGuard
    .deleteMany({ where: { updatedAt: { lt: new Date(Date.now() - 400 * 86_400_000) } } })
    .catch(() => {});
  return { expired };
}
