/**
 * lib/services/availabilityEngine.ts
 *
 * Core Availability Engine for Multi-Vertical Service Businesses in SalesmanPro.
 * Computes real-time available booking slots factoring in:
 * - Service catalogue metadata (marketplaceListings duration, capacity, availability)
 * - Business Operating Hours & Configurable Booking Policies
 * - Staff Weekly Working Shifts (including explicit non-working days)
 * - Staff Break Times
 * - Approved Staff Leave (StaffLeave)
 * - Existing Confirmed/In-Progress Bookings & Legacy Appointments
 * - Service Duration + Buffer Times
 * - Minimum Notice, Past Dates and Closed Days
 *
 * The public calendar and the booking writer both decide through `evaluateSlot`, so a slot that is
 * shown as free is judged by the same rules when it is booked.
 */

import prisma from "../../server/db/prismadb";
import { businessNow, normalizeBookingPolicies, type ServiceBookingPolicies } from "./bookingPolicies";

export interface TimeSlot {
  startTime: string; // "09:00"
  endTime: string;   // "09:45"
  available: boolean;
  remainingCapacity: number;
  staffId?: string;
  staffName?: string;
}

export interface AvailabilityRequest {
  companyId: string;
  serviceId?: string;           // Optional marketplaceListingId
  staffId?: string;             // Optional specific staff requested
  resourceId?: string;          // Optional physical resource (chair, bay, room)
  date: string;                 // "YYYY-MM-DD"
  durationMinutes?: number;     // e.g. 45
  bufferTimeMinutes?: number;   // e.g. 15
  excludeBookingId?: string;    // When moving a booking, ignore the time it holds now
}

/** Staff take bookings unless the business has said otherwise, e.g. for a cashier. */
export const takesBookings = (permissions: unknown): boolean =>
  !(permissions && typeof permissions === "object" && (permissions as any).takesBookings === false);

export function timeStringToMinutes(timeStr: string): number {
  const parts = String(timeStr || "00:00").split(":");
  const hours = Number(parts[0]) || 0;
  const minutes = Number(parts[1]) || 0;
  return hours * 60 + minutes;
}

export function minutesToTimeString(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

export function parseDurationStringToMinutes(duration?: string | null): number | null {
  if (!duration) return null;
  const lower = duration.toLowerCase();
  let total = 0;
  const hrMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)/);
  const minMatch = lower.match(/(\d+)\s*(?:m|min|mins|minute|minutes)/);
  const dayMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:d|day|days)\b/);
  const weekMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:w|wk|wks|week|weeks)\b/);
  if (dayMatch) total += Math.round(parseFloat(dayMatch[1]) * 1440);
  if (weekMatch) total += Math.round(parseFloat(weekMatch[1]) * 7 * 1440);
  if (hrMatch) total += Math.round(parseFloat(hrMatch[1]) * 60);
  if (minMatch) total += parseInt(minMatch[1], 10);
  if (total > 0) return total;
  const rawNum = parseInt(lower, 10);
  return !isNaN(rawNum) && rawNum > 0 ? rawNum : null;
}

/**
 * Parses YYYY-MM-DD deterministically in UTC so server local timezone never shifts the day.
 */
export function parseDateBoundsUTC(dateStr: string): {
  valid: boolean;
  dayStart: Date;
  dayEnd: Date;
  dayOfWeek: number;
  normalizedDate: string;
} {
  const match = String(dateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const dayStart = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    const dayEnd = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    return {
      valid: !isNaN(dayStart.getTime()),
      dayStart,
      dayEnd,
      dayOfWeek: dayStart.getUTCDay(),
      normalizedDate: `${match[1]}-${match[2]}-${match[3]}`,
    };
  }
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) {
    const now = new Date();
    return { valid: false, dayStart: now, dayEnd: now, dayOfWeek: now.getUTCDay(), normalizedDate: dateStr };
  }
  const y = parsed.getUTCFullYear();
  const m = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  const d = String(parsed.getUTCDate()).padStart(2, "0");
  const dayStart = new Date(Date.UTC(y, parsed.getUTCMonth(), parsed.getUTCDate(), 0, 0, 0, 0));
  const dayEnd = new Date(Date.UTC(y, parsed.getUTCMonth(), parsed.getUTCDate(), 23, 59, 59, 999));
  return {
    valid: true,
    dayStart,
    dayEnd,
    dayOfWeek: dayStart.getUTCDay(),
    normalizedDate: `${y}-${m}-${d}`,
  };
}

