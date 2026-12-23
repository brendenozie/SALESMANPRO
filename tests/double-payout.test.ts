/**
 * tests/double-payout.test.ts
 *
 * A store's money can leave once: through an order payout or a withdrawal, never both.
 * Refunded money leaves the store's balance, once per refund.
 * Uses real transactions, so it needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/payout_test?replicaSet=rs0" npm run test:double-payout
 *
 * Add `-- "^Race"` to run only the checks whose name matches.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXT_PUBLIC_BASE_URL = "http://localhost";
process.env.PAYSTACK_ENVIRONMENT = "test";
process.env.PAYSTACK_LIVE_SECRET_KEY = "";
process.env.PAYSTACK_TEST_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY = "test_only_paystack_secret";

import assert from "node:assert/strict";
import { createHmac, randomBytes } from "crypto";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import * as ledger from "../lib/payments/ledgerService";
import { attributeOrderFinancials } from "../lib/payments/attribution";
import { syncAuthoritativePayment } from "../lib/payments/syncPayment";
import { GET as verifyPayment } from "../app/api/payments/verify/route";
import { POST as paystackWebhook } from "../app/api/webhooks/paystack/route";
import { findOverstatedOpenings } from "../scripts/report-opening-balances";
import { approveAndSettleOrder, getGhubaOrderPackages, requestOrderSettlement } from "../lib/orders/ghubaCoordinationService";

(NotificationService as any).publishEvent = async () => null;

const id = () => randomBytes(12).toString("hex");
const ADMIN = id();
const actor = { id: ADMIN, name: "Tester", role: "GHUBA_ADMIN" };

async function makeOrder(store: string, opts: { credit?: boolean; cod?: boolean } = {}) {
  const listing = await prisma.marketplaceListings.create({ data: { companyId: store, name: "Item", subCategory: {} } as any });
  const order = await prisma.customerOrder.create({
    data: {
      companyId: store, channel: "GHUBA", status: "COMPLETED", totalPrice: 1000, totalFinalPrice: 1000,
      paymentStatus: opts.cod ? "PENDING" : "COMPLETED", paymentOption: opts.cod ? "cod" : "mpesa",
      fulfillmentResponsibility: opts.cod ? "GHUBA_MANAGED" : "STORE_MANAGED", trackingNumber: `T-${id()}`,
    } as any,
  });
  await prisma.orderItem.create({
    data: {
      orderId: order.id, marketplaceListingId: listing.id, quantity: 1, price: 1000, totalPrice: 1000,
      fulfillmentStatus: "COMPLETED", settlementStatus: "ELIGIBLE", storeConfirmationStatus: "ACCEPTED",
    } as any,
  });
  if (!opts.cod) {
    const payment = await prisma.payment.create({
      data: {
        orderId: order.id, companyId: store, channel: "GHUBA", provider: "MPESA", amount: 1000, grossAmount: 1000,
        feeAmount: 50, netAmount: 950, status: "COMPLETED", transactionId: `TX-${id()}`,
      } as any,
    });
    if (opts.credit !== false) {
      const full: any = await prisma.customerOrder.findUnique({
        where: { id: order.id }, include: { items: { include: { marketplaceListing: true, product: true } } },
      });
      await ledger.runBalanceTransaction((tx) =>
        ledger.creditStoreSettlementOnPaymentSuccess(tx, { payment, financialSummary: attributeOrderFinancials(full), order: full }));
    }
  }
  return order.id;
}

const balanceOf = async (store: string) => {
  const b = await prisma.storeSettlementBalance.findUnique({ where: { companyId: store } });
  return { earned: b!.lifetimeEarnings, available: b!.availableBalance, reserved: b!.reservedBalance, paid: b!.lifetimeWithdrawn };
};
const approve = (orderId: string, companyId: string, cashReceivedByGhuba = false) =>
  approveAndSettleOrder({ orderId, companyId, adminId: ADMIN, paymentReference: `REF-${id()}`, cashReceivedByGhuba, actor } as any);
const request = (orderId: string, companyId: string) => requestOrderSettlement({ orderId, companyId, requestedById: ADMIN, actor } as any);
const withdraw = (companyId: string, amount: number) =>
  ledger.requestStoreWithdrawal({ companyId, requestedById: ADMIN, amount, payoutMethod: "MPESA_B2C", destinationDetails: { phone: "x" } } as any);
const itemStatus = async (orderId: string) => (await prisma.orderItem.findFirst({ where: { orderId } }))!.settlementStatus;
/** How many of several simultaneous attempts succeeded. */
const race = async (attempts: Array<Promise<unknown>>) =>
  (await Promise.allSettled(attempts)).filter((r) => r.status === "fulfilled").length;

