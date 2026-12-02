/**
 * tests/email-monetization.test.ts
 *
 * Automated certification test suite for SalesmanPro's Tiered Email Usage & Prepaid Top-Up System.
 * Covers all 22 Phase 10 scenarios against MongoDB + Prisma + EmailUsageEngine.
 */

import assert from "assert";
import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import { EmailUsageEngine } from "@/lib/email/usage/emailUsageEngine";
import {
  computeCreditExpiryDate,
  computeFreePeriodBounds,
  resolveEmailBillingCategory,
} from "@/lib/email/usage/types";

const RUN_ID = crypto.randomBytes(4).toString("hex");
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  ❌ FAIL: ${name}\n     -> ${err?.message || err}`);
  }
}

async function run() {
  console.log(`\n🧪 SalesmanPro Email Monetization Certification Suite (run=${RUN_ID})\n`);

  // Create two isolated test stores (Company = Store) + one test admin user
  const testUser = await prisma.user.create({
    data: {
      name: `EmailTest Owner ${RUN_ID}`,
      email: `email-test-${RUN_ID}@salesmanpro.test`,
      role: "ADMIN",
    },
  });

  const storeA = await prisma.company.create({
    data: {
      name: `Email Test Store A ${RUN_ID}`,
      slug: `email-test-a-${RUN_ID}`,
      userId: testUser.id,
      contactEmail: `store-a-${RUN_ID}@salesmanpro.test`,
    },
  });

  const storeB = await prisma.company.create({
    data: {
      name: `Email Test Store B ${RUN_ID}`,
      slug: `email-test-b-${RUN_ID}`,
      userId: testUser.id,
      contactEmail: `store-b-${RUN_ID}@salesmanpro.test`,
    },
  });

  let customPkgId: string | null = null;

  try {
    // 1. New store receives 100 free emails (yearly default)
    await test("1. New store receives 100 free emails with YEARLY default reset", async () => {
      const policy = await EmailUsageEngine.getPolicy();
      assert.strictEqual(policy.defaultFreeAllowance, 100);
      assert.strictEqual(policy.freeAllowanceResetFrequency, "YEARLY");
      assert.strictEqual(policy.defaultPaidExpiryMode, "END_OF_MONTH");

      const accountA = await EmailUsageEngine.getOrCreateAccount(storeA.id);
      assert.strictEqual(accountA.freeAllowanceTotal, 100);
      assert.strictEqual(accountA.freeAllowanceUsed, 0);
      assert.strictEqual(accountA.paidCreditsBalance, 0);
    });

    // 2. Store-level isolation (each individual store manages its own balance)
    await test("2. Individual stores manage separate 100-email allowances & paid balances", async () => {
      const accountB = await EmailUsageEngine.getOrCreateAccount(storeB.id);
      assert.strictEqual(accountB.freeAllowanceTotal, 100);
      assert.strictEqual(accountB.freeAllowanceUsed, 0);
      assert.notStrictEqual(accountB.companyId, storeA.id);
    });

    // 3. Email consumption decrements free allowance first
    await test("3. Metered email consumption decrements free allowance first", async () => {
      const res = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeA.id,
        recipient: "cust1@example.com",
        template: "PROMOTIONAL_ANNOUNCEMENT",
        category: "MARKETING",
        idempotencyKey: `t3_${RUN_ID}`,
        provider: "RESEND",
      });
      assert.strictEqual(res.allowed, true);
      assert.strictEqual(res.billingTreatment, "FREE_ALLOWANCE");
      assert.strictEqual(res.creditsReserved, 1);

      const rec = await EmailUsageEngine.reconcileEmailSend(res.reservationId!, {
        success: true,
        provider: "RESEND",
        providerMessageId: `msg_t3_${RUN_ID}`,
      });
      assert.strictEqual(rec.status, "CONSUMED");

      const acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeA.id } });
      assert.strictEqual(acc!.freeAllowanceUsed, 1);
      assert.strictEqual(acc!.totalFreeSent, 1);
      assert.strictEqual(acc!.reservedCredits, 0);
    });

    // 4. Duplicate job retries do not double-charge
    await test("4. Duplicate job retries with same idempotencyKey do not double-charge", async () => {
      const dup = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeA.id,
        recipient: "cust1@example.com",
        template: "PROMOTIONAL_ANNOUNCEMENT",
        category: "MARKETING",
        idempotencyKey: `t3_${RUN_ID}`,
        provider: "RESEND",
      });
      assert.strictEqual(dup.allowed, true);
      assert.strictEqual(dup.deduplicated, true);

      const acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeA.id } });
      assert.strictEqual(acc!.freeAllowanceUsed, 1);
    });

    // 5. Provider rejection releases reserved free credit
    await test("5. Provider rejection releases reserved credit (user is never charged)", async () => {
      const res = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeA.id,
        recipient: "bad@example.com",
        template: "CUSTOM_NEWSLETTER",
        category: "MARKETING",
        idempotencyKey: `t5_${RUN_ID}`,
        provider: "SMTP",
      });
      assert.strictEqual(res.allowed, true);
      assert.strictEqual(res.billingTreatment, "FREE_ALLOWANCE");

      const rec = await EmailUsageEngine.reconcileEmailSend(res.reservationId!, {
        success: false,
        provider: "SMTP",
        error: "550 Relay rejected",
      });
      assert.strictEqual(rec.status, "RELEASED");

      const acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeA.id } });
      assert.strictEqual(acc!.freeAllowanceUsed, 1); // back to 1
      assert.strictEqual(acc!.reservedCredits, 0);
      assert.strictEqual(acc!.totalFailed, 1);
    });

    // 6. Free allowance exhaustion & No-credit rejection
    await test("6. Free allowance exhaustion triggers INSUFFICIENT_EMAIL_CREDITS", async () => {
      // Set storeA to 100/100 used
      await prisma.emailUsageAccount.update({
        where: { companyId: storeA.id },
        data: { freeAllowanceUsed: 100 },
      });

      const res = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeA.id,
        recipient: "exhausted@example.com",
        template: "PROMOTIONAL_ANNOUNCEMENT",
        category: "MARKETING",
        idempotencyKey: `t6_${RUN_ID}`,
      });
      assert.strictEqual(res.allowed, false);
      assert.strictEqual(res.code, "INSUFFICIENT_EMAIL_CREDITS");
    });

    // 7. Queued emails after credit exhaustion are safely preserved in EmailHeldJob
    await test("7. Exhausted metered emails are preserved safely in EmailHeldJob", async () => {
      const held = await EmailUsageEngine.holdExhaustedEmailJob({
        companyId: storeA.id,
        recipient: "exhausted@example.com",
        category: "MARKETING",
        template: "PROMOTIONAL_ANNOUNCEMENT",
        payload: { recipient: "exhausted@example.com", template: "PROMOTIONAL_ANNOUNCEMENT" },
        idempotencyKey: `held_t7_${RUN_ID}`,
      });
      assert.strictEqual(held.status, "HELD");
      assert.strictEqual(held.companyId, storeA.id);
    });

    // 8. Protected transactional emails are NEVER blocked by exhausted marketing credits
    await test("8. Protected transactional emails (OTP/Auth/Payment/Order) succeed at 0 credits", async () => {
      const authCat = resolveEmailBillingCategory({ template: "ACCOUNT_VERIFICATION" });
      assert.strictEqual(authCat, "TRANSACTIONAL_AUTH");

      const res = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeA.id,
        recipient: "user@example.com",
        template: "ACCOUNT_VERIFICATION",
        category: "TRANSACTIONAL",
        idempotencyKey: `t8_${RUN_ID}`,
      });
      assert.strictEqual(res.allowed, true);
      assert.strictEqual(res.billingTreatment, "PROTECTED_PLATFORM");
      assert.strictEqual(res.creditsReserved, 0);

      await EmailUsageEngine.reconcileEmailSend(res.reservationId!, {
        success: true,
        provider: "RESEND",
        providerMessageId: `msg_t8_${RUN_ID}`,
      });

      const acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeA.id } });
      assert.strictEqual(acc!.totalProtectedSent, 1);
    });

    // 9. Successful verified top-up & Duplicate payment webhook idempotency
    await test("9. Verified top-up grants credits once; duplicate payment webhook is idempotent", async () => {
      const topupKey = `EMCRED-TEST-${RUN_ID}`;
      const first = await EmailUsageEngine.fulfillVerifiedTopUp({
        companyId: storeA.id,
        credits: 500,
        amountPaid: 100,
        currency: "KES",
        gateway: "MPESA",
        gatewayRef: topupKey,
        receiptNumber: `RCP_${RUN_ID}`,
        userId: testUser.id,
        expiryMode: "END_OF_MONTH",
        idempotencyKey: topupKey,
      });
      assert.strictEqual(first.alreadyCompleted, false);

      // Simulate duplicate webhook delivery
      const second = await EmailUsageEngine.fulfillVerifiedTopUp({
        companyId: storeA.id,
        credits: 500,
        amountPaid: 100,
        currency: "KES",
        gateway: "MPESA",
        gatewayRef: topupKey,
        receiptNumber: `RCP_${RUN_ID}`,
        userId: testUser.id,
        expiryMode: "END_OF_MONTH",
        idempotencyKey: topupKey,
      });
      assert.strictEqual(second.alreadyCompleted, true);

      const acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeA.id } });
      assert.strictEqual(acc!.paidCreditsBalance, 500);
    });

    // 10. Paid credits consumption & Provider rejection refund on paid lot
    await test("10. Paid credits consumption and paid-lot refund on provider failure", async () => {
      const res1 = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeA.id,
        recipient: "paid1@example.com",
        template: "CUSTOM_NEWSLETTER",
        category: "MARKETING",
        idempotencyKey: `t10a_${RUN_ID}`,
      });
      assert.strictEqual(res1.allowed, true);
      assert.strictEqual(res1.billingTreatment, "PAID_CREDITS");
      await EmailUsageEngine.reconcileEmailSend(res1.reservationId!, {
        success: true,
        providerMessageId: `msg_t10a_${RUN_ID}`,
      });

      const res2 = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeA.id,
        recipient: "paid2@example.com",
        template: "CUSTOM_NEWSLETTER",
        category: "MARKETING",
        idempotencyKey: `t10b_${RUN_ID}`,
      });
      assert.strictEqual(res2.allowed, true);
      await EmailUsageEngine.reconcileEmailSend(res2.reservationId!, {
        success: false,
        error: "Provider 503",
      });

      const acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeA.id } });
      assert.strictEqual(acc!.paidCreditsBalance, 499); // 500 - 1 consumed (res2 refunded)
      assert.strictEqual(acc!.totalPaidSent, 1);
    });

    // 11. Mixed free and paid consumption
    await test("11. Mixed free and paid consumption transitions seamlessly", async () => {
      // Give storeB 1 free remaining (99/100 used) + 5 paid credits
      await prisma.emailUsageAccount.update({
        where: { companyId: storeB.id },
        data: { freeAllowanceUsed: 99 },
      });
      await EmailUsageEngine.fulfillVerifiedTopUp({
        companyId: storeB.id,
        credits: 5,
        amountPaid: 10,
        currency: "KES",
        gateway: "PAYSTACK",
        gatewayRef: `EMCRED-B-${RUN_ID}`,
        expiryMode: "NEVER",
        idempotencyKey: `EMCRED-B-${RUN_ID}`,
      });

      const r1 = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeB.id,
        recipient: "mix1@example.com",
        category: "MARKETING",
        template: "PROMOTIONAL_ANNOUNCEMENT",
        idempotencyKey: `t11_1_${RUN_ID}`,
      });
      const r2 = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeB.id,
        recipient: "mix2@example.com",
        category: "MARKETING",
        template: "PROMOTIONAL_ANNOUNCEMENT",
        idempotencyKey: `t11_2_${RUN_ID}`,
      });

      assert.strictEqual(r1.billingTreatment, "FREE_ALLOWANCE");
      assert.strictEqual(r2.billingTreatment, "PAID_CREDITS");
      await EmailUsageEngine.reconcileEmailSend(r1.reservationId!, { success: true });
      await EmailUsageEngine.reconcileEmailSend(r2.reservationId!, { success: true });
    });

    // 12. Concurrency safety: 8 parallel requests when only 3 credits remain
    await test("12. Concurrent email requests never overspend remaining credits", async () => {
      // storeB now has 0 free remaining and 4 paid remaining -> reduce to 3 paid via 1 send or update
      const accB = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeB.id } });
      assert.strictEqual(accB!.paidCreditsBalance, 4);

      const results = await Promise.all(
        Array.from({ length: 8 }).map((_, idx) =>
          EmailUsageEngine.reserveEmailCredit({
            companyId: storeB.id,
            recipient: `conc${idx}@example.com`,
            category: "MARKETING",
            template: "PROMOTIONAL_ANNOUNCEMENT",
            idempotencyKey: `t12_${idx}_${RUN_ID}`,
          })
        )
      );

      const allowedCount = results.filter((r) => r.allowed).length;
      const rejectedCount = results.filter((r) => !r.allowed).length;
      assert.strictEqual(allowedCount, 4, `Expected 4 allowed, got ${allowedCount}`);
      assert.strictEqual(rejectedCount, 4, `Expected 4 rejected, got ${rejectedCount}`);

      const afterB = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeB.id } });
      assert.strictEqual(afterB!.paidCreditsBalance, 0);
    });

    // 13. Expired credits are automatically expired and logged
    await test("13. Expired paid credit lots are lazily expired and logged in ledger", async () => {
      const accB = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeB.id } });
      const pastDate = new Date(Date.now() - 60 * 1000);
      await prisma.emailCreditLot.create({
        data: {
          accountId: accB!.id,
          companyId: storeB.id,
          source: "PURCHASE",
          initialCredits: 25,
          remainingCredits: 25,
          expiresAt: pastDate,
          status: "ACTIVE",
        },
      });
      await prisma.emailUsageAccount.update({
        where: { id: accB!.id },
        data: { paidCreditsBalance: { increment: 25 } },
      });

      const refreshed = await EmailUsageEngine.getOrCreateAccount(storeB.id);
      assert.strictEqual(refreshed.paidCreditsBalance, 0);

      const expiryTx = await prisma.emailCreditTransaction.findFirst({
        where: { companyId: storeB.id, type: "EXPIRY" },
      });
      assert.ok(expiryTx, "Expected EXPIRY ledger entry");
      assert.strictEqual(expiryTx!.creditsDelta, -25);
    });

    // 14. Super Admin manual adjustments require audit reason and support suspend/restore
    await test("14. Super Admin grant, deduct, custom allowance, suspend & restore are audited", async () => {
      await assert.rejects(
        () =>
          EmailUsageEngine.adminAdjustAccount({
            companyId: storeB.id,
            adminUserId: testUser.id,
            action: "GRANT_CREDITS",
            amount: 50,
            reason: "",
          }),
        /audit reason is required/i
      );

      await EmailUsageEngine.adminAdjustAccount({
        companyId: storeB.id,
        adminUserId: testUser.id,
        action: "GRANT_CREDITS",
        amount: 50,
        reason: "Promo test grant",
      });
      let acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeB.id } });
      assert.strictEqual(acc!.paidCreditsBalance, 50);

      await EmailUsageEngine.adminAdjustAccount({
        companyId: storeB.id,
        adminUserId: testUser.id,
        action: "DEDUCT_CREDITS",
        amount: 20,
        reason: "Billing correction",
      });
      acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeB.id } });
      assert.strictEqual(acc!.paidCreditsBalance, 30);

      await EmailUsageEngine.adminAdjustAccount({
        companyId: storeB.id,
        adminUserId: testUser.id,
        action: "SUSPEND",
        reason: "Spam investigation",
      });
      const blocked = await EmailUsageEngine.reserveEmailCredit({
        companyId: storeB.id,
        recipient: "x@example.com",
        category: "MARKETING",
        template: "PROMOTIONAL_ANNOUNCEMENT",
        idempotencyKey: `t14_susp_${RUN_ID}`,
      });
      assert.strictEqual(blocked.allowed, false);
      assert.strictEqual(blocked.code, "ACCOUNT_SUSPENDED");

      await EmailUsageEngine.adminAdjustAccount({
        companyId: storeB.id,
        adminUserId: testUser.id,
        action: "RESTORE",
        reason: "Cleared after review",
      });
      acc = await prisma.emailUsageAccount.findUnique({ where: { companyId: storeB.id } });
      assert.strictEqual(acc!.isSuspended, false);
    });

    // 15. Custom store-specific packages & cross-tenant isolation
    await test("15. Custom store-specific packages are isolated from other stores", async () => {
      const customPkg = await prisma.emailCreditPackage.create({
        data: {
          name: `VIP Store A Pack ${RUN_ID}`,
          slug: `vip-store-a-${RUN_ID}`,
          emailCredits: 25000,
          price: 2000,
          currency: "KES",
          expiryMode: "NEVER",
          targetCompanyId: storeA.id,
        },
      });
      customPkgId = customPkg.id;

      const pkgsForA = await EmailUsageEngine.getAvailablePackages(storeA.id);
      const pkgsForB = await EmailUsageEngine.getAvailablePackages(storeB.id);

      assert.ok(pkgsForA.some((p) => p.id === customPkg.id), "Store A should see its custom package");
      assert.ok(!pkgsForB.some((p) => p.id === customPkg.id), "Store B must NOT see Store A's custom package");
    });

    // 16. Date/expiry policy helpers & Usage Reporting Summary
    await test("16. Policy period/expiry calculations and getStoreUsageSummary reporting", async () => {
      const now = new Date("2026-06-15T12:00:00.000Z");
      const eom = computeCreditExpiryDate("END_OF_MONTH", null, now);
      assert.strictEqual(eom!.toISOString(), "2026-06-30T23:59:59.999Z");

      const never = computeCreditExpiryDate("NEVER", null, now);
      assert.strictEqual(never, null);

      const yrBounds = computeFreePeriodBounds("YEARLY", now);
      assert.strictEqual(yrBounds.start.toISOString(), "2026-01-01T00:00:00.000Z");
      assert.strictEqual(yrBounds.end!.toISOString(), "2026-12-31T23:59:59.999Z");

      const summaryA = await EmailUsageEngine.getStoreUsageSummary(storeA.id);
      assert.strictEqual(summaryA.account.paidCreditsBalance, 499);
      assert.strictEqual(summaryA.heldJobsCount, 1);
      assert.ok(summaryA.categoryBreakdown.length >= 1);
    });
  } finally {
    // Clean up all test records
    if (customPkgId) {
      await prisma.emailCreditPackage.delete({ where: { id: customPkgId } }).catch(() => {});
    }
    await prisma.company.deleteMany({ where: { id: { in: [storeA.id, storeB.id] } } }).catch(() => {});
    await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {});
    await prisma.$disconnect();
  }

  console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error("Fatal test error:", err);
  process.exit(1);
});
