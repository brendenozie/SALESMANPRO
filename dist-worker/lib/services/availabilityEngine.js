"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateServiceAvailability = exports.parseDateBoundsUTC = exports.parseDurationStringToMinutes = exports.minutesToTimeString = exports.timeStringToMinutes = void 0;
const prismadb_1 = __importDefault(require("../../server/db/prismadb"));
function timeStringToMinutes(timeStr) {
    const parts = String(timeStr || "00:00").split(":");
    const hours = Number(parts[0]) || 0;
    const minutes = Number(parts[1]) || 0;
    return hours * 60 + minutes;
}
exports.timeStringToMinutes = timeStringToMinutes;
function minutesToTimeString(minutes) {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, minutes));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}
exports.minutesToTimeString = minutesToTimeString;
function parseDurationStringToMinutes(duration) {
    if (!duration)
        return null;
    const lower = duration.toLowerCase();
    let total = 0;
    const hrMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)/);
    const minMatch = lower.match(/(\d+)\s*(?:m|min|mins|minute|minutes)/);
    if (hrMatch)
        total += Math.round(parseFloat(hrMatch[1]) * 60);
    if (minMatch)
        total += parseInt(minMatch[1], 10);
    if (total > 0)
        return total;
    const rawNum = parseInt(lower, 10);
    return !isNaN(rawNum) && rawNum > 0 ? rawNum : null;
}
exports.parseDurationStringToMinutes = parseDurationStringToMinutes;
/**
 * Parses YYYY-MM-DD deterministically in UTC so server local timezone never shifts the day.
 */
function parseDateBoundsUTC(dateStr) {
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
exports.parseDateBoundsUTC = parseDateBoundsUTC;
async function calculateServiceAvailability({ companyId, serviceId, staffId, resourceId, date, durationMinutes = 30, bufferTimeMinutes = 0, }) {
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
        prismadb_1.default.company.findUnique({
            where: { id: companyId },
            select: { id: true, serviceBookingPolicies: true },
        }),
        serviceId && /^[0-9a-fA-F]{24}$/.test(serviceId)
            ? prismadb_1.default.marketplaceListings.findFirst({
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
    const policies = company.serviceBookingPolicies || {};
    if (policies.minNoticeHours && minNoticeMinutes === 0) {
        minNoticeMinutes = Number(policies.minNoticeHours) * 60;
    }
    // 1. Fetch active staff members, their schedule for dayOfWeek, and approved leave
    const staffQuery = {
        companyId,
        employmentStatus: "ACTIVE",
        isPosActive: true,
    };
    if (staffId && /^[0-9a-fA-F]{24}$/.test(staffId)) {
        staffQuery.id = staffId;
    }
    const [staffMembers, staffSchedules, approvedLeaves, approvedLeaveRequests, existingBookings, legacyAppointments] = await Promise.all([
        prismadb_1.default.staffProfile.findMany({
            where: staffQuery,
            select: {
                id: true,
                userId: true,
                jobTitle: true,
                user: { select: { name: true } }, // Never select PII like email/phone here
            },
        }),
        prismadb_1.default.staffSchedule.findMany({
            where: {
                companyId,
                dayOfWeek,
                ...(staffId && /^[0-9a-fA-F]{24}$/.test(staffId) ? { staffId } : {}),
            },
        }).catch(() => []),
        prismadb_1.default.staffLeave.findMany({
            where: {
                companyId,
                status: "APPROVED",
                startDate: { lte: dayEnd },
                endDate: { gte: dayStart },
            },
            select: { userId: true },
        }).catch(() => []),
        prismadb_1.default.leaveRequest.findMany({
            where: {
                companyId,
                status: "APPROVED",
                startDate: { lte: dayEnd },
                endDate: { gte: dayStart },
            },
            select: { userId: true },
        }).catch(() => []),
        prismadb_1.default.serviceBooking.findMany({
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
        prismadb_1.default.appointment.findMany({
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
    const scheduleByStaffId = new Map();
    for (const sched of staffSchedules) {
        if (!scheduleByStaffId.has(sched.staffId)) {
            scheduleByStaffId.set(sched.staffId, sched);
        }
    }
    const leaveUserIds = new Set([
        ...approvedLeaves.map((l) => l.userId),
        ...approvedLeaveRequests.map((l) => l.userId),
    ]);
    const activeBookableStaff = staffMembers.filter((s) => !s.userId || !leaveUserIds.has(s.userId));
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
    const generatedSlots = [];
    for (let currentMin = defaultBusinessStart; currentMin + effectiveDuration <= defaultBusinessEnd; currentMin += slotInterval) {
        const slotStartStr = minutesToTimeString(currentMin);
        const slotEndMin = currentMin + effectiveDuration;
        const slotBlockedUntilMin = currentMin + totalBlockMinutes;
        const slotEndStr = minutesToTimeString(slotEndMin);
        if (isToday && currentMin < nowMinutesLocal + minNoticeMinutes) {
            continue;
        }
        if (resourceId) {
            const resourceBusy = existingBookings.some((b) => {
                if (b.resourceId !== resourceId)
                    return false;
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
        let eligibleStaffId = undefined;
        let eligibleStaffName = undefined;
        if (activeBookableStaff.length > 0) {
            let freeStaffCount = 0;
            let unassignedOverlapCount = 0;
            if (!staffId) {
                unassignedOverlapCount = existingBookings.filter((b) => {
                    if (b.assignedStaffId)
                        return false;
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
                const hasStaffBookingConflict = existingBookings.some((b) => {
                    if (b.assignedStaffId !== staff.id)
                        return false;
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
        }
        else if (staffMembers.length === 0) {
            // No staff profiles configured yet: use general business capacity
            const overlappingBookings = existingBookings.filter((b) => {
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
exports.calculateServiceAvailability = calculateServiceAvailability;
