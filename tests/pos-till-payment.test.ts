/**
 * tests/pos-till-payment.test.ts
 *
 * M-Pesa at the POS: direct till payments, confirmed prompts and paybill matching, through the
 * real order routes. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/pos_test?replicaSet=rs0" npm run test:pos-till
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";
process.env.MPESA_ENVIRONMENT = "sandbox";
process.env.MPESA_SHORTCODE = "600000";
process.env.MPESA_LIVE_SHORTCODE = "";

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { buildPosMpesa } from "../lib/pos/posMpesaTender";
import { processMpesaC2bCallback } from "../lib/whatsapp/payments/mpesaCallbackHandler";
import { POST as shopOrder } from "../app/api/shop/orders/route";
import { POST as serviceOrder } from "../app/api/shop/serviceOrders/route";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => void notices.push(e);
// Nothing here may contact Safaricom. A prompt sent while finishing a sale would show up here.
const outbound: string[] = [];
globalThis.fetch = (async (input: any) => {
  outbound.push(String(input?.url || input));
  throw new Error("network blocked in tests");
}) as any;

const id = () => randomBytes(12).toString("hex");
const mpesaCode = () => ("Q7" + randomBytes(8).toString("hex").toUpperCase()).slice(0, 10);

async function makeStore() {
  const store = id();
  const cashier = id();
  await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: store }, name: "Store", slug: store, contactEmail: "s@example.com", userId: { $oid: cashier } }] });
  await prisma.$runCommandRaw({ insert: "User", documents: [{ _id: { $oid: cashier }, name: "Cashier", email: `${cashier}@example.com`, role: "ADMIN", companyId: { $oid: store }, isActive: true }] });
  const listing = await prisma.marketplaceListings.create({
    data: { companyId: store, name: "Item", subCategory: {}, finalPrice: 1000, quantity: 50 } as any,
  });
  const token = await encode({ token: { id: cashier, sub: cashier, role: "ADMIN", companyId: store, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { store, token, listing: listing.id };
}
type Store = Awaited<ReturnType<typeof makeStore>>;

async function sell(s: Store, extra: Record<string, any>, opts: { route?: "shop" | "service"; token?: string | null } = {}) {
  const service = opts.route === "service";
  const token = opts.token === undefined ? s.token : opts.token;
  const body = {
    companyId: s.store, paymentOption: "mpesa", channel: "POS", source: "POS", isWalkIn: true, cashierName: "Asha",
    name: "Walk-in", email: "w@example.com", phone: "0000000000", totalPrice: 1000, totalFinalPrice: 1000,
    items: [{ marketplaceListingId: s.listing, quantity: 1, price: 1000 }],
    ...extra,
  };
  const req = new NextRequest("http://localhost/api/shop/orders", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", "x-forwarded-for": id(), ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  const res = await (service ? serviceOrder : shopOrder)(req as any, {} as any);
  return { status: res.status, json: await res.json() };
}
const orders = (s: Store) => prisma.customerOrder.findMany({ where: { companyId: s.store }, include: { Payment: true } });
const stock = async (s: Store) => (await prisma.marketplaceListings.findUnique({ where: { id: s.listing } }))!.quantity;
const till = (code = mpesaCode(), amount: number | string = 1000) => ({ posMpesa: { type: "TILL", code, amount } });

/** The sale was refused and left nothing behind. */
async function assertRefused(s: Store, r: { status: number; json: any }, status: number, message: RegExp) {
  assert.equal(r.status, status, JSON.stringify(r.json));
  assert.match(r.json.error, message);
  assert.equal((await orders(s)).length, 0);
  assert.equal(await stock(s), 50);
}
async function assertPaid(s: Store, r: { status: number; json: any }, receipt: string) {
  assert.ok(r.status < 300, JSON.stringify(r.json));
  const [order] = await orders(s);
  assert.equal(order.paymentStatus, "COMPLETED");
  assert.equal(order.Payment.length, 1);
  assert.deepEqual([order.Payment[0].transactionId, order.Payment[0].amount, order.Payment[0].provider], [receipt, 1000, "MPESA"]);
  return order;
}

