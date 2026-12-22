/**
 * tests/payout-eligibility.test.ts
 *
 * Ghuba may pay a store only from money Ghuba received for the order.
 * Runs the real settlement service against a stubbed database; nothing is written.
 */
process.env.DATABASE_URL = "mongodb://127.0.0.1:1/unused";

import assert from "node:assert/strict";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { PayoutBlockedError, getPayoutState } from "../lib/orders/payoutEligibility";
import { approveAndSettleOrder, requestOrderSettlement } from "../lib/orders/ghubaCoordinationService";

const STORE = "64b0000000000000000000cc";
let order: any;
let writes: string[] = [];
let ledger: any[] = [];
let audits: any[] = [];

const record = (name: string) => async () => (writes.push(name), { count: 1 });
const db = prisma as any;
db.customerOrder.findUnique = async (args: any) => {
  // A query that forgets to load payments must not look like an unpaid order.
  if (args.include) assert.ok(args.include.Payment, "settlement query must load Payment");
  return order;
};
db.customerOrder.update = async ({ data }: any) => {
  if (data.orderAudits) audits = data.orderAudits;
  writes.push("order");
  return order;
};
db.orderItem.updateMany = record("items");
db.orderItem.findMany = async () => order.items;
db.storeSettlementBalance.findUnique = async () => ({ companyId: STORE, lifetimeWithdrawn: 0, availableBalance: 0 });
db.storeSettlementBalance.findMany = async () => [{ companyId: STORE, availableBalance: 950 }];
db.storeSettlementBalance.update = async () => (writes.push("balance"), { availableBalance: 950 });
db.payment.findMany = async () => []; // no refunds here
db.storeSettlementBalance.updateMany = record("balance");
// Balance rules are covered by tests/double-payout.test.ts; here every payment counts as credited.
db.transactionLedger.findMany = async ({ where }: any) =>
  (where.paymentId?.in || []).map((paymentId: string) => ({ companyId: STORE, paymentId }));
db.transactionLedger.create = async ({ data }: any) => (writes.push("ledger"), ledger.push(data), data);
db.$transaction = async (fn: any) => fn(db);
(NotificationService as any).publishEvent = async () => null;

const pay = (fields: any = {}) => ({ id: "p1", status: "COMPLETED", provider: "MPESA", transactionId: "QHD1", metadata: null, ...fields });
const make = (fields: any = {}) => {
  writes = []; ledger = []; audits = [];
  order = {
    id: "64b000000000000000000001", trackingNumber: "TRK-1", companyId: STORE, channel: "GHUBA",
    status: "COMPLETED", paymentStatus: "PENDING", paymentOption: "mpesa", paymentMethod: null,
    fulfillmentResponsibility: "STORE_MANAGED", totalPrice: 1000, totalFinalPrice: 1000, Payment: [],
    items: [{ id: "i1", quantity: 1, price: 1000, totalPrice: 1000, settlementStatus: "ELIGIBLE", fulfillmentStatus: "COMPLETED",
      marketplaceListingId: "l1", marketplaceListing: { id: "l1", companyId: STORE, CommissionRate: null }, product: null }],
    ...fields,
  };
};
const actor = { id: "a1", name: "Tester", role: "GHUBA_ADMIN" };
const request = () => requestOrderSettlement({ orderId: order.id, companyId: STORE, requestedById: "u1", actor });
const approve = (cashReceivedByGhuba?: boolean) =>
  approveAndSettleOrder({ orderId: order.id, companyId: STORE, adminId: "a1", paymentReference: "REF1", cashReceivedByGhuba, actor });

let passed = 0;
async function check(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log(`[PASS] ${name}`);
}
async function blocked(fn: () => Promise<unknown>, reason: RegExp) {
  await assert.rejects(fn, (e: any) => e instanceof PayoutBlockedError && e.status === 409 && reason.test(e.message));
  assert.deepEqual(writes, [], "a refused payout must not write anything");
}

const PAID = { paymentStatus: "COMPLETED", Payment: [pay()] };
const cases: Array<[string, any, RegExp]> = [
  ["delivered but never paid", {}, /No completed payment/],
  ["marked paid without a payment record", { paymentStatus: "COMPLETED" }, /No completed payment/],
  ["payment failed", { paymentStatus: "FAILED", Payment: [pay({ status: "FAILED" })] }, /No completed payment/],
  ["refunded", { paymentStatus: "REFUNDED", Payment: [pay()] }, /refunded/],
  ["partially refunded", { paymentStatus: "PARTIALLY_REFUNDED", Payment: [pay()] }, /refunded/],
  ["paid but cancelled", { ...PAID, status: "CANCELLED" }, /cancelled/],
  ["paid but disputed", { ...PAID, status: "DISPUTED" }, /disputed/],
  ["COD collected by the store", { paymentOption: "cod" }, /collected this payment in cash/],
  ["COD with no responsibility set", { paymentOption: "cod", fulfillmentResponsibility: null }, /collected this payment in cash/],
  ["counter cash", { paymentStatus: "COMPLETED", paymentOption: "cash", Payment: [pay({ provider: "CASH", transactionId: "CASH-1" })] }, /in cash/],
  // SPLIT is stored with provider MPESA by syncPayment, so only the CASH- reference identifies it.
  ["split tender", { paymentStatus: "COMPLETED", paymentOption: "split", Payment: [pay({ transactionId: "CASH-1" })] }, /in cash/],
  ["store's own gateway", { paymentStatus: "COMPLETED", Payment: [pay({ metadata: { ownership: "MERCHANT_MANAGED" } })] }, /store's own account/],
];

async function run() {
  for (const [name, fields, reason] of cases) {
    await check(`Blocked for both request and approval: ${name}`, async () => {
      make(fields); await blocked(request, reason);
      make(fields); await blocked(() => approve(true), reason);
    });
  }
  await check("Paid online: request and approval succeed", async () => {
    make(PAID);
    assert.equal((await request()).netPayable, 950);
    make(PAID);
    assert.equal((await approve()).netSettlement, 950);
    assert.equal(ledger.length, 1);
    assert.equal("cashReceivedConfirmedBy" in ledger[0].metadata, false);
  });
  await check("COD order later paid online: approval succeeds", async () => {
    make({ ...PAID, paymentOption: "cod" });
    assert.equal((await approve()).success, true);
  });
  const ghubaCod = { paymentOption: "cod", fulfillmentResponsibility: "GHUBA_MANAGED" };
  await check("Ghuba-delivered COD: store may request; approval needs the cash confirmation", async () => {
    make(ghubaCod); assert.equal((await request()).success, true);
    make(ghubaCod); await blocked(() => approve(), /confirm that Ghuba received the cash/);
  });
  await check("Ghuba-delivered COD: confirmation is recorded in the ledger and audit trail", async () => {
    make(ghubaCod);
    assert.equal((await approve(true)).success, true);
    assert.ok(ledger.every((entry) => entry.metadata.cashReceivedConfirmedBy === "a1"));
    assert.match(audits.at(-1).description, /confirmed that Ghuba received/);
  });
  await check("Ghuba-delivered but online and unpaid: the cash confirmation does not unlock it", async () => {
    make({ fulfillmentResponsibility: "GHUBA_MANAGED" });
    assert.equal(getPayoutState(order).state, "BLOCKED");
    await blocked(() => approve(true), /No completed payment/);
  });
}

run().then(
  () => { console.log(`\n${passed} passed, 0 failed`); process.exit(0); },
  (err) => { console.error(`\n[FAIL] after ${passed} passed:`, err); process.exit(1); },
);
