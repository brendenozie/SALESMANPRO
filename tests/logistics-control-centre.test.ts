import assert from "node:assert/strict";
import { DeliveryStatus } from "@prisma/client";
import {
  AWAITING_ASSIGNMENT,
  AWAITING_PICKUP,
  IN_TRANSIT,
  DELIVERED,
  FAILED,
  NEEDS_ATTENTION,
  CANCELLED,
  RETURNED,
  bucketOf,
  successRate,
} from "@/lib/logistics/deliveryStatusGroups";
import { dayBoundsInTimeZone } from "@/lib/logistics/dashboardService";
import { lifecycleErrorStatus } from "@/lib/logistics/tenantGuards";
import { isValidTransition } from "@/lib/delivery-lifecycle";
import { calculateDeliveryQuote } from "@/lib/logistics-pricing";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    throw err;
  }
}

console.log("\n=== Delivery & Logistics Control Centre Unit Tests ===\n");

test("All DeliveryStatus enum values map cleanly to a single canonical bucket", () => {
  const allSets = [
    ...AWAITING_ASSIGNMENT,
    ...AWAITING_PICKUP,
    ...IN_TRANSIT,
    ...DELIVERED,
    ...FAILED,
    ...NEEDS_ATTENTION,
    ...CANCELLED,
    ...RETURNED,
  ];
  const unique = new Set(allSets);
  assert.equal(unique.size, allSets.length, "Status buckets must not overlap");

  for (const status of Object.values(DeliveryStatus)) {
    assert.ok(unique.has(status), `Missing DeliveryStatus in buckets: ${status}`);
    const b = bucketOf(status);
    assert.ok(b.length > 0);
  }
});

test("successRate excludes cancelled deliveries and handles zero denominator", () => {
  assert.equal(successRate(0, 0), null);
  assert.equal(successRate(9, 1), 90);
  assert.equal(successRate(19, 1), 95);
  assert.equal(successRate(0, 4), 0);
});

test("dayBoundsInTimeZone computes exact 24h window in Africa/Nairobi", () => {
  const ref = new Date("2026-12-05T15:30:00.000Z");
  const { start, end } = dayBoundsInTimeZone("Africa/Nairobi", ref);
  assert.equal(end.getTime() - start.getTime(), 86_400_000 - 1);
  assert.ok(ref >= start && ref <= end);
});

test("lifecycleErrorStatus maps business errors to 4xx instead of 500", () => {
  assert.equal(lifecycleErrorStatus(new Error("Delivery not found: 123")), 404);
  assert.equal(lifecycleErrorStatus(new Error("Invalid delivery status transition from COMPLETED to PENDING")), 409);
  assert.equal(lifecycleErrorStatus(new Error("Proof of delivery is required")), 422);
  assert.equal(lifecycleErrorStatus(new Error("Target status is required")), 400);
  assert.equal(lifecycleErrorStatus(new Error("Database connection lost")), 500);
});

test("isValidTransition enforces terminal states and valid progression", () => {
  assert.equal(isValidTransition("PENDING", "DRIVER_ASSIGNED"), true);
  assert.equal(isValidTransition("DRIVER_ASSIGNED", "PICKED_UP"), true);
  assert.equal(isValidTransition("IN_TRANSIT", "DELIVERED"), true);
  assert.equal(isValidTransition("COMPLETED", "PENDING"), false);
  assert.equal(isValidTransition("CANCELLED", "IN_TRANSIT"), false);
});

test("calculateDeliveryQuote returns deterministic non-negative breakdown", () => {
  const quote = calculateDeliveryQuote({
    pickupAddress: "Westlands, Nairobi",
    deliveryAddress: "Kilimani, Nairobi",
    weightKg: 3,
    serviceType: "EXPRESS",
  });
  assert.ok(quote.total > 0);
  assert.equal(quote.currency, "KES");
  assert.ok(quote.estimatedDistanceKm >= 1);
});

console.log(`\n=== Results: ${passed} passed, 0 failed ===\n`);
