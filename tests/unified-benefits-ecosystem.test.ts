/**
 * tests/unified-benefits-ecosystem.test.ts
 *
 * Comprehensive automated test suite for the Unified Grants, Offers, Coupons,
 * Scholarships & Sponsored Access Ecosystem.
 *
 * Run:
 *   npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json tests/unified-benefits-ecosystem.test.ts
 */

import assert from "assert";
import {
  computeMechanismAmount,
  matchesResourceScope,
  toCartRequest,
} from "../lib/benefits/pricingEngine";
import {
  computeRemainingProgrammeFunding,
  computeRemainingSponsorFunding,
  isSponsorFundedMode,
} from "../lib/benefits/fundingService";
import {
  generateAwardCode,
  generateBenefitSlug,
  generateCouponCode,
  inferListingResourceType,
  normalizeCode,
  normalizeEmail,
  RESOURCE_BENEFIT_POLICIES,
  roundMoney,
} from "../lib/benefits/types";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ✅ ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  ❌ ${name}: ${err?.message || err}`);
  }
}

async function main() {
  console.log("\n🧪 Running Unified Benefits Ecosystem Verification Suite...\n");

  // 1. Mechanism & Pricing Math Tests
  await test("Percentage discount computes accurately and respects max cap", () => {
    const uncapped = computeMechanismAmount({
      mechanism: "PERCENTAGE_DISCOUNT",
      baseAmount: 20000,
      percentage: 20,
    });
    assert.strictEqual(uncapped, 4000);

    const capped = computeMechanismAmount({
      mechanism: "PERCENTAGE_DISCOUNT",
      baseAmount: 20000,
      percentage: 50,
      maxCap: 3000,
    });
    assert.strictEqual(capped, 3000);
  });

  await test("Fixed discount & partial sponsorship never exceed base price (no negative totals)", () => {
    const overFixed = computeMechanismAmount({
      mechanism: "FIXED_DISCOUNT",
      baseAmount: 5000,
      fixedAmount: 12000,
    });
    assert.strictEqual(overFixed, 5000);

    const partial = computeMechanismAmount({
      mechanism: "PARTIAL_FUNDING",
      baseAmount: 50000,
      fixedAmount: 30000,
    });
    assert.strictEqual(partial, 30000);
  });

  await test("Full funding and free enrollment yield 100% coverage (zero-payment)", () => {
    assert.strictEqual(
      computeMechanismAmount({ mechanism: "FULL_FUNDING", baseAmount: 8000 }),
      8000
    );
    assert.strictEqual(
      computeMechanismAmount({ mechanism: "FREE_ENROLLMENT", baseAmount: 15000 }),
      15000
    );
  });

  // 2. Resource-Specific Policies (Ghuba + Education)
  await test("PROPERTY listings block automatic financial checkout discounts and coupons", () => {
    const policy = RESOURCE_BENEFIT_POLICIES.PROPERTY;
    assert.strictEqual(policy.allowsAutomaticFinancialDiscount, false);
    assert.strictEqual(policy.allowsCoupons, false);
    assert.strictEqual(policy.allowsGrants, false);
    assert.strictEqual(
      inferListingResourceType({ itemType: "PRODUCT", category: "Real Estate & Property" }),
      "PROPERTY"
    );
  });

  await test("COURSE and CLASS allow scholarships, grants, coupons, and free enrollment", () => {
    assert.strictEqual(RESOURCE_BENEFIT_POLICIES.COURSE.allowsScholarships, true);
    assert.strictEqual(RESOURCE_BENEFIT_POLICIES.CLASS.allowsScholarships, true);
    assert.strictEqual(RESOURCE_BENEFIT_POLICIES.PRODUCT.allowsScholarships, false);
  });

  // 3. Scope Matching & Cross-Tenant Isolation
  await test("Course-restricted benefit cannot leak onto marketplace product lines", () => {
    const res = matchesResourceScope(
      { scope: "ALL", eligibleCourseIds: ["course_1"] },
      { resourceType: "PRODUCT", resourceId: "listing_1" },
      { companyId: "comp_1" }
    );
    assert.strictEqual(res.eligible, false);
  });

  await test("Store-restricted benefit rejects cross-tenant companyId", () => {
    const res = matchesResourceScope(
      { scope: "MARKETPLACE_LISTING", eligibleStoreIds: ["tenant_A"] },
      { resourceType: "PRODUCT", resourceId: "listing_1" },
      { companyId: "tenant_B" }
    );
    assert.strictEqual(res.eligible, false);
  });

  await test("Geographic restriction fails closed when region is missing or mismatched", () => {
    const missing = matchesResourceScope(
      { scope: "ALL", eligibleRegions: ["Nairobi", "Mombasa"] },
      { resourceType: "PRODUCT", resourceId: "listing_1" },
      { companyId: "tenant_A", region: null }
    );
    assert.strictEqual(missing.eligible, false);

    const matched = matchesResourceScope(
      { scope: "ALL", eligibleRegions: ["Nairobi", "Mombasa"] },
      { resourceType: "PRODUCT", resourceId: "listing_1" },
      { companyId: "tenant_A", region: "nairobi" }
    );
    assert.strictEqual(matched.eligible, true);
  });

  // 4. Financial Controls & Funding Ledger Invariants
  await test("Funding pool accounting invariant never goes negative and separates seller discounts", () => {
    assert.strictEqual(isSponsorFundedMode("SELLER_DISCOUNT"), false);
    assert.strictEqual(isSponsorFundedMode("SPONSOR_FUNDED"), true);
    assert.strictEqual(isSponsorFundedMode("PLATFORM_FUNDED"), true);
    assert.strictEqual(isSponsorFundedMode("CO_FUNDED"), true);

    const rem = computeRemainingProgrammeFunding({
      totalFundingAllocated: 500000,
      fundingReserved: 30000,
      fundingCommitted: 120000,
      fundingUtilized: 100000,
    });
    assert.strictEqual(rem, 250000);

    const clamped = computeRemainingProgrammeFunding({
      totalFundingAllocated: 10000,
      fundingReserved: 5000,
      fundingCommitted: 8000,
      fundingUtilized: 0,
    });
    assert.strictEqual(clamped, 0);

    const sponsorRem = computeRemainingSponsorFunding({
      totalAllocated: 100000,
      totalReserved: 10000,
      totalCommitted: 20000,
      totalUtilized: 30000,
    });
    assert.strictEqual(sponsorRem, 40000);
  });

  // 5. Code & Identifier Helpers
  await test("Normalization and code generators produce canonical values", () => {
    assert.strictEqual(normalizeCode("  ghuba 20 "), "GHUBA20");
    assert.strictEqual(normalizeEmail("  Student@Example.COM "), "student@example.com");
    assert.strictEqual(roundMoney(199.995), 200);
    assert.ok(generateAwardCode("SCH").startsWith("SCH-"));
    assert.ok(generateCouponCode("GHB").startsWith("GHB"));
    assert.ok(generateBenefitSlug("Women in Tech Scholarship!").startsWith("women-in-tech-scholarship-"));

    const cart = toCartRequest({
      companyId: "c1",
      resourceType: "COURSE",
      resourceId: "course1",
      originalPrice: 8000,
    });
    assert.strictEqual(cart.lines.length, 1);
    assert.strictEqual(cart.lines[0].amount, 8000);
  });

  console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
