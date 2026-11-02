/**
 * tests/listing-capacity-entitlements.test.ts
 *
 * Test Suite for Milestone 2: Authoritative Listing Capacity & Entitlements
 */

import assert from "assert";
import prisma from "@/server/db/prismadb";
import {
  ensureDefaultCapacityPackages,
  resolveListingEntitlements,
  completeCapacityPurchase,
  adjustCapacityManually,
  getActiveMarketplaceListingCount,
} from "@/lib/marketplace/listingCapacityService";
import { enforceMarketplaceItemLimit } from "@/lib/subscriptions/enforce-limits";

async function runTests() {
  console.log("===============================================================");
  console.log("🧪 STARTING LISTING CAPACITY & ENTITLEMENTS TEST SUITE");
  console.log("===============================================================\n");

  const testSlug = `test-ghuba-${Date.now()}`;
  let testCompany: any = null;
  let testUser: any = null;

  try {
    // SETUP: Create test user and Ghuba store
    console.log("[SETUP] Creating test user and Ghuba store...");
    testUser = await prisma.user.create({
      data: {
        email: `${testSlug}@ghuba.shop`,
        name: "Ghuba Test Seller",
      },
    });

    testCompany = await prisma.company.create({
      data: {
        name: "Ghuba Test Store",
        slug: testSlug,
        contactEmail: `${testSlug}@ghuba.shop`,
        storeOrigin: "GHUBA",
        showOnGhuba: true,
        user: { connect: { id: testUser.id } },
      },
    });

    await prisma.user.update({
      where: { id: testUser.id },
      data: { companyId: testCompany.id, role: "ADMIN" },
    });

    console.log(`✓ Setup complete. Company ID: ${testCompany.id}\n`);

    // TEST 1: Package Seeding
    console.log("[TEST 1] Testing ensureDefaultCapacityPackages...");
    await ensureDefaultCapacityPackages();
    const packages = await (prisma as any).listingCapacityPackage.findMany({
      where: { isActive: true },
    });
    assert(packages.length >= 2, "Default packages exist");
    const growth50 = packages.find((p: any) => p.listingSlots === 50);
    const growth100 = packages.find((p: any) => p.listingSlots === 100);
    assert(growth50, "Growth 50 package exists");
    assert(growth100, "Growth 100 package exists");
    console.log("✓ TEST 1 PASSED: Default capacity packages verified in database.\n");

    // TEST 2: Initial Entitlements (Exactly 10 free slots)
    console.log("[TEST 2] Verifying initial entitlement for new Ghuba store (10 slots)...");
    const initialEntitlements = await resolveListingEntitlements(testCompany.id);
    assert.strictEqual(initialEntitlements.baseSlots, 10, "Base slots must be 10");
    assert.strictEqual(initialEntitlements.purchasedSlots, 0, "Initial purchased slots must be 0");
    assert.strictEqual(initialEntitlements.totalCapacity, 10, "Initial total capacity must be exactly 10");
    assert.strictEqual(initialEntitlements.activeListings, 0, "Initial active listings must be 0");
    assert.strictEqual(initialEntitlements.remainingSlots, 10, "Initial remaining slots must be 10");
    assert.strictEqual(initialEntitlements.canPublish, true, "Seller can publish");
    console.log("✓ TEST 2 PASSED: New Ghuba seller receives exactly 10 initial slots.\n");

    // TEST 3: Purchase 50 slots (+50 -> 60 total)
    console.log("[TEST 3] Purchasing 50 additional slots (+50 -> 60 total)...");
    const purchaseRef1 = `PAY_REF_TEST_${Date.now()}_50`;
    const purchaseResult1 = await completeCapacityPurchase({
      companyId: testCompany.id,
      reference: purchaseRef1,
      amountPaid: 1500,
      currency: "KES",
      packageId: growth50.id,
      slotsGranted: 50,
      userId: testUser.id,
    });
    assert(purchaseResult1.success, "Purchase 1 succeeded");
    assert.strictEqual(purchaseResult1.alreadyCompleted, false, "First processing of ref1");

    const after50 = await resolveListingEntitlements(testCompany.id);
    assert.strictEqual(after50.baseSlots, 10, "Base slots remain 10");
    assert.strictEqual(after50.purchasedSlots, 50, "Purchased slots are 50");
    assert.strictEqual(after50.totalCapacity, 60, "Total capacity is now 60");
    assert.strictEqual(after50.remainingSlots, 60, "Remaining slots is 60");
    console.log("✓ TEST 3 PASSED: Purchased 50 slots updates total allowance to 60.\n");

    // TEST 4: Idempotency Protection
    console.log("[TEST 4] Verifying idempotency (replaying purchaseRef1 does not grant double slots)...");
    const duplicateResult = await completeCapacityPurchase({
      companyId: testCompany.id,
      reference: purchaseRef1,
      amountPaid: 1500,
      slotsGranted: 50,
    });
    assert(duplicateResult.success, "Duplicate call handled smoothly");
    assert.strictEqual(duplicateResult.alreadyCompleted, true, "Flagged as already completed");

    const afterDuplicate = await resolveListingEntitlements(testCompany.id);
    assert.strictEqual(afterDuplicate.purchasedSlots, 50, "Purchased slots remain 50, not 100");
    assert.strictEqual(afterDuplicate.totalCapacity, 60, "Total capacity remains 60");
    console.log("✓ TEST 4 PASSED: Replay attack / duplicate webhook prevented; slots not duplicated.\n");

    // TEST 5: Subsequent Purchase of 100 slots (60 + 100 = 160 total)
    console.log("[TEST 5] Purchasing subsequent 100 slots (+100 -> 160 total)...");
    const purchaseRef2 = `PAY_REF_TEST_${Date.now()}_100`;
    const purchaseResult2 = await completeCapacityPurchase({
      companyId: testCompany.id,
      reference: purchaseRef2,
      amountPaid: 2200,
      packageId: growth100.id,
      slotsGranted: 100,
      userId: testUser.id,
    });
    assert(purchaseResult2.success, "Purchase 2 succeeded");

    const after160 = await resolveListingEntitlements(testCompany.id);
    assert.strictEqual(after160.purchasedSlots, 150, "Total purchased slots is 150 (50 + 100)");
    assert.strictEqual(after160.totalCapacity, 160, "Total capacity is now 160 (10 + 150)");
    console.log("✓ TEST 5 PASSED: Subsequent purchase correctly stacks to 160 total slots.\n");

    // TEST 6: Audit Log Integrity
    console.log("[TEST 6] Verifying immutable audit logs...");
    const audits = await (prisma as any).listingEntitlementAudit.findMany({
      where: { companyId: testCompany.id },
      orderBy: { createdAt: "asc" },
    });
    assert.strictEqual(audits.length, 2, "Expected 2 audit records for 2 purchases");
    assert.strictEqual(audits[0].slotsDelta, 50, "First audit was +50");
    assert.strictEqual(audits[0].balanceBefore, 10, "Balance before first was 10");
    assert.strictEqual(audits[0].balanceAfter, 60, "Balance after first was 60");
    assert.strictEqual(audits[1].slotsDelta, 100, "Second audit was +100");
    assert.strictEqual(audits[1].balanceBefore, 60, "Balance before second was 60");
    assert.strictEqual(audits[1].balanceAfter, 160, "Balance after second was 160");
    console.log("✓ TEST 6 PASSED: Audit trail accurately recorded all delta changes and balances.\n");

    // TEST 7: Central Enforce-Limits Integration
    console.log("[TEST 7] Verifying enforceMarketplaceItemLimit uses new capacity...");
    const limitCheck = await enforceMarketplaceItemLimit(testCompany.id, 1);
    assert.strictEqual(limitCheck.allowed, true, "Allowed to publish within 160 slots");
    assert.strictEqual(limitCheck.limit, 160, "Reported limit is 160");
    console.log("✓ TEST 7 PASSED: enforceMarketplaceItemLimit recognizes dynamic purchased capacity.\n");

    // TEST 8: Superadmin Manual Adjustment
    console.log("[TEST 8] Testing Superadmin manual capacity adjustment...");
    const manualResult = await adjustCapacityManually({
      companyId: testCompany.id,
      adminUserId: testUser.id,
      slotsDelta: 20,
      reason: "Promotional goodwill grant for market day",
    });
    assert(manualResult.success, "Manual grant succeeded");

    const afterManual = await resolveListingEntitlements(testCompany.id);
    assert.strictEqual(afterManual.totalCapacity, 180, "Total capacity is now 180 (160 + 20)");
    console.log("✓ TEST 8 PASSED: Admin adjustment applied with audit trail (+20 -> 180 slots).\n");

    console.log("===============================================================");
    console.log("🎉 ALL LISTING CAPACITY & ENTITLEMENT TESTS PASSED SUCCESSFULLY!");
    console.log("===============================================================");
  } catch (err) {
    console.error("Test Suite Execution Failed:", err);
    process.exit(1);
  } finally {
    // TEARDOWN
    console.log("\n[TEARDOWN] Cleaning up test records...");
    if (testCompany) {
      await (prisma as any).listingEntitlementAudit.deleteMany({
        where: { companyId: testCompany.id },
      });
      await (prisma as any).listingCapacityPurchase.deleteMany({
        where: { companyId: testCompany.id },
      });
      await prisma.company.delete({ where: { id: testCompany.id } }).catch(() => null);
    }
    if (testUser) {
      await prisma.user.delete({ where: { id: testUser.id } }).catch(() => null);
    }
    console.log("✓ Cleanup complete.");
  }
}

runTests();
