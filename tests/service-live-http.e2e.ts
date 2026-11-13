/**
 * tests/service-live-http.e2e.ts
 * Live MongoDB index creation + live HTTP E2E verification against Next.js on :3000.
 */
import assert from "node:assert/strict";
import prisma from "../server/db/prismadb";

const BASE_URL = "http://127.0.0.1:3000";

async function ensureIndexes() {
  await prisma.$runCommandRaw({
    createIndexes: "ServiceBooking",
    indexes: [
      { key: { companyId: 1, bookingDate: 1 }, name: "ServiceBooking_companyId_bookingDate_idx" },
      { key: { companyId: 1, status: 1 }, name: "ServiceBooking_companyId_status_idx" },
      { key: { companyId: 1, vertical: 1 }, name: "ServiceBooking_companyId_vertical_idx" },
      { key: { assignedStaffId: 1, bookingDate: 1 }, name: "ServiceBooking_assignedStaffId_bookingDate_idx" },
      { key: { marketplaceListingId: 1 }, name: "ServiceBooking_marketplaceListingId_idx" },
      { key: { customerPhone: 1 }, name: "ServiceBooking_customerPhone_idx" },
      { key: { orderId: 1 }, name: "ServiceBooking_orderId_idx" },
      { key: { companyId: 1, idempotencyKey: 1 }, name: "ServiceBooking_companyId_idempotencyKey_idx" },
      { key: { bookingReference: 1 }, name: "ServiceBooking_bookingReference_idx" },
    ],
  });

  await prisma.$runCommandRaw({
    createIndexes: "ServiceJobCard",
    indexes: [
      { key: { companyId: 1, stage: 1 }, name: "ServiceJobCard_companyId_stage_idx" },
      { key: { companyId: 1, vertical: 1 }, name: "ServiceJobCard_companyId_vertical_idx" },
      { key: { bookingId: 1 }, name: "ServiceJobCard_bookingId_idx" },
      { key: { assignedStaffId: 1 }, name: "ServiceJobCard_assignedStaffId_idx" },
    ],
  });

  await prisma.$runCommandRaw({
    createIndexes: "StaffSchedule",
    indexes: [
      { key: { companyId: 1, staffId: 1 }, name: "StaffSchedule_companyId_staffId_idx" },
      { key: { companyId: 1, dayOfWeek: 1 }, name: "StaffSchedule_companyId_dayOfWeek_idx" },
    ],
  });
  console.log("PASS: 1. MongoDB indexes ensured for ServiceBooking, ServiceJobCard, StaffSchedule");
}

async function main() {
  await ensureIndexes();

  const company = await prisma.company.findFirst({ select: { id: true, name: true } });
  assert.ok(company, "At least one Company must exist in SALESMANDB");

  // 2. Public availability endpoint validation & live query
  const badAvail = await fetch(`${BASE_URL}/api/services/availability?companyId=invalid&date=2027-06-15`);
  assert.equal(badAvail.status, 400, "Invalid companyId must return 400");

  const okAvail = await fetch(`${BASE_URL}/api/services/availability?companyId=${company.id}&date=2027-06-15&duration=30`);
  assert.equal(okAvail.status, 200, "Valid availability request must return 200");
  const availJson: any = await okAvail.json();
  assert.equal(availJson.success, true);
  assert.ok(Array.isArray(availJson.slots));
  console.log(`PASS: 2. GET /api/services/availability returned ${availJson.slots.length} live slots`);

  // 3. Protected endpoints must reject unauthenticated callers
  for (const path of ["/api/services/bookings", "/api/services/jobcards", "/api/services/schedules"]) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 401, `Unauthenticated GET ${path} must return 401 (got ${res.status})`);
  }
  console.log("PASS: 3. Protected service APIs enforce 401 on unauthenticated requests");

  // 4. Live HTTP concurrent POST /api/services/bookings + cleanup
  const staff = await prisma.staffProfile.findFirst({
    where: { companyId: company.id, employmentStatus: "ACTIVE" },
    select: { id: true },
  });

  const createdIds: string[] = [];
  try {
    const payloadA = {
      companyId: company.id,
      assignedStaffId: staff?.id || null,
      customerName: "Live HTTP A",
      customerPhone: "+254700008001",
      bookingDate: "2027-06-16",
      startTime: "14:00",
      durationMinutes: 60,
      channel: "GHUBA",
    };
    const payloadB = {
      ...payloadA,
      customerName: "Live HTTP B",
      customerPhone: "+254700008002",
      channel: "STOREFRONT",
    };

    const [resA, resB] = await Promise.all([
      fetch(`${BASE_URL}/api/services/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadA),
      }),
      fetch(`${BASE_URL}/api/services/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadB),
      }),
    ]);

    const jsonA: any = await resA.json();
    const jsonB: any = await resB.json();
    if (jsonA?.data?.id) createdIds.push(jsonA.data.id);
    if (jsonB?.data?.id) createdIds.push(jsonB.data.id);

    const statuses = [resA.status, resB.status].sort();
    if (staff) {
      assert.deepEqual(statuses, [201, 409], `Concurrent HTTP bookings must return [201, 409], got ${JSON.stringify(statuses)}`);
      console.log("PASS: 4. Live HTTP concurrent POST /api/services/bookings returned 201 + 409 Conflict");
    } else {
      assert.ok(statuses.includes(201), `Expected at least one 201, got ${JSON.stringify(statuses)}`);
      console.log("PASS: 4. Live HTTP POST /api/services/bookings returned 201");
    }
  } finally {
    if (createdIds.length > 0) {
      await prisma.serviceBooking.deleteMany({ where: { id: { in: createdIds } } });
      console.log(`CLEANUP: Deleted ${createdIds.length} live HTTP test booking(s)`);
    }
  }

  console.log("\nALL LIVE HTTP E2E CHECKS PASSED!");
  process.exit(0);
}

main().catch((err) => {
  console.error("LIVE HTTP E2E FAILED:", err);
  process.exit(1);
});