const isObjectId = (value?: string | null): value is string =>
  typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value);

/** Statuses that never occupy time. */
export const NON_BLOCKING_STATUSES = ["CANCELLED", "REJECTED", "EXPIRED", "NO_SHOW"];

interface BusyBooking {
  id: string;
  assignedStaffId?: string | null;
  resourceId?: string | null;
  startTime: string;
  endTime: string;
  bufferTimeMinutes?: number | null;
  status?: string;
  holdExpiresAt?: Date | null;
}

export interface DayContext {
  date: string;
  dayStart: Date;
  dayEnd: Date;
  dayOfWeek: number;
  policies: ServiceBookingPolicies;
  listing: {
    id: string;
    duration: string | null;
    totalCapacity: number | null;
    isAvailable: boolean | null;
    minNoticePeriod: string | null;
    maxBookingAhead?: string | null;
    availabilityStart?: Date | null;
    availabilityEnd?: Date | null;
    status?: string | null;
  } | null;
  /** Whether the company has any bookable staff at all. */
  hasStaff: boolean;
  /** Active, qualified and not on leave that day. */
  staff: Array<{ id: string; name: string; jobTitle: string }>;
  schedules: Map<string, any>;
  bookings: BusyBooking[];
  legacyAppointments: Array<{ date: Date }>;
  resourceCapacity: number;
}

type Client = any;