const pay = (orderId: string, extra: Record<string, any> = {}) =>
  syncAuthoritativePayment({ orderId, transactionId: `TX-${id()}`, amount: 1000, provider: "PAYSTACK", status: "COMPLETED", ...extra } as any);
const refund = (orderId: string, amount = 1000, transactionId = `RF-${id()}`) =>
  syncAuthoritativePayment({ orderId, transactionId, amount, provider: "PAYSTACK", status: "REFUNDED" } as any);
const sendWebhook = async (event: string, data: Record<string, any>) => {
  const body = JSON.stringify({ event, data });
  const signature = createHmac("sha512", "test_only_paystack_secret").update(body).digest("hex");
  const res = await paystackWebhook(new Request("http://localhost/api/webhooks/paystack", {
    method: "POST", body, headers: { "x-paystack-signature": signature },
  }));
  assert.equal(res.status, 200, await res.text());
};
const deductions = (companyId: string) =>
  prisma.transactionLedger.count({ where: { companyId, entryType: "REFUND_DEDUCTION" } });

/** Optional name pattern, so groups can run side by side on separate databases. */
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0, failed = 0;
async function check(name: string, fn: (store: string) => Promise<void>) {
  if (only && !only.test(name)) return;
  try {
    const store = id();
    await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: store }, name: "Store", slug: store, contactEmail: "store@example.com" }] });
    await fn(store);
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${String(e.message).split("\n")[0]}`);
  }
}

async function run() {
  await prisma.$runCommandRaw({ insert: "User", documents: [{ _id: { $oid: ADMIN }, name: "Tester", email: `${ADMIN}@example.com` }] });
  await check("Order payout empties the balance, so the money cannot also be withdrawn", async (store) => {
    const order = await makeOrder(store);
    await request(order, store);
    await approve(order, store);
    assert.deepEqual(await balanceOf(store), { earned: 950, available: 0, reserved: 0, paid: 950 });
    await assert.rejects(withdraw(store, 950), /Insufficient/);
    const [last] = await prisma.transactionLedger.findMany({ where: { companyId: store }, orderBy: { createdAt: "desc" }, take: 1 });
    assert.deepEqual([last.entryType, last.amount, last.balanceAfter], ["WITHDRAWAL_RELEASE", -950, 0]);
  });
  await check("Withdrawn first: request and approval are refused and nothing is settled", async (store) => {
    const order = await makeOrder(store);
    await withdraw(store, 950);
    await assert.rejects(request(order, store), /already been withdrawn/);
    await assert.rejects(approve(order, store), /already been withdrawn/);
    assert.equal(await itemStatus(order), "ELIGIBLE");
    assert.deepEqual(await balanceOf(store), { earned: 950, available: 0, reserved: 950, paid: 0 });
  });
  await check("Staff and sellers see that a payout is no longer covered before sending money", async (store) => {
    const order = await makeOrder(store);
    let [pkg] = (await getGhubaOrderPackages({ companyId: store })).packages;
    assert.equal(pkg.payout.state, "READY");
    await withdraw(store, 950);
    [pkg] = (await getGhubaOrderPackages({ companyId: store })).packages;
    assert.equal(pkg.orderId, order);
    assert.match(pkg.payout.reason || "", /already been withdrawn/);
  });
  await check("Rejecting the withdrawal makes the order payable again", async (store) => {
    const order = await makeOrder(store);
    const { withdrawal } = await withdraw(store, 950);
    await ledger.rejectWithdrawalRequest(withdrawal.id, ADMIN, "test");
    await approve(order, store);
    assert.deepEqual(await balanceOf(store), { earned: 950, available: 0, reserved: 0, paid: 950 });
  });
  await check("Payout of one order leaves the other order's money available", async (store) => {
    const first = await makeOrder(store);
    await makeOrder(store);
    await approve(first, store);
    assert.equal((await balanceOf(store)).available, 950);
  });
  await check("Money already counted in the opening balance is debited, not credited again", async (store) => {
    const order = await makeOrder(store, { credit: false });
    await ledger.getOrCreateStoreSettlementBalance(store);
    assert.equal((await balanceOf(store)).available, 950);
    await approve(order, store);
    assert.deepEqual(await balanceOf(store), { earned: 950, available: 0, reserved: 0, paid: 950 });
  });
  await check("Payment never credited to the balance can be paid once, and leaves nothing to withdraw", async (store) => {
    await ledger.getOrCreateStoreSettlementBalance(store);
    const order = await makeOrder(store, { credit: false });
    await approve(order, store);
    assert.deepEqual(await balanceOf(store), { earned: 950, available: 0, reserved: 0, paid: 950 });
  });
  await check("Cash collected by Ghuba can be paid once, and leaves nothing to withdraw", async (store) => {
    const order = await makeOrder(store, { cod: true });
    await approve(order, store, true);
    await assert.rejects(approve(order, store, true), /already been settled/);
    assert.deepEqual(await balanceOf(store), { earned: 950, available: 0, reserved: 0, paid: 950 });
  });

  await check("Refund: a full refund empties the balance, so it cannot be withdrawn or paid out", async (store) => {
    const order = await makeOrder(store);
    await refund(order);
    assert.deepEqual(await balanceOf(store), { earned: 0, available: 0, reserved: 0, paid: 0 });
    await assert.rejects(withdraw(store, 950), /Insufficient/);
    await assert.rejects(approve(order, store), /refunded/);
  });
  await check("Refund: the same refund reported twice is deducted once", async (store) => {
    const order = await makeOrder(store);
    await makeOrder(store);
    await refund(order, 1000, "RF-" + store);
    await refund(order, 1000, "RF-" + store);
    assert.equal((await balanceOf(store)).available, 950);
    assert.equal(await deductions(store), 1);
  });
  await check("Refund: partial refunds deduct their share and add up to the full amount", async (store) => {
    const order = await makeOrder(store);
    await refund(order, 250);
    assert.equal((await balanceOf(store)).available, 712.5);
    await refund(order, 250);
    assert.equal((await balanceOf(store)).available, 475);
    await refund(order, 500);
    assert.deepEqual(await balanceOf(store), { earned: 0, available: 0, reserved: 0, paid: 0 });
  });
  await check("Refund: after the store was paid, it owes the money and its next sale covers it", async (store) => {
    const order = await makeOrder(store);
    await approve(order, store);
    await refund(order);
    assert.deepEqual(await balanceOf(store), { earned: 0, available: -950, reserved: 0, paid: 950 });
    await assert.rejects(withdraw(store, 100), /Insufficient/);
    const next = await makeOrder(store);
    assert.equal((await balanceOf(store)).available, 0);
    await assert.rejects(approve(next, store), /already been withdrawn|does not cover/);
  });
  await check("Refund: a pending withdrawal of refunded money cannot be approved, only rejected", async (store) => {
    const order = await makeOrder(store);
    const { withdrawal } = await withdraw(store, 950);
    await refund(order);
    await assert.rejects(ledger.approveWithdrawalRequest(withdrawal.id, ADMIN), /owes Ghuba KES 950/);
    await ledger.rejectWithdrawalRequest(withdrawal.id, ADMIN, "refunded");
    assert.deepEqual(await balanceOf(store), { earned: 0, available: 0, reserved: 0, paid: 0 });
  });
  await check("Refund: money paid into the store's own account does not touch the balance", async (store) => {
    await makeOrder(store);
    const own = await makeOrder(store, { cod: true });
    await pay(own, { metadata: { ownership: "MERCHANT_MANAGED" } });
    await refund(own);
    assert.equal((await balanceOf(store)).available, 950);
  });
  await check("Refund: opening balance leaves out money refunded before it was calculated", async (store) => {
    const refunded = await makeOrder(store, { credit: false });
    await makeOrder(store, { credit: false });
    await prisma.payment.create({
      data: { orderId: refunded, companyId: store, channel: "GHUBA", amount: 1000, grossAmount: 1000, status: "REFUNDED", transactionId: `RF-${id()}` } as any,
    });
    assert.equal((await ledger.getOrCreateStoreSettlementBalance(store)).availableBalance, 950);
  });
  await check("Refund: money counted in the opening balance is deducted when refunded later", async (store) => {
    const order = await makeOrder(store, { credit: false });
    await ledger.getOrCreateStoreSettlementBalance(store);
    await refund(order, 500);
    assert.equal((await balanceOf(store)).available, 475);
  });
  await check("Refund: a website sale that was never in the opening balance is not deducted", async (store) => {
    await makeOrder(store, { credit: false });
    const direct = await prisma.customerOrder.create({ data: { companyId: store, channel: "WEBSITE", totalPrice: 1000, totalFinalPrice: 1000 } as any });
    await pay(direct.id);
    await ledger.getOrCreateStoreSettlementBalance(store);
    await refund(direct.id);
    assert.equal((await balanceOf(store)).available, 950);
  });
  await check("Refund: a two-store order is deducted from each store by its share", async (store) => {
    const other = id();
    await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: other }, name: "Other", slug: other, contactEmail: "o@example.com" }] });
    const order = await makeOrder(store, { cod: true });
    const listing = await prisma.marketplaceListings.create({ data: { companyId: other, name: "Item", subCategory: {} } as any });
    await prisma.orderItem.create({ data: { orderId: order, marketplaceListingId: listing.id, quantity: 1, price: 3000, totalPrice: 3000 } as any });
    await pay(order, { amount: 4000 });
    assert.deepEqual([(await balanceOf(store)).available, (await balanceOf(other)).available], [950, 2850]);
    await refund(order, 2000);
    assert.deepEqual([(await balanceOf(store)).available, (await balanceOf(other)).available], [475, 1425]);
  });
  await check("Refund: reported before its payment, it is still deducted", async (store) => {
    const order = await makeOrder(store, { cod: true });
    await refund(order, 500);
    await pay(order);
    assert.equal((await balanceOf(store)).available, 475);
  });
  await check("Refund: signed Paystack events find the order and count each partial refund once", async (store) => {
    const order = await makeOrder(store, { cod: true });
    const reference = `CHK-${id()}`; // differs from the tracking number
    await sendWebhook("charge.success", { id: Date.now(), reference, amount: 100000, currency: "KES", metadata: { orderId: order } });
    assert.equal((await balanceOf(store)).available, 950);
    const first = { transaction_reference: reference, refund_reference: `A${store}`, amount: "25000", currency: "KES" };
    await sendWebhook("refund.processed", first);
    await sendWebhook("refund.processed", first);
    await sendWebhook("refund.processed", { ...first, refund_reference: `B${store}` });
    assert.equal((await balanceOf(store)).available, 475);
    assert.equal(await deductions(store), 2);
  });

  await check("Partial: order and access are kept until the whole payment is refunded", async (store) => {
    const order = await makeOrder(store);
    const keys = { companyId: store, orderId: order };
    await prisma.courseEnrollment.create({ data: { ...keys, courseId: id() } as any });
    await prisma.downloadEntitlement.create({ data: { ...keys, assetId: id(), listingId: id(), customerEmail: "c@example.com" } as any });
    await prisma.customerPackage.create({
      data: { ...keys, storePackageId: id(), packageType: "PREPAID_PACK", packageName: "P", voucherCode: id(), idempotencyKey: id(), totalPaid: 1000, status: "ACTIVE", packageSnapshot: {} } as any,
    });
    const state = async () => {
      const o = await prisma.customerOrder.findUnique({ where: { id: order } });
      return [
        o!.status, o!.paymentStatus, o!.transactionId,
        (await prisma.courseEnrollment.findFirst({ where: keys }))!.status,
        (await prisma.downloadEntitlement.findFirst({ where: keys }))!.status,
        (await prisma.customerPackage.findFirst({ where: keys }))!.status,
      ];
    };
    const before = await state();
    await refund(order, 250);
    await new Promise((r) => setTimeout(r, 1500)); // revocation runs after the call returns
    assert.deepEqual(await state(), before);
    await refund(order, 750);
    for (let i = 0; i < 40 && (await state())[5] === before[5]; i++) await new Promise((r) => setTimeout(r, 250));
    const after = await state();
    assert.deepEqual([after[1], after[3], after[4], after[5]], ["REFUNDED", "DROPPED", "REVOKED", "REFUNDED"]);
  });
  await check("Partial: the order payout is reduced by the refunded share", async (store) => {
    const order = await makeOrder(store);
    await makeOrder(store); // money of another order must not make up the difference
    await refund(order, 500);
    const pkg = (await getGhubaOrderPackages({ companyId: store })).packages.find((p) => p.orderId === order)!;
    assert.deepEqual([pkg.payout.state, pkg.expectedSettlementAmount], ["READY", 475]);
    assert.match(pkg.payout.reason || "", /500 of this payment was refunded/);
    assert.equal(((await request(order, store)) as any).netPayable, 475);
    assert.equal(((await approve(order, store)) as any).netSettlement, 475);
    assert.deepEqual(await balanceOf(store), { earned: 1425, available: 950, reserved: 0, paid: 475 });
    await refund(order, 500);
    assert.deepEqual(await balanceOf(store), { earned: 950, available: 475, reserved: 0, paid: 475 });
  });
  await check("Partial: a payment never credited pays out the reduced amount and later refunds stay right", async (store) => {
    await ledger.getOrCreateStoreSettlementBalance(store);
    const order = await makeOrder(store, { credit: false });
    await refund(order, 500);
    await approve(order, store);
    assert.deepEqual(await balanceOf(store), { earned: 475, available: 0, reserved: 0, paid: 475 });
    await refund(order, 250);
    assert.deepEqual(await balanceOf(store), { earned: 237.5, available: -237.5, reserved: 0, paid: 475 });
  });
  await check("Partial: the second store's opening balance keeps only its unrefunded share", async (store) => {
    const main = id();
    await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: main }, name: "Main", slug: main, contactEmail: "m@example.com" }] });
    const order = await makeOrder(main, { credit: false });
    const listing = await prisma.marketplaceListings.create({ data: { companyId: store, name: "Item", subCategory: {} } as any });
    await prisma.orderItem.create({ data: { orderId: order, marketplaceListingId: listing.id, quantity: 1, price: 1000, totalPrice: 1000 } as any });
    await prisma.payment.updateMany({ where: { orderId: order }, data: { amount: 2000, grossAmount: 2000, netAmount: 1900 } });
    await refund(order, 1000);
    assert.equal((await ledger.getOrCreateStoreSettlementBalance(store)).availableBalance, 475);
    await refund(order, 1000);
    assert.equal((await balanceOf(store)).available, 0);
  });

  // Opening: what a store without a balance record starts with.
  const openingOf = async (store: string) => (await ledger.getOrCreateStoreSettlementBalance(store)).availableBalance;
  const addStore = async () => {
    const other = id();
    await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: other }, name: "Other", slug: other, contactEmail: "o@example.com" }] });
    return other;
  };
  const addItem = async (orderId: string, companyId: string, price: number) => {
    const listing = await prisma.marketplaceListings.create({ data: { companyId, name: "Item", subCategory: {} } as any });
    await prisma.orderItem.create({ data: { orderId, marketplaceListingId: listing.id, quantity: 1, price, totalPrice: price } as any });
  };
  /** A website order with a listed item, which payment records as a Ghuba sale. */
  const websiteOrder = async (store: string) => {
    const order = await makeOrder(store, { cod: true });
    await prisma.customerOrder.update({ where: { id: order }, data: { channel: "WEBSITE", paymentOption: "paystack" } });
    return order;
  };
  /** An order holding items of both stores, paid but not credited to either. */
  const sharedOrder = async (main: string, other: string, payment: Record<string, any> = {}) => {
    const order = await makeOrder(main, { credit: false });
    await addItem(order, other, 1000);
    await prisma.payment.updateMany({ where: { orderId: order }, data: { amount: 2000, grossAmount: 2000, feeAmount: 100, netAmount: 1900, ...payment } });
    return order;
  };
  const OWN = { metadata: { ownership: "MERCHANT_MANAGED" } };

  await check("Opening: money paid into the store's own account is left out", async (store) => {
    const order = await websiteOrder(store);
    await pay(order, OWN);
    assert.equal((await prisma.payment.findFirst({ where: { orderId: order } }))!.channel, "GHUBA");
    assert.equal(await openingOf(store), 0);
    await assert.rejects(withdraw(store, 950), /Insufficient/);
  });
  await check("Opening: only the payments the platform holds are counted", async (store) => {
    await pay(await websiteOrder(store), OWN);
    await pay(await websiteOrder(store), { metadata: { credentialSource: "MERCHANT_CONFIGURED" } });
    for (const data of [{ transactionId: `CASH-${id()}` }, { provider: "COD" as const }]) {
      await prisma.payment.updateMany({ where: { orderId: await makeOrder(store, { credit: false }) }, data });
    }
    const held = await makeOrder(store, { credit: false });
    assert.equal(await openingOf(store), 950);
    await approve(held, store);
    assert.deepEqual(await balanceOf(store), { earned: 950, available: 0, reserved: 0, paid: 950 });
  });
  await check("Opening: each store of a shared order gets only its own share", async (store) => {
    const other = await addStore();
    await sharedOrder(store, other);
    assert.deepEqual([await openingOf(store), await openingOf(other)], [950, 950]);
  });
  await check("Opening: a shared order paid into the main store's own account opens nothing", async (store) => {
    const other = await addStore();
    await sharedOrder(store, other, OWN);
    assert.deepEqual([await openingOf(store), await openingOf(other)], [0, 0]);
  });
  await check("Opening: an order marked paid without a payment opens nothing for a second store", async (store) => {
    const other = await addStore();
    const order = await sharedOrder(store, other);
    await prisma.payment.deleteMany({ where: { orderId: order } });
    assert.equal(await openingOf(other), 0);
  });
  await check("Opening: refunding the store's own account deducts nothing, before or after opening", async (store) => {
    const early = await websiteOrder(store), late = await websiteOrder(store);
    await pay(early, OWN);
    await pay(late, OWN);
    await refund(early);
    await makeOrder(store, { credit: false });
    assert.equal(await openingOf(store), 950);
    await refund(late);
    assert.equal((await balanceOf(store)).available, 950);
    assert.equal(await deductions(store), 0);
  });
  await check("Opening: refunds of a shared order leave each store its unrefunded share", async (store) => {
    const other = await addStore();
    const order = await sharedOrder(store, other);
    await refund(order, 1000);
    assert.deepEqual([await openingOf(store), await openingOf(other)], [475, 475]);
    await refund(order, 1000);
    assert.deepEqual([(await balanceOf(store)).available, (await balanceOf(other)).available], [0, 0]);
  });
  await check("Opening: a returned item with a recorded refund is deducted once", async (store) => {
    const order = await makeOrder(store, { credit: false });
    const item = (await prisma.orderItem.findFirst({ where: { orderId: order } }))!;
    await prisma.return.create({ data: { orderItemId: item.id, inventoryId: id(), returnedById: ADMIN, quantity: 1, status: "APPROVED", refundAmount: 500 } as any });
    await refund(order, 500);
    assert.equal(await openingOf(store), 475);
  });
  await check("Opening: an order marked refunded without a refund record is left out", async (store) => {
    const order = await makeOrder(store, { credit: false });
    await prisma.customerOrder.update({ where: { id: order }, data: { paymentStatus: "REFUNDED" } });
    assert.equal(await openingOf(store), 0);
  });
  await check("Opening: an underpaid or twice-paid order counts what was received, once", async (store) => {
    const underpaid = await makeOrder(store, { credit: false });
    await prisma.payment.updateMany({ where: { orderId: underpaid }, data: { amount: 400, grossAmount: 400, netAmount: 350 } });
    const twice = await makeOrder(store, { credit: false });
    await prisma.payment.create({
      data: { orderId: twice, companyId: store, channel: "GHUBA", amount: 1000, grossAmount: 1000, status: "COMPLETED", transactionId: `TX-${id()}` } as any,
    });
    assert.equal(await openingOf(store), 380 + 950);
  });
  await check("Opening: requested four times at once, it is recorded once", async (store) => {
    await makeOrder(store, { credit: false });
    assert.equal(await race([1, 2, 3, 4].map(() => openingOf(store))), 4);
    assert.equal((await balanceOf(store)).available, 950);
    assert.equal(await prisma.transactionLedger.count({ where: { companyId: store } }), 1);
  });
  await check("Opening: older balances are unchanged, their refunds still deduct, and the report lists them", async (store) => {
    const other = await addStore();
    const own = await websiteOrder(store);
    await pay(own, OWN);
    const refunded = await websiteOrder(store);
    await pay(refunded, OWN);
    await makeOrder(store, { credit: false });
    await sharedOrder(store, other);
    await sharedOrder(store, other, OWN);
    // As opened before openings listed their payments: 950 x 3 for own orders, 1900 x 2 for shared ones.
    for (const [companyId, amount] of [[store, 6650], [other, 1900]] as const) {
      await prisma.storeSettlementBalance.create({ data: { companyId, lifetimeEarnings: amount, availableBalance: amount } });
      await ledger.recordLedgerEntry({
        companyId, entryType: "COLLECTION_CUSTOMER", amount, balanceAfter: amount, reference: `BOOTSTRAP-${companyId.slice(-6)}`, description: "old",
      });
    }
    assert.equal(await openingOf(store), 6650);
    await refund(refunded);
    assert.equal((await balanceOf(store)).available, 5700);

    const fresh = await addStore();
    await makeOrder(fresh, { credit: false });
    await openingOf(fresh);
    const entries = () => prisma.transactionLedger.count({ where: { companyId: { in: [store, other, fresh] } } });
    const before = await entries();
    const rows = await findOverstatedOpenings();
    assert.equal(await entries(), before);
    const row = (companyId: string) => rows.find((r) => r.companyId === companyId);
    assert.deepEqual([row(store)?.notHeld, row(store)?.otherStoresShare, row(store)?.availableNow], [950 + 1900, 950, 5700]);
    assert.deepEqual([row(other)?.notHeld, row(other)?.otherStoresShare], [950, 0]);
    assert.equal(row(fresh), undefined);
  });

  const orderAndCourse = async (orderId: string) => {
    const o = await prisma.customerOrder.findUnique({ where: { id: orderId } });
    const enrollment = await prisma.courseEnrollment.findFirst({ where: { orderId } });
    return [o!.status, o!.paymentStatus, enrollment?.status];
  };
  /** A paid, then fully refunded, order whose course access was revoked. */
  const refundedOrder = async (store: string, charge: Record<string, any>) => {
    const order = await makeOrder(store, { cod: true });
    await prisma.courseEnrollment.create({ data: { companyId: store, orderId: order, courseId: id() } as any });
    await sendWebhook("charge.success", { ...charge, metadata: { orderId: order } });
    await sendWebhook("refund.processed", { transaction_reference: charge.reference, refund_reference: id(), amount: charge.amount, currency: "KES" });
    for (let i = 0; i < 40 && (await orderAndCourse(order))[2] !== "DROPPED"; i++) await new Promise((r) => setTimeout(r, 250));
    assert.deepEqual((await orderAndCourse(order)).slice(1), ["REFUNDED", "DROPPED"]);
    return order;
  };
  const newCharge = () => ({ id: Date.now() + Math.floor(Math.random() * 1e6), reference: `CHK-${id()}`, amount: 100000, currency: "KES" });

  await check("Resent: a Paystack confirmation after a full refund changes nothing", async (store) => {
    const charge = newCharge();
    const order = await refundedOrder(store, charge);
    const before = await orderAndCourse(order);
    await sendWebhook("charge.success", { ...charge, metadata: { orderId: order } });
    await new Promise((r) => setTimeout(r, 1500)); // access is granted after the call returns
    assert.deepEqual(await orderAndCourse(order), before);
    assert.deepEqual(await balanceOf(store), { earned: 0, available: 0, reserved: 0, paid: 0 });
    await assert.rejects(approve(order, store), /refunded/);
  });
  await check("Resent: reopening the payment link after a full refund changes nothing", async (store) => {
    const charge = newCharge();
    const order = await refundedOrder(store, charge);
    await prisma.customerOrder.update({ where: { id: order }, data: { trackingNumber: charge.reference } });
    const before = await orderAndCourse(order);
    const realFetch = globalThis.fetch;
    try {
      for (const status of ["success", "reversed"]) {
        globalThis.fetch = (async () => Response.json({ status: true, data: { ...charge, status, customer: {} } })) as any;
        const res = await verifyPayment(new NextRequest(`http://localhost/api/payments/verify?provider=paystack&reference=${charge.reference}`) as any);
        assert.match(res.headers.get("location") || "", /reference|trackingNumber|success/, `route failed: ${res.status}`);
        assert.ok(res.status < 400);
        assert.deepEqual(await orderAndCourse(order), before);
      }
    } finally {
      globalThis.fetch = realFetch;
    }
    const body = JSON.stringify({ event: "charge.success", data: { ...charge, metadata: { orderId: order } } });
    const signature = createHmac("sha512", "test_only_paystack_secret").update(body).digest("hex");
    const { POST } = await import("../app/api/webhooks/paystack/order/route");
    const res = await POST(new Request("http://localhost/x", { method: "POST", body, headers: { "x-paystack-signature": signature } }));
    assert.equal(res.status, 200);
    assert.deepEqual(await orderAndCourse(order), before);
  });
  await check("Resent: a full refund reported before its payment keeps the order refunded", async (store) => {
    const order = await makeOrder(store, { cod: true });
    await syncAuthoritativePayment({ orderId: order, transactionId: "RF-" + store, internalReference: "C-" + store, amount: 1000, provider: "PAYSTACK", status: "REFUNDED" } as any);
    await pay(order, { internalReference: "C-" + store });
    assert.equal((await orderAndCourse(order))[1], "REFUNDED");
    assert.equal((await balanceOf(store)).available, 0);
  });
  await check("Resent: a new payment for a refunded order counts, and resends of either change nothing", async (store) => {
    const old = newCharge(), fresh = newCharge();
    const order = await refundedOrder(store, old);
    await sendWebhook("charge.success", { ...fresh, metadata: { orderId: order } });
    for (const resend of [null, old, fresh]) {
      if (resend) await sendWebhook("charge.success", { ...resend, metadata: { orderId: order } });
      assert.equal((await orderAndCourse(order))[1], "COMPLETED");
      assert.equal((await balanceOf(store)).available, 950);
    }
  });
  await check("Resent: a confirmation after a partial refund keeps the order paid", async (store) => {
    const order = await makeOrder(store, { cod: true });
    await pay(order, { transactionId: "TX-" + store });
    await refund(order, 500);
    await pay(order, { transactionId: "TX-" + store });
    assert.equal((await orderAndCourse(order))[1], "COMPLETED");
    assert.equal((await balanceOf(store)).available, 475);
  });

  for (let round = 1; round <= 5; round++) {
    await check(`Race ${round}: two half refunds at once make a full refund`, async (store) => {
      const order = await makeOrder(store);
      assert.equal(await race([refund(order, 500), refund(order, 500)]), 2);
      assert.equal((await prisma.customerOrder.findUnique({ where: { id: order } }))!.paymentStatus, "REFUNDED");
      assert.equal((await balanceOf(store)).available, 0);
    });
    await check(`Race ${round}: one refund reported four times at once is deducted once`, async (store) => {
      const order = await makeOrder(store);
      await makeOrder(store);
      assert.ok((await race([1, 2, 3, 4].map(() => refund(order, 1000, "RF-" + store)))) >= 1);
      assert.equal((await balanceOf(store)).available, 950);
    });
    await check(`Race ${round}: two partial refunds at once are both deducted`, async (store) => {
      const order = await makeOrder(store);
      assert.equal(await race([refund(order, 250), refund(order, 250)]), 2);
      assert.equal((await balanceOf(store)).available, 475);
    });
    await check(`Race ${round}: refund against withdrawal never leaves more than is owed`, async (store) => {
      const order = await makeOrder(store);
      const [refunded] = await Promise.allSettled([refund(order), withdraw(store, 950)]);
      assert.equal(refunded.status, "fulfilled", String((refunded as any).reason?.message).slice(-200));
      const b = await balanceOf(store);
      assert.equal(b.available + b.reserved, 0);
      assert.equal(b.earned, 0);
    });
    await check(`Race ${round}: payout against withdrawal, only one succeeds`, async (store) => {
      const order = await makeOrder(store);
      assert.equal(await race([approve(order, store), withdraw(store, 950)]), 1);
      const b = await balanceOf(store);
      assert.deepEqual([b.available, b.reserved + b.paid], [0, 950]);
    });
    await check(`Race ${round}: four approvals of one order, paid once`, async (store) => {
      const order = await makeOrder(store);
      await makeOrder(store); // enough balance for a second payout, so only the settled check stops it
      assert.equal(await race([1, 2, 3, 4].map(() => approve(order, store))), 1);
      assert.deepEqual(await balanceOf(store), { earned: 1900, available: 950, reserved: 0, paid: 950 });
    });
    await check(`Race ${round}: four withdrawals of the full balance, only one succeeds`, async (store) => {
      await makeOrder(store);
      assert.equal(await race([1, 2, 3, 4].map(() => withdraw(store, 950))), 1);
      assert.deepEqual(await balanceOf(store), { earned: 950, available: 0, reserved: 950, paid: 0 });
    });
    await check(`Race ${round}: a withdrawal executed twice and rejected at once has one outcome`, async (store) => {
      await makeOrder(store);
      const { withdrawal } = await withdraw(store, 950);
      await ledger.approveWithdrawalRequest(withdrawal.id, ADMIN);
      const execute = () => ledger.executeWithdrawalPayout(withdrawal.id, ADMIN, { providerReference: "R" });
      assert.equal(await race([execute(), execute(), ledger.rejectWithdrawalRequest(withdrawal.id, ADMIN, "test")]), 1);
      const b = await balanceOf(store);
      assert.equal(b.reserved, 0);
      assert.equal(b.available + b.paid, 950);
    });
  }
}

run().then(
  () => { console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0); },
  (err) => { console.error(err); process.exit(1); },
);
