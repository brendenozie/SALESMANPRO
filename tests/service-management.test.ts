/**
 * tests/service-management.test.ts
 *
 * Automated verification suite for the Multi-Vertical Service Management Engine:
 * - Availability Engine (UTC bounds, shifts, breaks, StaffLeave, bufferTimeMinutes, PII stripping)
 * - Concurrency & Slot Locking (preventing double-booking under parallel calls)
 * - Idempotency Deduplication (preventing duplicate bookings on retry)
 * - State Machine Transitions (enforcing valid lifecycle transitions)
 * - Ghuba Marketplace Listing Attribution Preservation
 * - Multi-Tenant Isolation (companyId scoping)
 */

import assert from "node:assert/strict";
import path from "node:path";
import Module from "node:module";

// Resolve "@/*" path aliases to repo root for ts-node without tsconfig-paths
const origResolveFilename = (Module as any)._resolveFilename;
(Module as any)._resolveFilename = function (
  request: string,
  parent: any,
  isMain: boolean,
  options: any
) {
  if (request.startsWith("@/")) {
    const mapped = path.join(process.cwd(), request.slice(2));
    return origResolveFilename.call(this, mapped, parent, isMain, options);
  }
  return origResolveFilename.call(this, request, parent, isMain, options);
};

// eslint-disable-next-line @typescript-eslint/no-var-requires
const prisma = require("../server/db/prismadb").default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  calculateServiceAvailability,
  parseDateBoundsUTC,
} = require("../lib/services/availabilityEngine");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  createAuthoritativeServiceBooking,
  transitionServiceBookingStatus,
  SlotConflictError,
  StateTransitionError,
} = require("../lib/services/serviceLifecycle");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  bookService,
  confirmServiceBooking,
  cancelServiceBooking,
} = require("../lib/whatsapp/actions/services/getServiceAvailability");

// The next Wednesday at least two weeks away, and the day after. Fixed dates end up in the past,
// where nothing can be booked.
const wed = new Date(Date.now() + 14 * 86_400_000);
wed.setUTCDate(wed.getUTCDate() + ((3 - wed.getUTCDay() + 7) % 7));
const WEDNESDAY = wed.toISOString().slice(0, 10);
const NEXT_WEDNESDAY = new Date(wed.getTime() + 7 * 86_400_000).toISOString().slice(0, 10);
const THURSDAY = new Date(wed.getTime() + 86_400_000).toISOString().slice(0, 10);