/** Loads everything needed to judge a day. Pass the transaction client when booking. */
export async function loadDayContext(
  input: { companyId: string; serviceId?: string | null; resourceId?: string | null; date: string; excludeBookingId?: string },
  client: Client = prisma
): Promise<DayContext | null> {
  const { companyId, serviceId, resourceId, excludeBookingId } = input;
  const { valid, dayStart, dayEnd, dayOfWeek, normalizedDate } = parseDateBoundsUTC(input.date);
  if (!valid) return null;

  // A failed lookup must fail the request. Treating it as "no leave" or "no shift" would offer
  // time that does not exist.
  const [company, listing, staffMembers, staffSchedules, approvedLeaves, approvedLeaveRequests, bookings, legacyAppointments, resource] =
    await Promise.all([
      client.company.findUnique({ where: { id: companyId }, select: { id: true, serviceBookingPolicies: true } }),
      isObjectId(serviceId)
        ? client.marketplaceListings.findFirst({
            where: { id: serviceId, companyId },
            select: { id: true, duration: true, totalCapacity: true, isAvailable: true, minNoticePeriod: true, maxBookingAhead: true, availabilityStart: true, availabilityEnd: true, status: true },
          })
        : null,
      client.staffProfile.findMany({
        where: { companyId, employmentStatus: "ACTIVE", isPosActive: true },
        select: {
          id: true,
          userId: true,
          jobTitle: true,
          permissions: true,
          user: { select: { name: true } }, // Never select PII like email/phone here
        },
      }),
      client.staffSchedule.findMany({ where: { companyId, dayOfWeek } }),
      client.staffLeave.findMany({
        where: { companyId, status: "APPROVED", startDate: { lte: dayEnd }, endDate: { gte: dayStart } },
        select: { userId: true },
      }),
      client.leaveRequest.findMany({
        where: { companyId, status: "APPROVED", startDate: { lte: dayEnd }, endDate: { gte: dayStart } },
        select: { userId: true },
      }),
      client.serviceBooking.findMany({
        where: {
          companyId,
          bookingDate: { gte: dayStart, lte: dayEnd },
          status: { notIn: NON_BLOCKING_STATUSES },
          ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        },
        select: {
          id: true,
          assignedStaffId: true,
          resourceId: true,
          startTime: true,
          endTime: true,
          bufferTimeMinutes: true,
          status: true,
          holdExpiresAt: true,
        },
      }),
      client.appointment.findMany({
        where: { companyId, date: { gte: dayStart, lte: dayEnd }, status: { not: "CANCELED" } },
        select: { id: true, doctorId: true, date: true },
      }),
      isObjectId(resourceId)
        ? client.serviceResource.findFirst({ where: { id: resourceId, companyId, isActive: true }, select: { capacity: true } })
        : null,
    ]);

  if (!company) return null;

  const bookable = staffMembers.filter((s: any) => takesBookings(s.permissions));
  const schedules = new Map<string, any>();
  for (const sched of staffSchedules) {
    if (!schedules.has(sched.staffId)) schedules.set(sched.staffId, sched);
  }
  const onLeave = new Set([...approvedLeaves, ...approvedLeaveRequests].map((l: any) => l.userId));
  const staff = bookable.filter((s: any) => {
    if (s.userId && onLeave.has(s.userId)) return false;
    const qualified = s.permissions && typeof s.permissions === "object" ? s.permissions.qualifiedServiceIds : null;
    return !(serviceId && Array.isArray(qualified) && qualified.length > 0 && !qualified.includes(serviceId));
  });

  const now = Date.now();
  return {
    date: normalizedDate,
    dayStart,
    dayEnd,
    dayOfWeek,
    policies: normalizeBookingPolicies({ minNoticeMinutes: 0, ...((company.serviceBookingPolicies as any) || {}) }),
    listing,
    hasStaff: bookable.length > 0,
    staff: staff.map((s: any) => ({
      id: s.id,
      name: s.user?.name || s.jobTitle || "Service Specialist",
      jobTitle: s.jobTitle,
    })),
    schedules,
    // An unpaid online hold stops blocking the slot once it runs out.
    bookings: bookings.filter(
      (b: any) =>
        b.id !== excludeBookingId &&
        !(b.status === "AWAITING_DEPOSIT" && b.holdExpiresAt && new Date(b.holdExpiresAt).getTime() <= now)
    ),
    legacyAppointments,
    resourceCapacity: Math.max(1, Number(resource?.capacity) || 1),
  };
}

/** Service length: the listing's own duration is the minimum; a longer request (add-ons) is respected. */
export function resolveDuration(ctx: DayContext, requested?: number | null): number {
  const listed = parseDurationStringToMinutes(ctx.listing?.duration) || 0;
  const asked = Number(requested) || 0;
  // Durations of a day or more describe turnaround ("2 days"), not time in a chair.
  const base = listed > 0 && listed < 24 * 60 ? listed : 0;
  return Math.max(10, Math.max(base, asked) || 30);
}

export function resolveBuffer(ctx: DayContext, requested?: number | null): number {
  return Math.max(0, Number(requested) || 0, ctx.policies.defaultBufferMinutes);
}

export interface SlotQuery {
  startMinute: number;
  durationMinutes: number;
  bufferMinutes: number;
  staffId?: string | null;
  resourceId?: string | null;
  /** Opening hours, closed days, notice and past times. Staff may book outside these. */
  enforceHours?: boolean;
}

export interface SlotDecision {
  available: boolean;
  remainingCapacity: number;
  staffId?: string;
  staffName?: string;
  /** Everyone who could take it. */
  freeStaffIds?: string[];
  reason?: string;
}

const no = (reason: string): SlotDecision => ({ available: false, remainingCapacity: 0, reason });

