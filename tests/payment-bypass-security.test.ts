/**
 * tests/payment-bypass-security.test.ts
 *
 * An unpaid order must not become paid without a verified provider payment:
 *  1. /api/payments/paystack/webhook rejects unsigned and wrongly signed events
 *  2. Releasing Ghuba escrow needs a confirmed payment, and the buyer or platform staff
 *
 * Calls the real route handlers. The database and session are stubbed; nothing is written.
 */
process.env.PAYSTACK_ENVIRONMENT = "test"; // ignore live keys in a local .env
process.env.PAYSTACK_LIVE_SECRET_KEY = "";
process.env.PAYSTACK_SECRET_KEY = "test_only_paystack_secret";
process.env.DATABASE_URL = "mongodb://127.0.0.1:1/unused";

import assert from "node:assert/strict";
import crypto from "crypto";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import * as auth from "../lib/auth";
import * as paymentSync from "../lib/payments/syncPayment";
import { POST as legacyWebhook } from "../app/api/payments/[gateway]/webhook/route";
import { GET as trackOrder, POST as releaseEscrow } from "../app/api/ghuba/orders/track/route";

const ORDER_ID = "64b000000000000000000001";
const BUYER = { id: "64b0000000000000000000aa", email: "buyer@example.com", role: "USER" };

let order: any;
let writes: any[] = [];
let settled: any[] = [];
let sessionUser: any = null;
let changeBeforeWrite: (() => void) | null = null;

const orders = prisma.customerOrder as any;
orders.findFirst = async () => order;
orders.findUnique = async () => order;
orders.update = async (args: any) => (writes.push(args), order);
orders.updateMany = async (args: any) => {
  changeBeforeWrite?.();
  const { paymentStatus, status } = args.where;
  if (order.paymentStatus !== paymentStatus || status.notIn.includes(order.status)) return { count: 0 };
  writes.push(args);
  return { count: 1 };
};
(prisma.company as any).findUnique = async () => null;
(auth as any).getAuthSession = async () => (sessionUser ? { user: sessionUser } : null);
(paymentSync as any).syncAuthoritativePayment = async (args: any) => (settled.push(args), { success: true });

function reset(fields: any = {}, user: any = null) {
  order = {
    id: ORDER_ID, trackingNumber: "TRK-TEST-1", companyId: "64b0000000000000000000cc",
    status: "PENDING", paymentStatus: "PENDING", email: BUYER.email, consumerId: null,
    totalPrice: 1000, totalFinalPrice: 1000, createdAt: new Date(), items: [], ...fields,
  };
  writes = []; settled = []; sessionUser = user; changeBeforeWrite = null;
}

function webhook(signature?: string, gateway = "paystack", amount = 100000) {
  const body = JSON.stringify({ event: "charge.success", data: { id: 1, reference: "TRK-TEST-1", amount } });
  const sign = (secret: string) => crypto.createHmac("sha512", secret).update(body).digest("hex");
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signature === "valid") headers["x-paystack-signature"] = sign(process.env.PAYSTACK_SECRET_KEY!);
  else if (signature) headers["x-paystack-signature"] = sign(signature);
  return legacyWebhook(
    new Request(`http://localhost/api/payments/${gateway}/webhook`, { method: "POST", body, headers }),
    { params: Promise.resolve({ gateway }) },
  );
}

const release = () =>
  releaseEscrow(new NextRequest("http://localhost/api/ghuba/orders/track", {
    method: "POST", body: JSON.stringify({ orderId: ORDER_ID }), headers: { "content-type": "application/json" },
  }));

const track = async () =>
  (await (await trackOrder(new NextRequest("http://localhost/api/ghuba/orders/track?query=TRK-TEST-1"))).json()).order;