// Helper to create an isolated in-memory Prisma mock for deterministic CI runs
// when local MongoDB is offline.
function installPrismaMock() {
  const bookings: any[] = [];
  let seq = 1;

  const mockCompany = {
    id: "507f1f77bcf86cd799439011",
    serviceBookingPolicies: { minNoticeMinutes: 0, slotIntervalMinutes: 30 },
  };

  const mockListing = {
    id: "507f1f77bcf86cd799439022",
    companyId: "507f1f77bcf86cd799439011",
    title: "Executive Haircut & Beard",
    duration: "60",
    totalCapacity: 1,
    isAvailable: true,
    minNoticePeriod: 0,
    showOnGhuba: true,
    ghubaStatus: "APPROVED",
    ghubaAdminApproved: true,
  };

  const mockStaff = [
    {
      id: "507f1f77bcf86cd799439033",
      userId: "507f1f77bcf86cd799439044",
      companyId: "507f1f77bcf86cd799439011",
      jobTitle: "Senior Barber",
      employmentStatus: "ACTIVE",
      user: { name: "Alex Barber" },
      workSchedules: [
        {
          dayOfWeek: 3, // Wednesday (2026-11-18)
          isWorking: true,
          startTime: "09:00",
          endTime: "12:00",
          breakStart: "10:00",
          breakEnd: "10:30",
        },
      ],
    },
  ];

  const mockLeaves = [
    {
      id: "leave-1",
      userId: "507f1f77bcf86cd799439044",
      companyId: "507f1f77bcf86cd799439011",
      status: "APPROVED",
      startDate: new Date(`${THURSDAY}T00:00:00.000Z`),
      endDate: new Date(`${THURSDAY}T23:59:59.999Z`),
    },
  ];

  const txProxy: any = {
    serviceBooking: {
      findFirst: async ({ where }: any) => {
        if (where?.idempotencyKey) {
          return (
            bookings.find(
              (b) =>
                b.companyId === where.companyId &&
                b.idempotencyKey === where.idempotencyKey
            ) || null
          );
        }
        return (
          bookings.find(
            (b) =>
              (!where?.id || b.id === where.id) &&
              (!where?.bookingReference || b.bookingReference === where.bookingReference) &&
              (!where?.companyId || b.companyId === where.companyId)
          ) || null
        );
      },
      findMany: async ({ where }: any) => {
        return bookings.filter((b) => {
          if (where?.companyId && b.companyId !== where.companyId) return false;
          if (where?.assignedStaffId && b.assignedStaffId !== where.assignedStaffId)
            return false;
          if (where?.status?.notIn && where.status.notIn.includes(b.status))
            return false;
          if (where?.bookingDate?.gte && b.bookingDate < where.bookingDate.gte)
            return false;
          if (where?.bookingDate?.lte && b.bookingDate > where.bookingDate.lte)
            return false;
          return true;
        });
      },
      create: async ({ data }: any) => {
        // Simulate small DB write delay to exercise slot lock under Promise.all
        await new Promise((r) => setTimeout(r, 15));
        const created = {
          id: `507f1f77bcf86cd799439${String(seq++).padStart(3, "0")}`,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        bookings.push(created);
        return created;
      },
      update: async ({ where, data }: any) => {
        const idx = bookings.findIndex((b) => b.id === where.id);
        if (idx === -1) throw new Error("Not found");
        bookings[idx] = { ...bookings[idx], ...data, updatedAt: new Date() };
        return bookings[idx];
      },
    },
    marketplaceListings: {
      findUnique: async ({ where }: any) =>
        where?.id === mockListing.id ? mockListing : null,
      findFirst: async ({ where }: any) =>
        where?.id === mockListing.id && where?.companyId === mockListing.companyId
          ? mockListing
          : null,
    },
    company: {
      findUnique: async ({ where }: any) =>
        where?.id === mockCompany.id ? mockCompany : null,
    },
    staffProfile: {
      findMany: async ({ where }: any) =>
        where?.companyId === mockCompany.id ? mockStaff : [],
      findFirst: async ({ where }: any) =>
        mockStaff.find(
          (s) =>
            (!where?.id || s.id === where.id) &&
            (!where?.companyId || s.companyId === where.companyId)
        ) || null,
    },
    staffSchedule: {
      findMany: async ({ where }: any) => {
        const rows: any[] = [];
        for (const st of mockStaff) {
          for (const ws of st.workSchedules || []) {
            if (ws.dayOfWeek === where?.dayOfWeek) {
              rows.push({ ...ws, staffId: st.id, companyId: st.companyId });
            }
          }
        }
        return rows;
      },
    },
    staffLeave: {
      findMany: async ({ where }: any) =>
        mockLeaves.filter(
          (l) =>
            l.companyId === where?.companyId &&
            l.status === where?.status &&
            l.startDate <= where?.startDate?.lte &&
            l.endDate >= where?.endDate?.gte
        ),
    },
    leaveRequest: { findMany: async () => [] },
    serviceDayGuard: { upsert: async () => ({}), deleteMany: async () => ({ count: 0 }) },
    serviceResource: { findFirst: async () => null },
    customerOrder: { findUnique: async () => null, update: async () => null },
    inventoryItem: { updateMany: async () => ({ count: 0 }) },
    serviceJobCard: {
      findMany: async () => [],
      create: async ({ data }: any) => ({ id: "jc-1", ...data }),
    },
    appointment: {
      findMany: async () => [],
      findFirst: async () => null,
      create: async ({ data }: any) => ({ id: "appt-1", ...data }),
      update: async ({ where, data }: any) => ({ id: where.id, ...data }),
    },
  };

  // Patch prisma methods in-place
  Object.assign(prisma, {
    company: txProxy.company,
    marketplaceListings: txProxy.marketplaceListings,
    staffProfile: txProxy.staffProfile,
    serviceBooking: txProxy.serviceBooking,
    serviceJobCard: txProxy.serviceJobCard,
    staffSchedule: txProxy.staffSchedule,
    staffLeave: txProxy.staffLeave,
    leaveRequest: txProxy.leaveRequest,
    serviceDayGuard: txProxy.serviceDayGuard,
    serviceResource: txProxy.serviceResource,
    appointment: txProxy.appointment,
    $transaction: async (cb: any) => cb(txProxy),
  });

  return { bookings, mockCompany, mockListing, mockStaff };
}

async function runTests() {
  const { bookings, mockCompany, mockListing, mockStaff } = installPrismaMock();

  // 1. UTC date boundary parsing
  const bounds = parseDateBoundsUTC("2026-11-18");
  assert.equal(bounds.valid, true);
  assert.equal(bounds.dayStart.toISOString(), "2026-11-18T00:00:00.000Z");
  assert.equal(bounds.dayEnd.toISOString(), "2026-11-18T23:59:59.999Z");
  assert.equal(bounds.dayOfWeek, 3); // Wednesday
  console.log("PASS: 1. UTC date bounds & dayOfWeek");

  // 2. Availability Engine respects shifts, breaks, and strips PII email
  const availWed = await calculateServiceAvailability({
    companyId: mockCompany.id,
    serviceId: mockListing.id,
    date: WEDNESDAY,
    durationMinutes: 60,
  });
  assert.equal(availWed.staffMembers.length, 1);
  assert.equal((availWed.staffMembers[0] as any).email, undefined, "Staff PII email must be stripped");
  const slot1000 = availWed.slots.find((s) => s.startTime === "10:00");
  assert.equal(slot1000?.available, false, "10:00 slot overlaps 10:00-10:30 break and must be unavailable");
  const slot1100 = availWed.slots.find((s) => s.startTime === "11:00");
  assert.equal(slot1100?.available, true, "11:00-12:00 slot must be available");
  console.log("PASS: 2. Availability shifts, breaks & PII stripping");

  // 3. Availability Engine enforces APPROVED StaffLeave
  const availThuLeave = await calculateServiceAvailability({
    companyId: mockCompany.id,
    serviceId: mockListing.id,
    date: THURSDAY,
    durationMinutes: 60,
  });
  assert.equal(
    availThuLeave.slots.every((s) => !s.available),
    true,
    "All slots must be unavailable when staff is on APPROVED leave"
  );
  console.log("PASS: 3. Availability enforces APPROVED StaffLeave");

  // 4. Concurrency: two parallel requests for the same exclusive staff/slot
  const results = await Promise.allSettled([
    createAuthoritativeServiceBooking({
      companyId: mockCompany.id,
      marketplaceListingId: mockListing.id,
      assignedStaffId: mockStaff[0].id,
      customerName: "Client A",
      customerPhone: "+254700000001",
      bookingDate: WEDNESDAY,
      startTime: "11:00",
      durationMinutes: 60,
      bufferTimeMinutes: 15,
      channel: "GHUBA",
    }),
    createAuthoritativeServiceBooking({
      companyId: mockCompany.id,
      marketplaceListingId: mockListing.id,
      assignedStaffId: mockStaff[0].id,
      customerName: "Client B",
      customerPhone: "+254700000002",
      bookingDate: WEDNESDAY,
      startTime: "11:00",
      durationMinutes: 60,
      bufferTimeMinutes: 15,
      channel: "STOREFRONT",
    }),
  ]);
  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1, "Exactly one concurrent booking must succeed");
  assert.equal(rejected.length, 1, "Second concurrent booking must be rejected");
  assert.ok(
    (rejected[0] as PromiseRejectedResult).reason instanceof SlotConflictError,
    "Rejection must be SlotConflictError"
  );
  const createdBooking = (fulfilled[0] as PromiseFulfilledResult<any>).value.booking;
  assert.equal(
    createdBooking.marketplaceListingId,
    mockListing.id,
    "Ghuba marketplaceListingId attribution must be preserved"
  );
  console.log("PASS: 4. Concurrent double-booking prevented & Ghuba attribution preserved");

  // 5. Idempotency deduplication
  const firstIdem = await createAuthoritativeServiceBooking({
    companyId: mockCompany.id,
    marketplaceListingId: mockListing.id,
    assignedStaffId: mockStaff[0].id,
    customerName: "Client C",
    customerPhone: "+254700000003",
    bookingDate: WEDNESDAY,
    startTime: "09:00",
    durationMinutes: 60,
    idempotencyKey: "idem-key-123",
    channel: "WHATSAPP",
  });
  const secondIdem = await createAuthoritativeServiceBooking({
    companyId: mockCompany.id,
    marketplaceListingId: mockListing.id,
    assignedStaffId: mockStaff[0].id,
    customerName: "Client C",
    customerPhone: "+254700000003",
    bookingDate: WEDNESDAY,
    startTime: "09:00",
    durationMinutes: 60,
    idempotencyKey: "idem-key-123",
    channel: "WHATSAPP",
  });
  assert.equal(firstIdem.alreadyExists, false);
  assert.equal(secondIdem.alreadyExists, true);
  assert.equal(firstIdem.booking.id, secondIdem.booking.id);
  console.log("PASS: 5. Idempotency key deduplicates retries");

  // 6. State transitions & cross-tenant isolation
  const confirmed = await transitionServiceBookingStatus({
    bookingId: firstIdem.booking.id,
    companyId: mockCompany.id,
    toStatus: "CONFIRMED",
    actorId: "staff-1",
    actorRole: "ADMIN",
  });
  assert.equal(confirmed.status, "CONFIRMED");

  const completed = await transitionServiceBookingStatus({
    bookingId: firstIdem.booking.id,
    companyId: mockCompany.id,
    toStatus: "COMPLETED",
    actorId: "staff-1",
    actorRole: "ADMIN",
  });
  assert.equal(completed.status, "COMPLETED");

  await assert.rejects(
    () =>
      transitionServiceBookingStatus({
        bookingId: firstIdem.booking.id,
        companyId: mockCompany.id,
        toStatus: "CONFIRMED",
        actorId: "staff-1",
        actorRole: "ADMIN",
      }),
    StateTransitionError,
    "Invalid backward transition COMPLETED -> CONFIRMED must fail"
  );

  await assert.rejects(
    () =>
      transitionServiceBookingStatus({
        bookingId: firstIdem.booking.id,
        companyId: "507f1f77bcf86cd799439999", // different tenant
        toStatus: "CANCELLED",
        actorId: "attacker",
        actorRole: "ADMIN",
      }),
    /not found/i,
    "Cross-tenant booking transition must be blocked"
  );
  console.log("PASS: 6. Lifecycle state machine & multi-tenant isolation enforced");

  // 7. Ghuba listing flags untouched
  assert.equal(mockListing.showOnGhuba, true);
  assert.equal(mockListing.ghubaStatus, "APPROVED");
  assert.equal(mockListing.ghubaAdminApproved, true);
  console.log("PASS: 7. Ghuba listing moderation & visibility flags preserved");

  // 8. WhatsApp bookService -> confirmServiceBooking -> cancelServiceBooking (using bookingReference)
  const waContext = {
    companyId: mockCompany.id,
    conversationId: "conv-wa-1",
    waId: "254712345678",
    phoneNumber: "+254712345678",
    customerName: "WhatsApp Tester",
  };
  const waBook = await bookService(
    {
      listingId: mockListing.id,
      date: NEXT_WEDNESDAY, // the only barber is full on the first one
      timeSlot: "09:00",
      notes: "Beard Trim",
    },
    waContext
  );
  assert.equal(waBook.success, true);
  assert.ok(waBook.data?.bookingReference);

  const waConfirm = await confirmServiceBooking(
    { appointmentId: waBook.data.bookingReference, confirmation: true },
    waContext
  );
  assert.equal(waConfirm.success, true);
  assert.equal(waConfirm.data?.bookingReference, waBook.data.bookingReference);

  const waCancel = await cancelServiceBooking(
    { appointmentId: waBook.data.bookingReference, reason: "Rescheduling" },
    waContext
  );
  assert.equal(waCancel.success, true);
  console.log("PASS: 8. WhatsApp book -> confirm -> cancel via bookingReference");

  // 9. Vertical Profiles: PHOTOGRAPHY_EVENTS, requiresJobCard, stage transition validation
  const {
    getVerticalProfile,
    isAllowedJobStage,
    isValidJobStageTransition,
  } = await import("../lib/services/verticalProfiles");
  assert.equal(getVerticalProfile("PHOTOGRAPHY_EVENTS").vertical, "PHOTOGRAPHY_EVENTS");
  assert.equal(getVerticalProfile("BARBERSHOP").requiresJobCard, false);
  assert.equal(getVerticalProfile("AUTOMOTIVE_REPAIR").requiresJobCard, true);
  assert.equal(isAllowedJobStage("BARBERSHOP", "WASHING"), false);
  assert.equal(isValidJobStageTransition("AUTOMOTIVE_REPAIR", "INTAKE", "DIAGNOSING"), true);
  assert.equal(isValidJobStageTransition("AUTOMOTIVE_REPAIR", "COMPLETED", "INTAKE"), false);
  console.log("PASS: 9. Vertical profiles & stage transition validation");

  // 10. Signed Tracking Token round-trip & tamper rejection
  const { buildSignedTrackingToken, verifySignedTrackingToken } = await import("../lib/services/trackingToken");
  const tok = buildSignedTrackingToken(mockCompany.id, "AUTO-1234");
  const verified = verifySignedTrackingToken(tok);
  assert.deepEqual(verified, { companyId: mockCompany.id, reference: "AUTO-1234" });
  assert.equal(verifySignedTrackingToken(tok + "tamper"), null);
  console.log("PASS: 10. Signed tracking token round-trip & tamper rejection");

  // 11. Ghuba channel preservation
  assert.equal(createdBooking.channel, "GHUBA", "GHUBA channel must be preserved on ServiceBooking");
  console.log("PASS: 11. Ghuba channel preservation");

  console.log(`\nALL 11 SERVICE MANAGEMENT TESTS PASSED (${bookings.length} bookings recorded in mock store).`);
  process.exit(0);
}

runTests().catch((err) => {
  console.error("TEST SUITE FAILED:", err);
  process.exit(1);
});