function closedReason(ctx: DayContext): string | null {
  const day = (d?: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : null);
  const from = day(ctx.listing?.availabilityStart);
  const to = day(ctx.listing?.availabilityEnd);
  if (from && ctx.date < from) return `This service starts on ${from}.`;
  if (to && ctx.date > to) return "This service is no longer offered on this date.";
  if (ctx.policies.closedDays.includes(ctx.dayOfWeek)) return "The business is closed on this day.";
  if (ctx.policies.closedDates.includes(ctx.date)) return "The business is closed on this date.";
  return null;
}

function noticeReason(ctx: DayContext, startMinute: number): string | null {
  const now = businessNow(ctx.policies);
  const dayDiff = Math.round((Date.parse(ctx.date) - Date.parse(now.date)) / 86_400_000);
  const minutesAway = dayDiff * 1440 + startMinute - now.minutes;
  if (minutesAway < 0) return "This time has already passed.";
  const notice = parseDurationStringToMinutes(ctx.listing?.minNoticePeriod) || ctx.policies.minNoticeMinutes;
  if (minutesAway < notice) return "This time is too soon. Please pick a later slot.";
  const ahead = parseDurationStringToMinutes(ctx.listing?.maxBookingAhead);
  // A bare number here means days. Anything under a day would leave nothing to book.
  const limit = ahead && ahead < 1440 && /^\s*\d+\s*$/.test(String(ctx.listing?.maxBookingAhead)) ? ahead * 1440 : ahead;
  if (limit && limit >= 1440 && minutesAway > limit) return "This date is too far ahead to book yet.";
  return null;
}

/** The single decision on whether a slot can be booked. */
export function evaluateSlot(ctx: DayContext, q: SlotQuery): SlotDecision {
  const start = q.startMinute;
  const end = start + q.durationMinutes;
  const blockedUntil = end + q.bufferMinutes;

  if (q.enforceHours) {
    if (ctx.listing?.isAvailable === false) return no("This service is not taking bookings right now.");
    const blocked = closedReason(ctx) || noticeReason(ctx, start);
    if (blocked) return no(blocked);
    if (start < timeStringToMinutes(ctx.policies.openTime) || end > timeStringToMinutes(ctx.policies.closeTime)) {
      return no(`Outside opening hours (${ctx.policies.openTime} to ${ctx.policies.closeTime}).`);
    }
  }

  const overlapping = ctx.bookings.filter((b) => {
    const bStart = timeStringToMinutes(b.startTime);
    const bEnd = timeStringToMinutes(b.endTime) + (b.bufferTimeMinutes || 0);
    return start < bEnd && blockedUntil > bStart;
  });

  if (q.resourceId && overlapping.filter((b) => b.resourceId === q.resourceId).length >= ctx.resourceCapacity) {
    return no("The selected room or station is already in use at this time.");
  }

  if (!ctx.hasStaff) {
    // No staff profiles configured yet: use general business capacity
    const legacy = ctx.legacyAppointments.filter((a) => {
      const d = new Date(a.date);
      return Math.abs(d.getUTCHours() * 60 + d.getUTCMinutes() - start) < 30;
    }).length;
    const remaining = Math.max(0, Math.max(1, ctx.listing?.totalCapacity || 1) - overlapping.length - legacy);
    return remaining > 0
      ? { available: true, remainingCapacity: remaining }
      : no("No capacity remaining for this time window.");
  }

  const whyNot = (id: string): string | null => {
    const shift = ctx.schedules.get(id);
    if (shift) {
      if (!shift.isWorking) return "is not scheduled to work on this day";
      if (start < timeStringToMinutes(shift.startTime) || end > timeStringToMinutes(shift.endTime)) {
        return `works ${shift.startTime} to ${shift.endTime} on this day`;
      }
      if (
        shift.breakStart &&
        shift.breakEnd &&
        start < timeStringToMinutes(shift.breakEnd) &&
        end > timeStringToMinutes(shift.breakStart)
      ) {
        return `is on a break from ${shift.breakStart} to ${shift.breakEnd}`;
      }
    }
    return overlapping.some((b) => b.assignedStaffId === id) ? "is already booked for this time window" : null;
  };

  const free = ctx.staff.filter((s) => !whyNot(s.id));
  // Bookings nobody is assigned to yet will each need one of the free people.
  const unassigned = overlapping.filter((b) => !b.assignedStaffId).length;
  const remaining = Math.max(0, free.length - unassigned);

  if (q.staffId) {
    const chosen = ctx.staff.find((s) => s.id === q.staffId);
    if (!chosen) return no("The selected staff member is not available for this service on this date.");
    const reason = whyNot(chosen.id);
    if (reason) return no(`The selected staff member ${reason}.`);
    return remaining > 0
      ? { available: true, remainingCapacity: 1, staffId: chosen.id, staffName: chosen.name }
      : no("No capacity remaining for this time window.");
  }

  return remaining > 0
    ? { available: true, remainingCapacity: remaining, staffId: free[0].id, staffName: free[0].name, freeStaffIds: free.map((s) => s.id) }
    : no("No capacity remaining for this time window.");
}