let passed = 0;
async function check(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

async function run() {
  await check("Webhook: unsigned event is rejected and writes nothing", async () => {
    reset();
    assert.equal((await webhook()).status, 400);
    assert.deepEqual([writes.length, settled.length], [0, 0]);
  });
  await check("Webhook: wrongly signed event is rejected and writes nothing", async () => {
    reset();
    assert.equal((await webhook("attacker")).status, 400);
    assert.deepEqual([writes.length, settled.length], [0, 0]);
  });
  await check("Webhook: signed event still confirms the order, through the settlement service", async () => {
    reset();
    assert.equal((await webhook("valid")).status, 200);
    assert.equal(settled.length, 1);
    assert.equal(settled[0].orderId, ORDER_ID);
    assert.equal(settled[0].amount, 1000);
  });
  await check("Webhook: other providers are acknowledged without writing; unknown is 404", async () => {
    reset();
    for (const g of ["mpesa", "ghuba", "stripe", "paypal"]) assert.equal((await webhook(undefined, g)).status, 200);
    assert.equal((await webhook(undefined, "nope")).status, 404);
    assert.deepEqual([writes.length, settled.length], [0, 0]);
  });

  await check("Escrow: signed-out caller is rejected", async () => {
    reset({ paymentStatus: "COMPLETED" });
    assert.equal((await release()).status, 401);
    assert.equal(writes.length, 0);
  });
  for (const paymentStatus of ["PENDING", "INITIATED", "PROCESSING", "FAILED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"]) {
    await check(`Escrow: buyer cannot release when payment is ${paymentStatus}`, async () => {
      reset({ paymentStatus }, BUYER);
      assert.equal((await release()).status, 409);
      assert.equal(writes.length, 0);
    });
  }
  for (const status of ["CANCELLED", "REFUNDED", "DISPUTED", "CHARGEBACK", "FAILED"]) {
    await check(`Escrow: paid order that is ${status} cannot be released`, async () => {
      reset({ paymentStatus: "COMPLETED", status }, BUYER);
      assert.equal((await release()).status, 409);
      assert.equal(writes.length, 0);
    });
  }
  await check("Escrow: a store ADMIN and an unrelated user are forbidden", async () => {
    for (const role of ["ADMIN", "USER"]) {
      reset({ paymentStatus: "COMPLETED", status: "PAID" }, { id: "x", email: "other@example.com", role });
      assert.equal((await release()).status, 403);
      assert.equal(writes.length, 0);
    }
  });
  await check("Escrow: platform staff cannot release an unpaid order either", async () => {
    reset({}, { id: "x", email: "staff@example.com", role: "SUPER_ADMIN" });
    assert.equal((await release()).status, 409);
  });
  await check("Escrow: buyer and platform staff can release a paid order; payment status is not written", async () => {
    for (const user of [BUYER, { id: "x", email: "staff@example.com", role: "GHUBA_ADMIN" }]) {
      reset({ paymentStatus: "COMPLETED", status: "PAID" }, user);
      assert.equal((await release()).status, 200);
      assert.deepEqual(writes[0].data, { status: "COMPLETED", deliveryStatus: "Delivered" });
    }
  });
  await check("Escrow: refund landing mid-request wins", async () => {
    reset({ paymentStatus: "COMPLETED", status: "PAID" }, BUYER);
    changeBeforeWrite = () => { order = { ...order, paymentStatus: "REFUNDED" }; };
    assert.equal((await release()).status, 409);
    assert.equal(writes.length, 0);
  });

  await check("Tracking: unpaid order is not shown as held in escrow", async () => {
    reset();
    const o = await track();
    assert.deepEqual([o.paymentStatus, o.escrowStatus], ["PENDING", "NOT_FUNDED"]);
  });
  await check("Tracking: paid orders keep their existing values", async () => {
    reset({ paymentStatus: "COMPLETED", status: "PAID" });
    let o = await track();
    assert.deepEqual([o.paymentStatus, o.escrowStatus], ["ESCROW_HELD", "HELD"]);
    reset({ paymentStatus: "COMPLETED", status: "COMPLETED" });
    o = await track();
    assert.deepEqual([o.paymentStatus, o.escrowStatus], ["COMPLETED", "RELEASED"]);
  });
}

run().then(
  () => { console.log(`\n${passed} passed, 0 failed`); process.exit(0); },
  (err) => { console.error(`\n[FAIL] after ${passed} passed:`, err); process.exit(1); },
);
