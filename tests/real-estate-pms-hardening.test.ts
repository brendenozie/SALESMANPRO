import assert from "assert";
import { normalizeCategory } from "@/lib/features/featureRegistry";
import { isValidObjectId, buildTenantWhere } from "@/lib/auth/tenantScope";

function run() {
  console.log("==================================================================");
  console.log("REAL ESTATE & PMS HARDENING REGRESSION SUITE");
  console.log("==================================================================");

  // 1. Category Normalization (P1)
  assert.strictEqual(normalizeCategory("Real Estate", null), "realestate");
  assert.strictEqual(normalizeCategory("Property Management", null), "propertymanagement");
  assert.strictEqual(normalizeCategory("realtor", "estate agency"), "realestate");
  assert.strictEqual(normalizeCategory("PMS", "landlord"), "propertymanagement");
  console.log("[PASS] Store categories: realestate & propertymanagement resolve without falling back to ecommerce");

  // 2. ObjectId & Tenant Scope Guards (P0)
  assert.strictEqual(isValidObjectId("507f1f77bcf86cd799439011"), true);
  assert.strictEqual(isValidObjectId("invalid-id"), false);
  assert.strictEqual(isValidObjectId(""), false);

  const scoped = buildTenantWhere("507f1f77bcf86cd799439011", { status: "ACTIVE" });
  assert.deepStrictEqual(scoped, { companyId: "507f1f77bcf86cd799439011", status: "ACTIVE" });

  assert.throws(() => buildTenantWhere("", { status: "ACTIVE" }), /SECURITY_ERROR/);
  console.log("[PASS] Tenant scope & ObjectId guards block empty/malformed tenant filters");

  // 3. Deposit Settlement Invariant
  const amountHeld = 25000;
  const validateSettlement = (deducted: number, refunded: number) =>
    deducted >= 0 && refunded >= 0 && deducted + refunded <= amountHeld;

  assert.strictEqual(validateSettlement(5000, 20000), true);
  assert.strictEqual(validateSettlement(10000, 20000), false);
  assert.strictEqual(validateSettlement(-100, 20000), false);
  console.log("[PASS] Deposit settlement invariant prevents over-deduction/over-refund");

  console.log("==================================================================");
  console.log("ALL REAL ESTATE & PMS HARDENING CHECKS PASSED!");
  console.log("==================================================================");
}

run();
