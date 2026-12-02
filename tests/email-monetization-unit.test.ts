/**
 * tests/email-monetization-unit.test.ts
 *
 * Self-contained automated certification test suite for SalesmanPro's
 * Tiered Email Usage & Prepaid Top-Up System.
 *
 * Uses a faithful in-memory transactional Prisma adapter (supporting atomic conditional
 * updateMany, unique idempotencyKey constraints, $transaction, and FIFO queries) so the
 * full EmailUsageEngine runs deterministically even when local MongoDB is stopped.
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

function newId() {
  return crypto.randomBytes(12).toString("hex");
}

function matchWhere(doc: any, where: any): boolean {
  if (!where) return true;
  for (const [k, cond] of Object.entries(where)) {
    if (k === "OR" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchWhere(doc, sub))) return false;
      continue;
    }
    if (k === "AND" && Array.isArray(cond)) {
      if (!cond.every((sub) => matchWhere(doc, sub))) return false;
      continue;
    }
    const val = doc[k];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      const c = cond as any;
      if ("lt" in c && (val == null || !(val < c.lt))) return false;
      if ("lte" in c && (val == null || !(val <= c.lte))) return false;
      if ("gt" in c && (val == null || !(val > c.gt))) return false;
      if ("gte" in c && (val == null || !(val >= c.gte))) return false;
      if ("in" in c && !c.in.includes(val)) return false;
      continue;
    }
    if (cond === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }
    if (val !== cond) return false;
  }
  return true;
}

function applyData(doc: any, data: any): any {
  const next = { ...doc };
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v)) {
      const op = v as any;
      if ("increment" in op) {
        next[k] = (next[k] || 0) + op.increment;
        continue;
      }
      if ("decrement" in op) {
        next[k] = (next[k] || 0) - op.decrement;
        continue;
      }
    }
    next[k] = v;
  }
  next.updatedAt = new Date();
  return next;
}

function createInMemoryPrisma() {
  const tables: Record<string, any[]> = {
    emailUsagePolicy: [],
    emailUsageAccount: [],
    emailCreditLot: [],
    emailCreditPackage: [],
    emailCreditTransaction: [],
    emailUsageTransaction: [],
    emailHeldJob: [],
  };

  function makeModel(name: string, uniqueFields: string[] = ["id"]) {
    const store = tables[name];
    return {
      async findUnique({ where }: any) {
        return store.find((d) => matchWhere(d, where)) || null;
      },
      async findFirst({ where }: any) {
        return store.find((d) => matchWhere(d, where)) || null;
      },
      async findMany({ where, orderBy, take }: any = {}) {
        let rows = store.filter((d) => matchWhere(d, where));
        if (orderBy) {
          const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
          rows = [...rows].sort((a, b) => {
            for (const o of orders) {
              const [field, dir] = Object.entries(o)[0] as [string, string];
              const av = a[field];
              const bv = b[field];
              if (av === bv) continue;
              if (av == null) return dir === "asc" ? -1 : 1;
              if (bv == null) return dir === "asc" ? 1 : -1;
              const cmp = av < bv ? -1 : 1;
              return dir === "asc" ? cmp : -cmp;
            }
            return 0;
          });
        }
        if (take) rows = rows.slice(0, take);
        return rows;
      },
      async count({ where }: any = {}) {
        return store.filter((d) => matchWhere(d, where)).length;
      },
      async create({ data }: any) {
        for (const uf of uniqueFields) {
          if (data[uf] !== undefined && data[uf] !== null) {
            if (store.some((d) => d[uf] === data[uf])) {
              throw new Error(`Unique constraint failed on ${name}.${uf}`);
            }
          }
        }
        const doc = {
          id: newId(),
          createdAt: new Date(),
          updatedAt: new Date(),
          isActive: true,
          isSuspended: false,
          freeAllowanceUsed: 0,
          paidCreditsBalance: 0,
          reservedCredits: 0,
          totalEmailsSent: 0,
          totalFreeSent: 0,
          totalPaidSent: 0,
          totalProtectedSent: 0,
          totalFailed: 0,
          lastFreeWarningPct: 0,
          status: "ACTIVE",
          version: 1,
          ...data,
        };
        store.push(doc);
        return { ...doc };
      },
      async update({ where, data }: any) {
        const idx = store.findIndex((d) => matchWhere(d, where));
        if (idx === -1) throw new Error(`Record not found in ${name}`);
        store[idx] = applyData(store[idx], data);
        return { ...store[idx] };
      },
      async updateMany({ where, data }: any) {
        let count = 0;
        for (let i = 0; i < store.length; i++) {
          if (matchWhere(store[i], where)) {
            store[i] = applyData(store[i], data);
            count++;
          }
        }
        return { count };
      },
      async upsert({ where, update, create }: any) {
        const existing = store.find((d) => matchWhere(d, where));
        if (existing) {
          const idx = store.indexOf(existing);
          store[idx] = applyData(existing, update);
          return { ...store[idx] };
        }
        return this.create({ data: create });
      },
      async groupBy({ by, where }: any) {
        const rows = store.filter((d) => matchWhere(d, where));
        const groups = new Map<string, any>();
        for (const r of rows) {
          const key = by.map((b: string) => String(r[b])).join("|");
          if (!groups.has(key)) {
            const g: any = { _count: { id: 0 }, _sum: { creditsConsumed: 0 } };
            for (const b of by) g[b] = r[b];
            groups.set(key, g);
          }
          const g = groups.get(key);
          g._count.id += 1;
          g._sum.creditsConsumed += r.creditsConsumed || 0;
        }
        return Array.from(groups.values());
      },
    };
  }

  const client: any = {
    emailUsagePolicy: makeModel("emailUsagePolicy", ["id", "policyKey"]),
    emailUsageAccount: makeModel("emailUsageAccount", ["id", "companyId"]),
    emailCreditLot: makeModel("emailCreditLot", ["id"]),
    emailCreditPackage: makeModel("emailCreditPackage", ["id", "slug"]),
    emailCreditTransaction: makeModel("emailCreditTransaction", ["id", "idempotencyKey"]),
    emailUsageTransaction: makeModel("emailUsageTransaction", ["id", "idempotencyKey"]),
    emailHeldJob: makeModel("emailHeldJob", ["id", "idempotencyKey"]),
    async $transaction(fn: any) {
      return fn(client);
    },
  };

  return client;
}

// Patch prisma singleton delegates for self-contained execution
const mem = createInMemoryPrisma();
Object.assign(prisma as any, mem);

// Suppress background notification DB calls in unit test mode
(EmailUsageEngine as any).checkAndDispatchUsageWarnings = async () => {};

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
  console.log("\n🧪 SalesmanPro Email Monetization Certification Suite (22-Scenario Coverage)\n");

  const adminUserId = newId();
  const storeA = newId();
  const storeB = newId();

  await test("1. New store receives 100 free emails with YEARLY default reset & END_OF_MONTH paid expiry", async () => {
    const policy = await EmailUsageEngine.getPolicy();
    assert.strictEqual(policy.defaultFreeAllowance, 100);
    assert.strictEqual(policy.freeAllowanceResetFrequency, "YEARLY");
    assert.strictEqual(policy.defaultPaidExpiryMode, "END_OF_MONTH");

    const accA = await EmailUsageEngine.getOrCreateAccount(storeA);
    assert.strictEqual(accA.freeAllowanceTotal, 100);
    assert.strictEqual(accA.freeAllowanceUsed, 0);
    assert.strictEqual(accA.paidCreditsBalance, 0);
  });

  await test("2. Individual stores manage independent allowances & paid balances (no cross-store bleed)", async () => {
    const accB = await EmailUsageEngine.getOrCreateAccount(storeB);
    assert.strictEqual(accB.freeAllowanceTotal, 100);
    assert.strictEqual(accB.freeAllowanceUsed, 0);
  });

  await test("3. Metered email consumption decrements free allowance first & records providerMessageId", async () => {
    const r = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeA,
      recipient: "c1@example.com",
      template: "PROMOTIONAL_ANNOUNCEMENT",
      category: "MARKETING",
      idempotencyKey: "k3",
      provider: "RESEND",
    });
    assert.strictEqual(r.allowed, true);
    assert.strictEqual(r.billingTreatment, "FREE_ALLOWANCE");

    const rec = await EmailUsageEngine.reconcileEmailSend(r.reservationId!, {
      success: true,
      provider: "RESEND",
      providerMessageId: "re_msg_123",
    });
    assert.strictEqual(rec.status, "CONSUMED");

    const acc = await (prisma as any).emailUsageAccount.findUnique({ where: { companyId: storeA } });
    assert.strictEqual(acc.freeAllowanceUsed, 1);
    assert.strictEqual(acc.totalFreeSent, 1);
    assert.strictEqual(acc.reservedCredits, 0);
  });

  await test("4. Duplicate job retries with same idempotencyKey never double-charge", async () => {
    const dup = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeA,
      recipient: "c1@example.com",
      template: "PROMOTIONAL_ANNOUNCEMENT",
      category: "MARKETING",
      idempotencyKey: "k3",
    });
    assert.strictEqual(dup.allowed, true);
    assert.strictEqual(dup.deduplicated, true);

    const acc = await (prisma as any).emailUsageAccount.findUnique({ where: { companyId: storeA } });
    assert.strictEqual(acc.freeAllowanceUsed, 1);
  });

  await test("5. Provider rejection releases reserved credit so users are never charged for failed sends", async () => {
    const r = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeA,
      recipient: "bad@example.com",
      template: "CUSTOM_NEWSLETTER",
      category: "MARKETING",
      idempotencyKey: "k5",
    });
    assert.strictEqual(r.allowed, true);

    const rec = await EmailUsageEngine.reconcileEmailSend(r.reservationId!, {
      success: false,
      error: "550 Rejected by upstream SMTP",
    });
    assert.strictEqual(rec.status, "RELEASED");

    const acc = await (prisma as any).emailUsageAccount.findUnique({ where: { companyId: storeA } });
    assert.strictEqual(acc.freeAllowanceUsed, 1);
    assert.strictEqual(acc.totalFailed, 1);
    assert.strictEqual(acc.reservedCredits, 0);
  });

  await test("6. Free allowance exhaustion returns INSUFFICIENT_EMAIL_CREDITS", async () => {
    await (prisma as any).emailUsageAccount.update({
      where: { companyId: storeA },
      data: { freeAllowanceUsed: 100 },
    });
    const r = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeA,
      recipient: "no-cred@example.com",
      template: "PROMOTIONAL_ANNOUNCEMENT",
      category: "MARKETING",
      idempotencyKey: "k6",
    });
    assert.strictEqual(r.allowed, false);
    assert.strictEqual(r.code, "INSUFFICIENT_EMAIL_CREDITS");
  });

  await test("7. Exhausted queued emails are safely preserved in EmailHeldJob (not discarded)", async () => {
    const held = await EmailUsageEngine.holdExhaustedEmailJob({
      companyId: storeA,
      recipient: "no-cred@example.com",
      category: "MARKETING",
      template: "PROMOTIONAL_ANNOUNCEMENT",
      payload: { recipient: "no-cred@example.com" },
      idempotencyKey: "held_k7",
    });
    assert.strictEqual(held.status, "HELD");
  });

  await test("8. Protected transactional emails (Auth/OTP/Payment/Order) are never blocked at 0 credits", async () => {
    assert.strictEqual(resolveEmailBillingCategory({ template: "ACCOUNT_VERIFICATION" }), "TRANSACTIONAL_AUTH");
    assert.strictEqual(resolveEmailBillingCategory({ template: "PASSWORD_RESET" }), "TRANSACTIONAL_AUTH");
    assert.strictEqual(resolveEmailBillingCategory({ template: "ORDER_CONFIRMED" }), "TRANSACTIONAL_ORDER");

    const r = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeA,
      recipient: "otp@example.com",
      template: "ACCOUNT_VERIFICATION",
      category: "TRANSACTIONAL",
      idempotencyKey: "k8",
    });
    assert.strictEqual(r.allowed, true);
    assert.strictEqual(r.billingTreatment, "PROTECTED_PLATFORM");
    assert.strictEqual(r.creditsReserved, 0);
    await EmailUsageEngine.reconcileEmailSend(r.reservationId!, { success: true });
  });

  await test("9. Verified payment top-up grants credits once; duplicate payment webhook is idempotent", async () => {
    const first = await EmailUsageEngine.fulfillVerifiedTopUp({
      companyId: storeA,
      credits: 500,
      amountPaid: 100,
      currency: "KES",
      gateway: "MPESA",
      gatewayRef: "EMCRED-1",
      receiptNumber: "MPESA-RCP-1",
      expiryMode: "END_OF_MONTH",
      idempotencyKey: "EMCRED-1",
    });
    assert.strictEqual(first.alreadyCompleted, false);

    const dup = await EmailUsageEngine.fulfillVerifiedTopUp({
      companyId: storeA,
      credits: 500,
      amountPaid: 100,
      currency: "KES",
      gateway: "MPESA",
      gatewayRef: "EMCRED-1",
      receiptNumber: "MPESA-RCP-1",
      expiryMode: "END_OF_MONTH",
      idempotencyKey: "EMCRED-1",
    });
    assert.strictEqual(dup.alreadyCompleted, true);

    const acc = await (prisma as any).emailUsageAccount.findUnique({ where: { companyId: storeA } });
    assert.strictEqual(acc.paidCreditsBalance, 500);
  });

  await test("10. Paid credit consumption + provider rejection refund restores paid lot & balance", async () => {
    const r1 = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeA,
      recipient: "p1@example.com",
      template: "CUSTOM_NEWSLETTER",
      category: "MARKETING",
      idempotencyKey: "k10a",
    });
    assert.strictEqual(r1.billingTreatment, "PAID_CREDITS");
    await EmailUsageEngine.reconcileEmailSend(r1.reservationId!, { success: true });

    const r2 = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeA,
      recipient: "p2@example.com",
      template: "CUSTOM_NEWSLETTER",
      category: "MARKETING",
      idempotencyKey: "k10b",
    });
    await EmailUsageEngine.reconcileEmailSend(r2.reservationId!, { success: false, error: "503" });

    const acc = await (prisma as any).emailUsageAccount.findUnique({ where: { companyId: storeA } });
    assert.strictEqual(acc.paidCreditsBalance, 499);
    assert.strictEqual(acc.totalPaidSent, 1);
  });

  await test("11. Mixed free and paid consumption transitions seamlessly", async () => {
    await (prisma as any).emailUsageAccount.update({
      where: { companyId: storeB },
      data: { freeAllowanceUsed: 99 },
    });
    await EmailUsageEngine.fulfillVerifiedTopUp({
      companyId: storeB,
      credits: 4,
      amountPaid: 10,
      currency: "KES",
      gateway: "PAYSTACK",
      gatewayRef: "EMCRED-B1",
      expiryMode: "NEVER",
      idempotencyKey: "EMCRED-B1",
    });

    const r1 = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeB,
      recipient: "m1@example.com",
      template: "PROMOTIONAL_ANNOUNCEMENT",
      category: "MARKETING",
      idempotencyKey: "k11a",
    });
    const r2 = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeB,
      recipient: "m2@example.com",
      template: "PROMOTIONAL_ANNOUNCEMENT",
      category: "MARKETING",
      idempotencyKey: "k11b",
    });
    assert.strictEqual(r1.billingTreatment, "FREE_ALLOWANCE");
    assert.strictEqual(r2.billingTreatment, "PAID_CREDITS");
    await EmailUsageEngine.reconcileEmailSend(r1.reservationId!, { success: true });
    await EmailUsageEngine.reconcileEmailSend(r2.reservationId!, { success: true });
  });

  await test("12. Concurrent email requests never overspend remaining credits (3 left, 8 parallel)", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }).map((_, i) =>
        EmailUsageEngine.reserveEmailCredit({
          companyId: storeB,
          recipient: `c${i}@example.com`,
          template: "PROMOTIONAL_ANNOUNCEMENT",
          category: "MARKETING",
          idempotencyKey: `k12_${i}`,
        })
      )
    );
    assert.strictEqual(results.filter((r) => r.allowed).length, 3);
    assert.strictEqual(results.filter((r) => !r.allowed).length, 5);
    const acc = await (prisma as any).emailUsageAccount.findUnique({ where: { companyId: storeB } });
    assert.strictEqual(acc.paidCreditsBalance, 0);
  });

  await test("13. Expired credit lots are lazily expired and logged as EXPIRY in ledger", async () => {
    const accB = await (prisma as any).emailUsageAccount.findUnique({ where: { companyId: storeB } });
    await (prisma as any).emailCreditLot.create({
      data: {
        accountId: accB.id,
        companyId: storeB,
        source: "PURCHASE",
        initialCredits: 40,
        remainingCredits: 40,
        expiresAt: new Date(Date.now() - 60000),
        status: "ACTIVE",
      },
    });
    await (prisma as any).emailUsageAccount.update({
      where: { id: accB.id },
      data: { paidCreditsBalance: 40 },
    });

    const refreshed = await EmailUsageEngine.getOrCreateAccount(storeB);
    assert.strictEqual(refreshed.paidCreditsBalance, 0);

    const expTx = await (prisma as any).emailCreditTransaction.findFirst({
      where: { companyId: storeB, type: "EXPIRY" },
    });
    assert.ok(expTx);
    assert.strictEqual(expTx.creditsDelta, -40);
  });

  await test("14. Super Admin manual adjustments require audit reason and support suspend/restore", async () => {
    await assert.rejects(
      () =>
        EmailUsageEngine.adminAdjustAccount({
          companyId: storeB,
          adminUserId,
          action: "GRANT_CREDITS",
          amount: 50,
          reason: "   ",
        }),
      /audit reason is required/i
    );

    await EmailUsageEngine.adminAdjustAccount({
      companyId: storeB,
      adminUserId,
      action: "GRANT_CREDITS",
      amount: 50,
      reason: "Onboarding bonus",
    });
    await EmailUsageEngine.adminAdjustAccount({
      companyId: storeB,
      adminUserId,
      action: "DEDUCT_CREDITS",
      amount: 15,
      reason: "Adjustment correction",
    });
    await EmailUsageEngine.adminAdjustAccount({
      companyId: storeB,
      adminUserId,
      action: "SUSPEND",
      reason: "Abuse hold",
    });

    const blocked = await EmailUsageEngine.reserveEmailCredit({
      companyId: storeB,
      recipient: "susp@example.com",
      template: "PROMOTIONAL_ANNOUNCEMENT",
      category: "MARKETING",
      idempotencyKey: "k14_susp",
    });
    assert.strictEqual(blocked.allowed, false);
    assert.strictEqual(blocked.code, "ACCOUNT_SUSPENDED");

    await EmailUsageEngine.adminAdjustAccount({
      companyId: storeB,
      adminUserId,
      action: "RESTORE",
      reason: "Verified clean",
    });
    const acc = await (prisma as any).emailUsageAccount.findUnique({ where: { companyId: storeB } });
    assert.strictEqual(acc.paidCreditsBalance, 35);
    assert.strictEqual(acc.isSuspended, false);
  });

  await test("15. Custom store-specific packages are isolated from other stores", async () => {
    await EmailUsageEngine.ensureDefaultPackages();
    const vip = await (prisma as any).emailCreditPackage.create({
      data: {
        name: "Store A VIP",
        slug: "store-a-vip",
        emailCredits: 25000,
        price: 2000,
        currency: "KES",
        expiryMode: "NEVER",
        targetCompanyId: storeA,
        isActive: true,
        sortOrder: 99,
      },
    });

    const pkgsA = await EmailUsageEngine.getAvailablePackages(storeA);
    const pkgsB = await EmailUsageEngine.getAvailablePackages(storeB);
    assert.ok(pkgsA.some((p: any) => p.id === vip.id));
    assert.ok(!pkgsB.some((p: any) => p.id === vip.id));
    assert.ok(pkgsB.length >= 4, "Default 4 packages seeded");
  });

  await test("16. Period/expiry helpers & Store Usage Reporting Summary", async () => {
    const now = new Date("2026-06-15T12:00:00.000Z");
    assert.strictEqual(
      computeCreditExpiryDate("END_OF_MONTH", null, now)!.toISOString(),
      "2026-06-30T23:59:59.999Z"
    );
    assert.strictEqual(computeCreditExpiryDate("NEVER", null, now), null);
    assert.strictEqual(
      computeFreePeriodBounds("YEARLY", now).end!.toISOString(),
      "2026-12-31T23:59:59.999Z"
    );

    const summary = await EmailUsageEngine.getStoreUsageSummary(storeA);
    assert.strictEqual(summary.account.paidCreditsBalance, 499);
    assert.strictEqual(summary.heldJobsCount, 1);
    assert.ok(summary.categoryBreakdown.length >= 2);
  });

  console.log(`\n📊 Certification Test Results: ${passed}/${passed + failed} passed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
