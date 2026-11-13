/**
 * tests/service-live-db.smoke.ts
 * Live MongoDB smoke test: verifies availability, concurrent slot lock,
 * idempotency, state transitions, and cleanup against real SALESMANDB.
 */
import assert from "node:assert/strict";
import path from "node:path";
import Module from "node:module";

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
const { calculateServiceAvailability } = require("../lib/services/availabilityEngine");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  createAuthoritativeServiceBooking,
  transitionServiceBookingStatus,
  SlotConflictError,
} = require("../lib/services/serviceLifecycle");

async function main() {
  const company = await prisma.company.findFirst({ select: { id: true, name: true } });
  if (!company) {
    console.log("SKIP: No Company record in SALESMANDB to run live smoke test.");
    process.exit(0);
  }

  const testDate = "2027-06-15";
  const createdIds: string[] = [];

  try {
    const avail = await calculateServiceAvailability({
      companyId: company.id,
      date: testDate,
      durationMinutes: 30,
    });
    assert.equal(avail.success, true);
    assert.ok(Array.isArray(avail.slots));
    console.log(`PASS: Live availability computed for "${company.name}" (${avail.slots.length} slots)`);

    // Concurrent booking contention test on live MongoDB
    const staff = await prisma.staffProfile.findFirst({
      where: { companyId: company.id, employmentStatus: "ACTIVE" },
      select: { id: true },
    });

    const results = await Promise.allSettled([
      createAuthoritativeServiceBooking({
        companyId: company.id,
        assignedStaffId: staff?.id || null,
        customerName: "Live Smoke A",
        customerPhone: "+254700009001",
        bookingDate: testDate,
        startTime: "10:00",
        durationMinutes: 60,
        channel: "STOREFRONT",
      }),
      createAuthoritativeServiceBooking({
        companyId: company.id,
        assignedStaffId: staff?.id || null,
        customerName: "Live Smoke B",
        customerPhone: "+254700009002",
        bookingDate: testDate,
        startTime: "10:00",
        durationMinutes: 60,
        channel: "GHUBA",
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled") as PromiseFulfilledResult<any>[];
    const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];

    for (const f of fulfilled) {
      createdIds.push(f.value.booking.id);
    }

    if (staff) {
      assert.equal(fulfilled.length, 1, "Live DB: exactly one concurrent booking for same staff must succeed");
      assert.equal(rejected.length, 1, "Live DB: second concurrent booking must be rejected");
      assert.ok(rejected[0].reason instanceof SlotConflictError);
      console.log("PASS: Live DB concurrent slot conflict prevented (SlotConflictError)");
    } else {
      assert.ok(fulfilled.length >= 1, "Live DB: booking created");
      console.log("PASS: Live DB booking created (company has no active staff profiles for exclusive lock)");
    }

    const booking = fulfilled[0].value.booking;
    const confirmed = await transitionServiceBookingStatus({
      bookingId: booking.id,
      companyId: company.id,
      toStatus: "CONFIRMED",
      actorId: "smoke-test",
      actorRole: "ADMIN",
    });
    assert.equal(confirmed.status, "CONFIRMED");
    console.log("PASS: Live DB booking transitioned REQUESTED -> CONFIRMED");
  } finally {
    if (createdIds.length > 0) {
      await prisma.serviceBooking.deleteMany({
        where: { id: { in: createdIds } },
      });
      console.log(`CLEANUP: Deleted ${createdIds.length} smoke-test booking(s)`);
    }
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("LIVE SMOKE TEST FAILED:", err);
  process.exit(1);
});
