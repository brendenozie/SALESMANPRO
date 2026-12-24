/**
 * tests/booking-dashboard-audit.test.ts
 *
 * Verifies the Booking & Appointments Command Center aggregation engine:
 * - Real ServiceBookingStatus triage (REQUESTED, PENDING_APPROVAL, CONFIRMED, COMPLETED, CANCELLED, NO_SHOW)
 * - Payment reconciliation (Payment records, refunds, deposits, unpaid outstanding balances)
 * - Staff scheduling conflict detection for today's appointments
 * - Staff availability & approved leave integration
 * - Conversion rate, completion rate, and Average Booking Value math
 */

import assert from "node:assert";
import prisma from "../server/db/prismadb";
import { getBookingDashboardData } from "../lib/multi-vertical-dashboard-service";
import { businessNow, DEFAULT_BOOKING_POLICIES } from "../lib/services/bookingPolicies";
import { transitionServiceBookingStatus, SlotConflictError } from "../lib/services/serviceLifecycle";

async function run() {
  const today = new Date(`${businessNow(DEFAULT_BOOKING_POLICIES).date}T00:00:00.000Z`);
  const todayUtcMidnight = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), 0, 0, 0, 0)
  );
  const yesterdayUtcMidnight = new Date(todayUtcMidnight);
  yesterdayUtcMidnight.setUTCDate(yesterdayUtcMidnight.getUTCDate() - 1);

  const companyId = "65f000000000000000000001";
  const staffA = "65f000000000000000000011";
  const staffB = "65f000000000000000000012";

  const mockBookings = [
    // 1. Today, CONFIRMED, Paid via Payment record with partial refund (1000 - 200 = 800)
    {
      id: "65f000000000000000000101",
      bookingReference: "BK-101",
      customerName: "Alice",
      customerPhone: "0700000001",
      customerEmail: "alice@example.com",
      status: "CONFIRMED",
      paymentStatus: "PARTIALLY_REFUNDED",
      durationMinutes: 60,
      bookingDate: todayUtcMidnight,
      startTime: "10:00",
      endTime: "11:00",
      totalAmount: 1000,
      basePrice: 1000,
      depositPaid: false,
      depositAmount: 0,
      assignedStaffId: staffA,
      assignedStaff: { id: staffA, jobTitle: "Stylist", user: { name: "Jane" } },
      marketplaceListing: { id: "svc1", name: "Haircut" },
      order: {
        id: "ord1",
        // The relation's real name. A wrong one here once hid a dashboard that showed no bookings at all.
        Payment: [{ amount: 1000, refundAmount: 200, status: "PARTIALLY_REFUNDED" }],
      },
      channel: "WEBSITE",
      isWalkIn: false,
      auditHistory: [{ reason: "REMINDER_SENT_24H", timestamp: todayUtcMidnight.toISOString() }],
      createdAt: todayUtcMidnight,
    },
    // 2. Today, CONFIRMED, overlapping with #1 on staffA -> conflict! Unpaid (outstanding 500)
    {
      id: "65f000000000000000000102",
      bookingReference: "BK-102",
      customerName: "Bob",
      customerPhone: "0700000002",
      status: "CONFIRMED",
      paymentStatus: "PENDING",
      durationMinutes: 30,
      bookingDate: todayUtcMidnight,
      startTime: "10:30",
      endTime: "11:00",
      totalAmount: 500,
      basePrice: 500,
      depositPaid: false,
      depositAmount: 0,
      assignedStaffId: staffA,
      assignedStaff: { id: staffA, jobTitle: "Stylist", user: { name: "Jane" } },
      marketplaceListing: { id: "svc2", name: "Beard Trim" },
      order: null,
      channel: "POS",
      isWalkIn: true,
      createdAt: todayUtcMidnight,
    },
    // 3. Today, REQUESTED (pending approval), deposit paid (300 of 1200 -> outstanding 900)
    {
      id: "65f000000000000000000103",
      bookingReference: "BK-103",
      customerName: "Carol",
      customerPhone: "0700000003",
      status: "REQUESTED",
      paymentStatus: "PENDING",
      durationMinutes: 45,
      bookingDate: todayUtcMidnight,
      startTime: "14:00",
      endTime: "14:45",
      totalAmount: 1200,
      basePrice: 1200,
      depositPaid: true,
      depositAmount: 300,
      assignedStaffId: staffB,
      assignedStaff: { id: staffB, jobTitle: "Barber", user: { name: "Mark" } },
      marketplaceListing: { id: "svc1", name: "Haircut" },
      order: null,
      channel: "WHATSAPP",
      isWalkIn: false,
      createdAt: todayUtcMidnight,
    },
    // 4. Yesterday, COMPLETED, full payment (1500)
    {
      id: "65f000000000000000000104",
      bookingReference: "BK-104",
      customerName: "Dave",
      customerPhone: "0700000004",
      status: "COMPLETED",
      paymentStatus: "COMPLETED",
      durationMinutes: 60,
      bookingDate: yesterdayUtcMidnight,
      startTime: "09:00",
      endTime: "10:00",
      totalAmount: 1500,
      basePrice: 1500,
      depositPaid: false,
      depositAmount: 0,
      assignedStaffId: staffA,
      assignedStaff: { id: staffA, jobTitle: "Stylist", user: { name: "Jane" } },
      marketplaceListing: { id: "svc3", name: "Spa Facial" },
      order: null,
      channel: "WEBSITE",
      isWalkIn: false,
      createdAt: yesterdayUtcMidnight,
    },
    // 5. Yesterday, NO_SHOW, unpaid (must NOT count as revenue, must count as noShow)
    {
      id: "65f000000000000000000105",
      bookingReference: "BK-105",
      customerName: "Eve",
      customerPhone: "0700000005",
      status: "NO_SHOW",
      paymentStatus: "PENDING",
      durationMinutes: 30,
      bookingDate: yesterdayUtcMidnight,
      startTime: "11:00",
      endTime: "11:30",
      totalAmount: 700,
      basePrice: 700,
      depositPaid: false,
      depositAmount: 0,
      assignedStaffId: staffB,
      assignedStaff: { id: staffB, jobTitle: "Barber", user: { name: "Mark" } },
      marketplaceListing: { id: "svc2", name: "Beard Trim" },
      order: null,
      channel: "WEBSITE",
      isWalkIn: false,
      createdAt: yesterdayUtcMidnight,
    },
  ];

  // Stub Prisma methods used by getBookingDashboardData
  (prisma as any).company = {
    findUnique: async () => ({ currency: "KES", name: "Test Salon" }),
  };
  (prisma as any).serviceBooking = {
    findMany: async (q: any) => (q?.distinct ? [{ customerPhone: "0700000004" }] : [...mockBookings].reverse()),
  };
  (prisma as any).client = { count: async () => 3 };
  (prisma as any).consumer = { count: async () => 12 };
  (prisma as any).marketplaceListings = {
    count: async () => 4,
    findMany: async () => [
      { id: "svc1", name: "Haircut", sellingPrice: 1000, finalPrice: 1000, hourlyRate: 0, duration: "60" },
    ],
  };
  (prisma as any).staffProfile = {
    findMany: async () => [
      { id: staffA, userId: "user-a", jobTitle: "Stylist", user: { name: "Jane" } },
      { id: staffB, userId: "user-b", jobTitle: "Barber", user: { name: "Mark" } },
    ],
  };
  (prisma as any).staffSchedule = {
    findMany: async () => [
      { staffId: staffA, isWorking: true, startTime: "09:00", endTime: "18:00", breakStart: "13:00", breakEnd: "14:00" },
    ],
  };
  (prisma as any).staffLeave = {
    findMany: async () => [{ userId: "user-b" }],
  };
  (prisma as any).leaveRequest = { findMany: async () => [] };

  const result = await getBookingDashboardData(companyId, "30d");

  assert.strictEqual(result.currency, "KES");
  assert.strictEqual(result.stats.totalBookings, 5, "totalBookings should be 5");
  assert.strictEqual(result.stats.todayBookings, 3, "todayBookings should be 3");
  assert.strictEqual(result.stats.pendingRequests, 1, "pendingRequests should be 1 (REQUESTED)");
  assert.strictEqual(result.stats.confirmedBookings, 2, "confirmedBookings should be 2");
  assert.strictEqual(result.stats.completedAppointments, 1, "completedAppointments should be 1");
  assert.strictEqual(result.stats.noShows, 1, "noShows should be 1");
  assert.strictEqual(result.stats.totalClients, 15, "totalClients should be 15");

  // Reconciled revenue: 800 (BK-101) + 0 (BK-102) + 300 (BK-103 deposit) + 1500 (BK-104) + 0 (BK-105) = 2600
  assert.strictEqual(result.stats.bookingRevenue, 2600, "bookingRevenue must reconcile payments, deposits, and refunds");
  assert.strictEqual(result.stats.refundedAmount, 200, "refundedAmount should be 200");
  // Outstanding: 200 (BK-101) + 500 (BK-102) + 900 (BK-103) + 0 (BK-104) + 700 (BK-105) = 2300
  assert.strictEqual(result.stats.outstandingPayments, 2300, "outstandingPayments should be 2300");

  // Conflict detection on today's schedule
  assert.strictEqual(result.stats.conflictCount, 2, "conflictCount should flag both overlapping bookings on staffA");
  const bk101 = result.todaySchedule.find((b) => b.id === "65f000000000000000000101");
  const bk103 = result.todaySchedule.find((b) => b.id === "65f000000000000000000103");
  assert.strictEqual(bk101?.hasConflict, true);
  assert.strictEqual(bk103?.hasConflict, false);

  // Staff availability & leave
  const jane = result.staffAvailability.find((s) => s.id === staffA);
  const mark = result.staffAvailability.find((s) => s.id === staffB);
  assert.strictEqual(jane?.isWorkingToday, true);
  assert.strictEqual(jane?.hasConflict, true);
  assert.strictEqual(jane?.bookedMinutes, 90, "Jane bookedMinutes today should be 60 + 30 = 90");
  assert.strictEqual(jane?.shiftMinutes, 480, "Jane shiftMinutes (09:00-18:00 minus 1h break) = 480");
  assert.strictEqual(jane?.utilizationPct, 19, "Jane utilizationPct should be round(90/480*100) = 19");
  assert.strictEqual(mark?.onLeave, true);
  assert.strictEqual(mark?.isWorkingToday, false);
  assert.strictEqual(mark?.utilizationPct, 0);

  // Reminder status derived from auditHistory
  assert.strictEqual(bk101?.reminderStatus, "SENT");
  assert.strictEqual(bk103?.reminderStatus, "PENDING");

  // Conflict-safe rescheduling check
  (prisma as any).serviceBooking = {
    findFirst: async () => mockBookings[2], // BK-103 (staffB, 14:00)
    findMany: async () => [
      { id: "other-booking", assignedStaffId: staffB, startTime: "10:00", endTime: "11:00", bufferTimeMinutes: 0 },
    ],
  };
  const none = { findMany: async () => [], findFirst: async () => null };
  (prisma as any).staffLeave = none;
  (prisma as any).staffSchedule = none;
  (prisma as any).leaveRequest = none;
  (prisma as any).appointment = none;
  (prisma as any).serviceResource = none;
  (prisma as any).marketplaceListings = none;
  (prisma as any).company = { findUnique: async () => ({ id: companyId, name: "Test Salon", serviceBookingPolicies: {} }) };
  (prisma as any).serviceDayGuard = { upsert: async () => ({}) };
  (prisma as any).$transaction = async (work: any) => work(prisma);

  let caughtConflict = false;
  try {
    await transitionServiceBookingStatus({
      bookingId: mockBookings[2].id,
      companyId,
      toStatus: "CONFIRMED",
      actorId: "admin-1",
      actorRole: "ADMIN",
      newDate: todayUtcMidnight.toISOString().split("T")[0],
      newStartTime: "10:15", // overlaps 10:00-11:00
    });
  } catch (err) {
    if (err instanceof SlotConflictError) {
      caughtConflict = true;
    }
  }
  assert.strictEqual(caughtConflict, true, "Rescheduling into an occupied slot must throw SlotConflictError");

  // Dave had been before, so one of the five customers is returning.
  assert.strictEqual(result.reports.returningCustomers, 1);
  assert.strictEqual(result.reports.noShowRate, 50);
  assert.strictEqual(result.staffPerformance.find((s) => s.id === staffA)?.completed, 1);

  // Conversion rate: (2 confirmed + 1 completed) / 5 = 60%
  assert.strictEqual(result.stats.conversionRate, 60);
  // Completion rate: 1 completed / (1 completed + 0 cancelled + 1 noShow) = 50%
  assert.strictEqual(result.stats.completionRate, 50);

  console.log("PASS: All booking dashboard audit assertions passed!");
  process.exit(0);
}

run().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