/** Of the people who are free, the one with the least booked that day. Ties keep the usual order. */
export function leastBusy(ctx: DayContext, staffIds: string[]): string | null {
  const minutes = (id: string) =>
    ctx.bookings
      .filter((b) => b.assignedStaffId === id)
      .reduce((sum, b) => sum + timeStringToMinutes(b.endTime) - timeStringToMinutes(b.startTime), 0);
  return staffIds.reduce<string | null>((best, id) => (best === null || minutes(id) < minutes(best) ? id : best), null);
}

export async function calculateServiceAvailability({
  companyId,
  serviceId,
  staffId,
  resourceId,
  date,
  durationMinutes,
  bufferTimeMinutes,
  excludeBookingId,
}: AvailabilityRequest): Promise<{
  success: boolean;
  date: string;
  slots: TimeSlot[];
  staffMembers: Array<{ id: string; name: string; jobTitle: string }>;
  closedReason?: string;
  policy?: {
    durationMinutes: number;
    bufferTimeMinutes: number;
    totalCapacity: number;
  };
}> {
  const ctx = await loadDayContext({ companyId, serviceId, resourceId, date, excludeBookingId });
  if (!ctx) return { success: false, date, slots: [], staffMembers: [] };

  const duration = resolveDuration(ctx, durationMinutes);
  const buffer = resolveBuffer(ctx, bufferTimeMinutes);
  const policy = {
    durationMinutes: duration,
    bufferTimeMinutes: buffer,
    totalCapacity: Math.max(1, ctx.listing?.totalCapacity || 1),
  };
  const requestedStaff = isObjectId(staffId) ? staffId : null;
  const closed =
    closedReason(ctx) ||
    (ctx.date < businessNow(ctx.policies).date ? "This date has passed." : null) ||
    (ctx.listing?.isAvailable === false ? "This service is not taking bookings right now." : null);
  if (closed) {
    return { success: true, date: ctx.date, slots: [], staffMembers: ctx.staff, closedReason: closed, policy };
  }

  const open = timeStringToMinutes(ctx.policies.openTime);
  const close = timeStringToMinutes(ctx.policies.closeTime);
  const slots: TimeSlot[] = [];
  for (let minute = open; minute + duration <= close; minute += ctx.policies.slotIntervalMinutes) {
    if (noticeReason(ctx, minute)) continue;
    const decision = evaluateSlot(ctx, {
      startMinute: minute,
      durationMinutes: duration,
      bufferMinutes: buffer,
      staffId: requestedStaff,
      resourceId,
      enforceHours: true,
    });
    slots.push({
      startTime: minutesToTimeString(minute),
      endTime: minutesToTimeString(minute + duration),
      available: decision.available,
      remainingCapacity: decision.remainingCapacity,
      staffId: decision.staffId,
      staffName: decision.staffName,
    });
  }

  return { success: true, date: ctx.date, slots, staffMembers: ctx.staff, policy };
}
