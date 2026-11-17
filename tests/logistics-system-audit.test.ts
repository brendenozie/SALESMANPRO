import assert from "assert";
import {
  calculateDeliveryQuote,
  haversineDistanceKm,
} from "../lib/logistics-pricing";
import { isValidTransition } from "../lib/delivery-lifecycle";
import { canAccessCompanyAdmin } from "../lib/auth/authorization";
import { buildCapacityCheckedRoutePlan } from "../lib/dispatch/multiStopPlanner";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ ${name}: ${err.message}`);
    failed++;
  }
}

console.log("=================================================");
console.log("  SalesmanPro Logistics & Moving Audit Test Suite  ");
console.log("=================================================\n");

console.log("1. Logistics & Moving Quotation Engine...");
test("Haversine calculates realistic Nairobi CBD -> Westlands distance (~3.8 km)", () => {
  const km = haversineDistanceKm(
    { lat: -1.286389, lng: 36.817223 },
    { lat: -1.2675, lng: 36.812 }
  );
  assert(km >= 1.5 && km <= 5.0, `Expected ~2.1-3.8 km, got ${km}`);
});

test("Standard vs Express vs Same-Day pricing scales correctly", () => {
  const base = {
    pickupAddress: "Nairobi CBD",
    deliveryAddress: "Westlands",
    distanceKm: 10,
    weightKg: 5,
  };
  const std = calculateDeliveryQuote({ ...base, serviceType: "STANDARD" });
  const exp = calculateDeliveryQuote({ ...base, serviceType: "EXPRESS" });
  const same = calculateDeliveryQuote({ ...base, serviceType: "SAME_DAY" });

  assert(exp.total > std.total, "Express must cost more than Standard");
  assert(same.total > exp.total, "Same-Day must cost more than Express");
  assert.strictEqual(std.distanceSource, "CUSTOM");
});

test("Fragile and Cold-Chain handling fees apply", () => {
  const normal = calculateDeliveryQuote({
    pickupAddress: "A",
    deliveryAddress: "B",
    distanceKm: 5,
    weightKg: 3,
  });
  const coldFragile = calculateDeliveryQuote({
    pickupAddress: "A",
    deliveryAddress: "B",
    distanceKm: 5,
    weightKg: 3,
    isFragile: true,
    requiresColdChain: true,
  });
  assert(coldFragile.handlingFee === 600, `Expected 600 handlingFee, got ${coldFragile.handlingFee}`);
  assert(coldFragile.total > normal.total);
});

test("Residential Moving quote accounts for rooms, crew, packing, assembly, and stairs", () => {
  const smallMove = calculateDeliveryQuote({
    pickupAddress: "Kilimani",
    deliveryAddress: "Kileleshwa",
    distanceKm: 6,
    serviceType: "RESIDENTIAL_MOVING",
    movingDetails: {
      propertyType: "APARTMENT",
      roomsCount: 2,
      crewSize: 2,
      originFloor: 0,
      destinationFloor: 0,
      packingService: false,
      assemblyService: false,
    },
  });

  const complexMove = calculateDeliveryQuote({
    pickupAddress: "Kilimani",
    deliveryAddress: "Karen",
    distanceKm: 15,
    serviceType: "RESIDENTIAL_MOVING",
    movingDetails: {
      propertyType: "HOUSE",
      roomsCount: 5,
      crewSize: 5,
      originFloor: 3,
      destinationFloor: 2,
      originHasElevator: false,
      destinationHasElevator: false,
      packingService: true,
      assemblyService: true,
      heavyItemsCount: 2,
    },
  });

  assert(complexMove.movingCrewFee > smallMove.movingCrewFee, "Larger crew should increase crew fee");
  assert(complexMove.stairCarryFee === 2500, `Expected 5 floors * 500 = 2500, got ${complexMove.stairCarryFee}`);
  assert(complexMove.packingAndAssemblyFee > 0, "Packing and assembly fee must be included");
  assert(complexMove.recommendedVehicle === "HEAVY_DUTY");
  assert(complexMove.total > smallMove.total);
});

console.log("\n2. Delivery Lifecycle State Machine...");
test("Valid end-to-end parcel lifecycle transitions pass", () => {
  assert(isValidTransition("PENDING_PAYMENT", "CONFIRMED"));
  assert(isValidTransition("CONFIRMED", "DRIVER_ASSIGNED"));
  assert(isValidTransition("DRIVER_ASSIGNED", "DRIVER_EN_ROUTE_TO_PICKUP"));
  assert(isValidTransition("DRIVER_EN_ROUTE_TO_PICKUP", "ARRIVED_AT_PICKUP"));
  assert(isValidTransition("ARRIVED_AT_PICKUP", "PICKED_UP"));
  assert(isValidTransition("PICKED_UP", "IN_TRANSIT"));
  assert(isValidTransition("IN_TRANSIT", "OUT_FOR_DELIVERY"));
  assert(isValidTransition("OUT_FOR_DELIVERY", "DELIVERED"));
  assert(isValidTransition("DELIVERED", "COMPLETED"));
});

test("Failed delivery and rescheduling transitions pass", () => {
  assert(isValidTransition("OUT_FOR_DELIVERY", "FAILED_DELIVERY"));
  assert(isValidTransition("FAILED_DELIVERY", "RESCHEDULED"));
  assert(isValidTransition("FAILED_DELIVERY", "RETURNED"));
  assert(isValidTransition("RESCHEDULED", "SCHEDULED"));
});

test("Illegal transitions are rejected", () => {
  assert(!isValidTransition("DRAFT", "DELIVERED"));
  assert(!isValidTransition("COMPLETED", "PENDING"));
  assert(!isValidTransition("CANCELLED", "IN_TRANSIT"));
  assert(!isValidTransition("PENDING_PAYMENT", "DELIVERED"));
});

console.log("\n3. Multi-Tenant Authorization & Isolation...");
test("Allows company owner and same-tenant staff", () => {
  assert(
    canAccessCompanyAdmin({
      user: { id: "u1", role: "ADMIN", companyId: "c1", isActive: true },
      company: { id: "c1", userId: "u1" },
    })
  );
  assert(
    canAccessCompanyAdmin({
      user: { id: "u2", role: "STAFF", companyId: "c1", isActive: true },
      company: { id: "c1", userId: "u1" },
    })
  );
});

test("Blocks cross-tenant admin/staff access", () => {
  assert(
    !canAccessCompanyAdmin({
      user: { id: "u3", role: "ADMIN", companyId: "c2", isActive: true },
      company: { id: "c1", userId: "u1" },
    })
  );
});

test("Blocks inactive accounts", () => {
  assert(
    !canAccessCompanyAdmin({
      user: { id: "u1", role: "ADMIN", companyId: "c1", isActive: false },
      company: { id: "c1", userId: "u1" },
    })
  );
});

console.log("\n4. Multi-Stop Route Planner & B2B Contract Pricing...");
test("Enforces vehicle capacity and sequences nearest stops first", () => {
  const plan = buildCapacityCheckedRoutePlan({
    vehicleCapacityKg: 100,
    originCoords: { lat: -1.286389, lng: 36.817223 },
    stops: [
      { id: "far", deliveryAddress: "Far Stop", weightKg: 20, coords: { lat: -1.35, lng: 36.9 } },
      { id: "near", deliveryAddress: "Near Stop", weightKg: 30, coords: { lat: -1.29, lng: 36.82 } },
    ],
  });
  assert.strictEqual(plan.orderedStops[0].id, "near");
  assert.strictEqual(plan.totalWeightKg, 50);
  assert.strictEqual(plan.capacityUsedPercent, 50);
});

test("Rejects route plan exceeding vehicle capacity", () => {
  assert.throws(() => {
    buildCapacityCheckedRoutePlan({
      vehicleCapacityKg: 40,
      stops: [
        { id: "a", deliveryAddress: "A", weightKg: 25 },
        { id: "b", deliveryAddress: "B", weightKg: 25 },
      ],
    });
  }, /exceeds vehicle capacity/);
});

test("Applies B2B contract discount cleanly", () => {
  const std = calculateDeliveryQuote({
    pickupAddress: "A",
    deliveryAddress: "B",
    distanceKm: 10,
    weightKg: 5,
  });
  const b2b = calculateDeliveryQuote({
    pickupAddress: "A",
    deliveryAddress: "B",
    distanceKm: 10,
    weightKg: 5,
    configOverride: { contractDiscountPercent: 20 },
  });
  assert(b2b.subtotal < std.subtotal);
  assert.strictEqual(b2b.subtotal, Math.round(std.subtotal * 0.8));
});

console.log("\n=================================================");
console.log(`  Results: ${passed} Passed, ${failed} Failed`);
console.log("=================================================");

if (failed > 0) process.exit(1);