/** Optional name pattern, so groups can run side by side on separate databases. */
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0, failed = 0;
async function check(name: string, fn: (s: Store) => Promise<void>) {
  if (only && !only.test(name)) return;
  try {
    outbound.length = notices.length = 0;
    await fn(await makeStore());
    assert.deepEqual(outbound.filter((u) => /safaricom/i.test(u)), [], "a second M-Pesa prompt was sent");
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${String(e.message).trim().split("\n").slice(-1)[0].slice(0, 300)}`);
  }
}

async function run() {
  await check("Screen: a sale cannot finish without a confirmed prompt or a valid code and amount", async () => {
    const base = { stkStatus: "idle", checkoutRequestId: null, total: 1000 };
    assert.match(buildPosMpesa({ ...base, till: null }).error!, /Send the M-Pesa prompt/);
    assert.match(buildPosMpesa({ ...base, till: { code: "ABC", amount: "1000" } }).error!, /10-character/);
    assert.match(buildPosMpesa({ ...base, till: { code: "QX76HJ92LK", amount: "" } }).error!, /amount/i);
    assert.match(buildPosMpesa({ ...base, till: { code: "QX76HJ92LK", amount: "900" } }).error!, /paid 900/);
    assert.deepEqual(buildPosMpesa({ ...base, till: { code: "qx76 hj92lk", amount: "1000" } }).posMpesa, { type: "TILL", code: "QX76HJ92LK", amount: 1000 });
    assert.deepEqual(buildPosMpesa({ ...base, stkStatus: "completed", checkoutRequestId: "ws_1", till: null }).posMpesa, { type: "STK", checkoutRequestId: "ws_1" });
  });

  for (const route of ["shop", "service"] as const) {
    await check(`Till (${route}): the order is paid, with the code and cashier recorded`, async (s) => {
      const code = mpesaCode();
      const order = await assertPaid(s, await sell(s, till(code.toLowerCase(), 1200), { route }), code);
      const meta = order.Payment[0].metadata as any;
      assert.deepEqual([meta.type, meta.amountReceived, meta.cashierName, meta.ownership], ["POS_TILL", 1200, "Asha", "MERCHANT_MANAGED"]);
      assert.equal(await prisma.storeSettlementBalance.count({ where: { companyId: s.store } }), 0);
    });
    await check(`Till (${route}): a used code is refused and names the order`, async (s) => {
      const code = mpesaCode();
      const order = await assertPaid(s, await sell(s, till(code), { route }), code);
      const again = await sell(s, till(code), { route });
      assert.equal(again.status, 409);
      assert.ok(again.json.error.includes(order.trackingNumber!));
      assert.equal((await orders(s)).length, 1);
    });
    await check(`Till (${route}): short payment or a bad code leaves no order`, async (s) => {
      await assertRefused(s, await sell(s, till(undefined, 900), { route }), 400, /paid KES 900/);
      await assertRefused(s, await sell(s, till("HELLO"), { route }), 400, /10-character/);
    });
    await check(`Till (${route}): customers and other stores' staff cannot use it`, async (s) => {
      const other = await makeStore();
      await assertRefused(s, await sell(s, till(), { route, token: null }), 403, /Staff authentication/);
      const r = await sell(s, till(), { route, token: other.token });
      assert.equal(r.status, 403, JSON.stringify(r.json));
      assert.equal((await orders(s)).length, 0);
    });
  }

  await check("Till: a code used by another store is refused without naming its order", async (s) => {
    const other = await makeStore();
    const code = mpesaCode();
    await assertPaid(other, await sell(other, till(code)), code);
    await assertRefused(s, await sell(s, till(code)), 409, /already recorded\.$/);
  });
  await check("Till: one code on four sales at once pays one order", async (s) => {
    const code = mpesaCode();
    await Promise.all([1, 2, 3, 4].map(() => sell(s, till(code))));
    const all = await orders(s);
    assert.equal(all.filter((o) => o.paymentStatus === "COMPLETED").length, 1);
    assert.equal(all.flatMap((o) => o.Payment).length, 1);
  });
  await check("Till (service): an older screen that sends only the code is checked too", async (s) => {
    await assertRefused(s, await sell(s, { transactionReference: "ANYTHING" }, { route: "service" }), 400, /10-character/);
    const code = mpesaCode();
    await assertPaid(s, await sell(s, { transactionReference: code }, { route: "service" }), code);
  });

  const stk = (s: Store, extra: Record<string, any> = {}) =>
    prisma.posMpesaTransaction.create({
      data: { checkoutRequestId: `ws_${id()}`, companyId: s.store, phone: "254700000000", amount: 1000, accountReference: "T", status: "COMPLETED", mpesaReceiptNumber: mpesaCode(), ...extra },
    });
  const prompt = (t: { checkoutRequestId: string }) => ({ posMpesa: { type: "STK", checkoutRequestId: t.checkoutRequestId } });
  await check("Prompt: a confirmed prompt pays the order without a second prompt", async (s) => {
    const t = await stk(s);
    await assertPaid(s, await sell(s, prompt(t)), t.mpesaReceiptNumber!);
    assert.equal((await sell(s, prompt(t))).status, 409);
  });
  await check("Prompt: unconfirmed, short or another store's prompt is refused", async (s) => {
    const other = await makeStore();
    await assertRefused(s, await sell(s, prompt(await stk(s, { status: "PENDING" }))), 409, /not confirmed/);
    await assertRefused(s, await sell(s, prompt(await stk(s, { amount: 10 }))), 400, /paid KES 10/);
    await assertRefused(s, await sell(s, prompt(await stk(other))), 409, /not confirmed/);
  });

  const c2b = (ref: string, amount: number, TransID = mpesaCode()) =>
    processMpesaC2bCallback({ TransID, TransAmount: String(amount), BillRefNumber: ref, MSISDN: "254700000000", BusinessShortCode: "123456" });
  const unpaid = (s: Store, extra: Record<string, any> = {}) =>
    prisma.customerOrder.create({ data: { companyId: s.store, trackingNumber: `TRK-${id()}`, channel: "POS", totalPrice: 1000, totalFinalPrice: 1000, ...extra } as any });
  const statusOf = async (orderId: string) => (await prisma.customerOrder.findUnique({ where: { id: orderId } }))!.paymentStatus;

  await check("Paybill: a full payment with the order number pays the order, once", async (s) => {
    const order = await unpaid(s);
    const code = mpesaCode();
    assert.equal((await c2b(order.trackingNumber!.toLowerCase(), 1000, code)).success, true);
    assert.equal(await statusOf(order.id), "COMPLETED");
    assert.match((await c2b(order.trackingNumber!, 1000, code)).message, /already recorded/);
    assert.equal(await prisma.payment.count({ where: { orderId: order.id } }), 1);
    const byId = await unpaid(s);
    assert.equal((await c2b(byId.id, 1000)).success, true);
  });
  await check("Paybill: a short payment, or one for a paid order, alerts staff and changes nothing", async (s) => {
    const order = await unpaid(s);
    assert.equal((await c2b(order.trackingNumber!, 10)).success, false);
    assert.equal(await statusOf(order.id), "PENDING");
    await c2b(order.trackingNumber!, 1000);
    assert.equal((await c2b(order.trackingNumber!, 1000)).success, false);
    assert.equal(await prisma.payment.count({ where: { orderId: order.id } }), 1);
    assert.equal(notices.filter((n) => n.title === "M-Pesa payment needs attention" && n.companyId === s.store).length, 2);
  });
  await check("Paybill: unknown or missing account numbers are reported, not crashed on", async () => {
    assert.equal((await c2b("NO-SUCH-ORDER", 1000)).success, false);
    assert.equal((await c2b("", 1000)).success, false);
  });
  await check("Paybill: Safaricom's notice for a payment the cashier already typed is ignored", async (s) => {
    const code = mpesaCode();
    const order = await assertPaid(s, await sell(s, till(code)), code);
    assert.match((await c2b(order.trackingNumber!, 1000, code)).message, /already recorded/);
  });

  for (const route of ["shop", "service"] as const) {
    for (const paymentOption of ["cash", "split"]) {
      await check(`Counter (${route}): a ${paymentOption} sale is paid and never adds to the withdrawable balance`, async (s) => {
        const r = await sell(s, { paymentOption }, { route });
        assert.ok(r.status < 300, JSON.stringify(r.json));
        const [order] = await orders(s);
        assert.deepEqual([order.paymentStatus, order.Payment.length, await stock(s)], ["COMPLETED", 1, 49]);
        assert.equal(await prisma.transactionLedger.count({ where: { companyId: s.store } }), 0);
      });
    }
    await check(`Counter (${route}): a cash sale without a staff sign-in leaves no order`, async (s) => {
      await assertRefused(s, await sell(s, { paymentOption: "cash" }, { route, token: null }), 403, /Staff authentication/);
    });
  }
}

run().then(
  () => { console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0); },
  (err) => { console.error(err); process.exit(1); },
);
