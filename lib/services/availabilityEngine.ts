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
 * - Minimum Notice & Today Past-Slot Filtering
 */

import prisma from "../../server/db/prismadb";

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
}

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

export async function calculateServiceAvailability({
  companyId,
  serviceId,
  staffId,
  resourceId,
  date,
  durationMinutes = 30,
  bufferTimeMinutes = 0,
}: AvailabilityRequest): Promise<{
  success: boolean;
  date: string;
  slots: TimeSlot[];
  staffMembers: Array<{ id: string; name: string; jobTitle: string }>;
  policy?: {
    durationMinutes: number;
    bufferTimeMinutes: number;
    totalCapacity: number;
  };
}> {
  const { valid, dayStart, dayEnd, dayOfWeek, normalizedDate } = parseDateBoundsUTC(date);
  if (!valid) {
    return { success: false, date, slots: [], staffMembers: [] };
  }

  // 0. Resolve service metadata & company policies
  let effectiveDuration = Math.max(10, Number(durationMinutes) || 30);
  let effectiveBuffer = Math.max(0, Number(bufferTimeMinutes) || 0);
  let parallelCapacity = 1;
  let minNoticeMinutes = 0;

  const [company, listing] = await Promise.all([
    (prisma.company.findUnique as any)({
      where: { id: companyId },
      select: { id: true, serviceBookingPolicies: true },
    }),
    serviceId && /^[0-9a-fA-F]{24}$/.test(serviceId)
      ? prisma.marketplaceListings.findFirst({
        where: { id: serviceId, companyId },
        select: {
          id: true,
          duration: true,
          totalCapacity: true,
          isAvailable: true,
          minNoticePeriod: true,
        },
      })
      : Promise.resolve(null),
  ]);

  if (!company) {
    return { success: false, date: normalizedDate, slots: [], staffMembers: [] };
  }

  if (listing) {
    if (listing.isAvailable === false) {
      return { success: true, date: normalizedDate, slots: [], staffMembers: [] };
    }
    const parsedDur = parseDurationStringToMinutes(listing.duration);
    if (parsedDur && durationMinutes === 30) {
      effectiveDuration = parsedDur;
    }
    if (listing.totalCapacity && listing.totalCapacity > 1) {
      parallelCapacity = listing.totalCapacity;
    }
    const parsedNotice = parseDurationStringToMinutes(listing.minNoticePeriod);
    if (parsedNotice) {
      minNoticeMinutes = parsedNotice;
    }
  }

  const policies = (company.serviceBookingPolicies as any) || {};
  if (policies.minNoticeHours && minNoticeMinutes === 0) {
    minNoticeMinutes = Number(policies.minNoticeHours) * 60;
  }

  // 1. Fetch active staff members, their schedule for dayOfWeek, and approved leave
  const staffQuery: any = {
    companyId,
    employmentStatus: "ACTIVE",
    isPosActive: true,
  };
  if (staffId && /^[0-9a-fA-F]{24}$/.test(staffId)) {
    staffQuery.id = staffId;
  }

  const [staffMembers, staffSchedules, approvedLeaves, approvedLeaveRequests, existingBookings, legacyAppointments] = await Promise.all([
    prisma.staffProfile.findMany({
      where: staffQuery,
      select: {
        id: true,
        userId: true,
        jobTitle: true,
        permissions: true,
        user: { select: { name: true } }, // Never select PII like email/phone here
      },
    }),
    prisma.staffSchedule.findMany({
      where: {
        companyId,
        dayOfWeek,
        ...(staffId && /^[0-9a-fA-F]{24}$/.test(staffId) ? { staffId } : {}),
      },
    }).catch(() => [] as any[]),
    prisma.staffLeave.findMany({
      where: {
        companyId,
        status: "APPROVED",
        startDate: { lte: dayEnd },
        endDate: { gte: dayStart },
      },
      select: { userId: true },
    }).catch(() => [] as Array<{ userId: string }>),
    prisma.leaveRequest.findMany({
      where: {
        companyId,
        status: "APPROVED",
        startDate: { lte: dayEnd },
        endDate: { gte: dayStart },
      },
      select: { userId: true },
    }).catch(() => [] as Array<{ userId: string }>),
    prisma.serviceBooking.findMany({
      where: {
        companyId,
        bookingDate: { gte: dayStart, lte: dayEnd },
        status: { notIn: ["CANCELLED", "REJECTED", "EXPIRED"] },
      },
      select: {
        id: true,
        assignedStaffId: true,
        resourceId: true,
        startTime: true,
        endTime: true,
        bufferTimeMinutes: true,
      },
    }),
    prisma.appointment.findMany({
      where: {
        companyId,
        date: { gte: dayStart, lte: dayEnd },
        status: { not: "CANCELED" },
      },
      select: {
        id: true,
        doctorId: true,
        date: true,
      },
    }),
  ]);

  const scheduleByStaffId = new Map<string, any>();
  for (const sched of staffSchedules) {
    if (!scheduleByStaffId.has(sched.staffId)) {
      scheduleByStaffId.set(sched.staffId, sched);
    }
  }

  const leaveUserIds = new Set([
    ...approvedLeaves.map((l) => l.userId),
    ...approvedLeaveRequests.map((l) => l.userId),
  ]);
  const activeBookableStaff = staffMembers.filter((s: any) => {
    if (s.userId && leaveUserIds.has(s.userId)) return false;
    if (serviceId && s.permissions && typeof s.permissions === "object") {
      const qualified = (s.permissions as any).qualifiedServiceIds;
      if (Array.isArray(qualified) && qualified.length > 0 && !qualified.includes(serviceId)) {
        return false;
      }
    }
    return true;
  });

  const staffList = activeBookableStaff.map((s) => ({
    id: s.id,
    name: s.user?.name || s.jobTitle || "Service Specialist",
    jobTitle: s.jobTitle,
  }));

  const defaultBusinessStart = timeStringToMinutes(policies.openTime || "09:00");
  const defaultBusinessEnd = timeStringToMinutes(policies.closeTime || "18:00");
  const slotInterval = Number(policies.slotIntervalMinutes) || 30;
  const totalBlockMinutes = effectiveDuration + effectiveBuffer;

  // Determine today cutoff for past slots + minNotice using tenant local timezone (default Africa/Nairobi UTC+3)
  const tzOffsetMinutes = Number(policies.timezoneOffsetMinutes ?? 180);
  const nowLocal = new Date(Date.now() + tzOffsetMinutes * 60_000);
  const todayLocalStr = nowLocal.toISOString().split("T")[0];
  const isToday = normalizedDate === todayLocalStr;
  const nowMinutesLocal = nowLocal.getUTCHours() * 60 + nowLocal.getUTCMinutes();

  const generatedSlots: TimeSlot[] = [];

  for (
    let currentMin = defaultBusinessStart;
    currentMin + effectiveDuration <= defaultBusinessEnd;
    currentMin += slotInterval
  ) {
    const slotStartStr = minutesToTimeString(currentMin);
    const slotEndMin = currentMin + effectiveDuration;
    const slotBlockedUntilMin = currentMin + totalBlockMinutes;
    const slotEndStr = minutesToTimeString(slotEndMin);

    if (isToday && currentMin < nowMinutesLocal + minNoticeMinutes) {
      continue;
    }

    if (resourceId) {
      const resourceBusy = existingBookings.some((b: any) => {
        if (b.resourceId !== resourceId) return false;
        const bStart = timeStringToMinutes(b.startTime);
        const bEnd = timeStringToMinutes(b.endTime) + (b.bufferTimeMinutes || 0);
        return currentMin < bEnd && slotBlockedUntilMin > bStart;
      });
      if (resourceBusy) {
        generatedSlots.push({
          startTime: slotStartStr,
          endTime: slotEndStr,
          available: false,
          remainingCapacity: 0,
        });
        continue;
      }
    }

    let isSlotAvailable = false;
    let remainingCapacity = 0;
    let eligibleStaffId: string | undefined = undefined;
    let eligibleStaffName: string | undefined = undefined;

    if (activeBookableStaff.length > 0) {
      let freeStaffCount = 0;
      let unassignedOverlapCount = 0;

      if (!staffId) {
        unassignedOverlapCount = existingBookings.filter((b: any) => {
          if (b.assignedStaffId) return false;
          const bStart = timeStringToMinutes(b.startTime);
          const bEnd = timeStringToMinutes(b.endTime) + (b.bufferTimeMinutes || 0);
          return currentMin < bEnd && slotBlockedUntilMin > bStart;
        }).length;
      }

      for (const staff of activeBookableStaff) {
        const schedule = scheduleByStaffId.get(staff.id);
        if (schedule) {
          // If explicitly marked not working on this day of week, skip
          if (!schedule.isWorking) {
            continue;
          }
          const shiftStartMin = timeStringToMinutes(schedule.startTime);
          const shiftEndMin = timeStringToMinutes(schedule.endTime);
          if (currentMin < shiftStartMin || slotEndMin > shiftEndMin) {
            continue;
          }
          if (schedule.breakStart && schedule.breakEnd) {
            const bStart = timeStringToMinutes(schedule.breakStart);
            const bEnd = timeStringToMinutes(schedule.breakEnd);
            if (currentMin < bEnd && slotBlockedUntilMin > bStart) {
              continue;
            }
          }
        }

        const hasStaffBookingConflict = existingBookings.some((b: any) => {
          if (b.assignedStaffId !== staff.id) return false;
          const bStart = timeStringToMinutes(b.startTime);
          const bEnd = timeStringToMinutes(b.endTime) + (b.bufferTimeMinutes || 0);
          return currentMin < bEnd && slotBlockedUntilMin > bStart;
        });

        if (!hasStaffBookingConflict) {
          freeStaffCount++;
          if (!eligibleStaffId) {
            eligibleStaffId = staff.id;
            eligibleStaffName = staff.user?.name || staff.jobTitle;
          }
        }
      }

      const netFreeStaff = Math.max(0, freeStaffCount - unassignedOverlapCount);
      if (netFreeStaff > 0) {
        isSlotAvailable = true;
        remainingCapacity = netFreeStaff;
      }
    } else if (staffMembers.length === 0) {
      // No staff profiles configured yet: use general business capacity
      const overlappingBookings = existingBookings.filter((b: any) => {
        const bStart = timeStringToMinutes(b.startTime);
        const bEnd = timeStringToMinutes(b.endTime) + (b.bufferTimeMinutes || 0);
        return currentMin < bEnd && slotBlockedUntilMin > bStart;
      }).length;

      const overlappingLegacy = legacyAppointments.filter((a) => {
        const appDate = new Date(a.date);
        const appMin = appDate.getUTCHours() * 60 + appDate.getUTCMinutes();
        return Math.abs(appMin - currentMin) < 30;
      }).length;

      const used = overlappingBookings + overlappingLegacy;
      remainingCapacity = Math.max(0, parallelCapacity - used);
      isSlotAvailable = remainingCapacity > 0;
    }

    generatedSlots.push({
      startTime: slotStartStr,
      endTime: slotEndStr,
      available: isSlotAvailable,
      remainingCapacity,
      staffId: eligibleStaffId,
      staffName: eligibleStaffName,
    });
  }

  return {
    success: true,
    date: normalizedDate,
    slots: generatedSlots,
    staffMembers: staffList,
    policy: {
      durationMinutes: effectiveDuration,
      bufferTimeMinutes: effectiveBuffer,
      totalCapacity: parallelCapacity,
    },
  };
}
