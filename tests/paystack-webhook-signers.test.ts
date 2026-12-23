/**
 * tests/paystack-webhook-signers.test.ts
 *
 * What a Paystack event may settle depends on whose account signed it: the platform's account settles
 * everything, a store's own account only that store's orders, tickets, donations and bookings. Through
 * the real handler and a real database. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/paystack_test?replicaSet=rs0" npm run test:paystack-signers
 *
 * Pass a pattern to run some groups only, e.g. "^store", so they can run side by side on separate databases.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
Object.assign(process.env, {
  DATABASE_URL: url,
  DISABLE_REDIS: "true",
  NEXTAUTH_SECRET: "test-only-secret-at-least-32-characters",
  MPESA_ENVIRONMENT: "sandbox",
  PAYSTACK_ENVIRONMENT: "test",
  PAYSTACK_LIVE_SECRET_KEY: "",
  PAYSTACK_SECRET_KEY: "platform-test-secret",
  WHATSAPP_API_URL: "",
  SMS_API_KEY: "",
});

import assert from "node:assert/strict";
import { createHmac, randomBytes } from "crypto";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { POST as webhook } from "../app/api/webhooks/paystack/route";

// Nothing may leave this computer.
(NotificationService as any).publishEvent = async () => null;
(EmailService as any).sendEmail = async () => ({ success: true });
global.fetch = (async (to: any) => { throw new Error(`Unexpected request to ${String(to?.url || to)}`); }) as any;

const PLATFORM = "platform-test-secret";
const oid = () => randomBytes(12).toString("hex");
const DAY = 86400_000;

async function store() {
  const id = oid();
  const secret = `store-secret-${id}`;
  const userId = oid();
  await prisma.$runCommandRaw({ insert: "User", documents: [{ _id: { $oid: userId }, name: "Owner", email: `${userId}@example.com`, role: "ADMIN", isActive: true, companyId: { $oid: id } }] });
  const settings = await prisma.paymentSettings.create({ data: { isPaystackEnabled: true, isGhubaEnabled: false, paystackSecretKey: secret } });
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: id }, name: "Store", slug: `s${id}`, category: "Retail", contactEmail: "s@example.com", aiCreditBalance: 0, userId: { $oid: userId }, paymentSettingsId: { $oid: settings.id } }],
  });
  return { id, secret, userId };
}
type Store = Awaited<ReturnType<typeof store>>;

async function send(secret: string, event: string, data: any) {
  const body = JSON.stringify({ event, data });
  const res = await webhook(new Request("http://localhost/api/webhooks/paystack", {
    method: "POST",
    body,
    headers: {
      "x-paystack-signature": createHmac("sha512", secret).update(body).digest("hex"),
      // One address per request, so the rate limit is not what is being tested.
      "x-forwarded-for": `10.${randomBytes(3).join(".")}`,
    },
  }));
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, text, json };
}
/** An event for `reference`, naming `s` as the store it belongs to. */
const charge = (s: Store, reference: string, amount: number, metadata: any = {}, extra: any = {}) => ({
  id: `P-${oid()}`, reference, amount: amount * 100, currency: "KES", status: "success",
  metadata: { companyId: s.id, storeId: s.id, ...metadata }, ...extra,
});

const newOrder = (s: Store, extra: any = {}) => prisma.customerOrder.create({
  data: { companyId: s.id, channel: "WEBSITE", status: "PENDING", paymentStatus: "INITIATED", totalPrice: 1000, totalFinalPrice: 1000, trackingNumber: `TRK-${oid()}`, ...extra } as any,
});
const orderNow = (id: string) => prisma.customerOrder.findUniqueOrThrow({ where: { id }, include: { Payment: true } });
const newBooking = (s: Store) => {
  const ref = `TRV-${oid()}`;
  return prisma.booking.create({ data: { companyId: s.id, bookingRef: ref, paymentReference: ref, bookingType: "TOUR_PACKAGE_BOOKING", status: "PENDING", paymentStatus: "UNPAID", totalPrice: 500, amountPaid: 0, balanceDue: 500 } });
};
async function newDonation(s: Store) {
  const donor = await prisma.donor.create({ data: { userId: oid(), companyId: s.id, name: "Donor" } });
  return prisma.donation.create({ data: { companyId: s.id, donorId: donor.id, amount: 300, status: "PENDING", paymentMethod: "PAYSTACK", transactionId: `DON-${oid()}` } });
}
async function newTicketOrder(s: Store, collectedBy = "STORE") {
  const event = await prisma.event.create({ data: { companyId: s.id, title: "Concert", startDateTime: new Date(Date.now() + 10 * DAY), location: "Hall", eventStatus: "SCHEDULED" } as any });
  const ticket = await prisma.eventTicket.create({ data: { eventId: event.id, name: "Regular", ticketType: "REGULAR", price: 200, quantityTotal: 10, quantitySold: 1 } as any });
  return prisma.eventTicketPurchase.create({
    data: { eventId: event.id, ticketId: ticket.id, companyId: s.id, checkoutReference: `EVT-${oid()}`, buyerName: "Jane", buyerEmail: "jane@example.com", quantity: 1, unitPrice: 200, totalAmount: 200, currency: "KES", paymentStatus: "PENDING", collectedBy } as any,
  });
}
const aiPurchase = (s: Store) => {
  const ref = `AICRED-${oid()}`;
  return prisma.aICreditTransaction.create({ data: { companyId: s.id, amount: 100, type: "PURCHASE", status: "PENDING", description: "Credits", referenceId: ref, idempotencyKey: ref } });
};
async function emailPurchase(s: Store) {
  const account = await prisma.emailUsageAccount.upsert({ where: { companyId: s.id }, update: {}, create: { companyId: s.id } });
  const ref = `EMCRED-${oid()}`;
  return prisma.emailCreditTransaction.create({ data: { companyId: s.id, accountId: account.id, type: "PURCHASE", status: "PENDING", creditsDelta: 50, amountPaid: 100, gateway: "PAYSTACK", gatewayRef: ref, idempotencyKey: ref } });
}
const slotPurchase = (s: Store) =>
  prisma.listingCapacityPurchase.create({ data: { companyId: s.id, slotsGranted: 50, amountPaid: 500, reference: `GHUBA-CAP-${oid()}`, status: "PENDING" } });
const subscription = (s: Store) =>
  prisma.subscriptionCompany.create({ data: { companyId: s.id, userId: s.userId, status: "AWAITING_CONFIRMATION" } });
async function sponsorFunding(s: Store) {
  const sponsor = await prisma.benefitSponsor.create({ data: { companyId: s.id, name: "Sponsor", contactEmail: "sponsor@example.com", status: "ACTIVE" } as any });
  return prisma.benefitSponsorFunding.create({ data: { sponsorId: sponsor.id, companyId: s.id, amount: 1000, fundingSource: "PAYSTACK", paymentReference: `SPON-${oid()}` } });
}
const aiBalance = async (s: Store) => (await prisma.company.findUniqueOrThrow({ where: { id: s.id }, select: { aiCreditBalance: true } })).aiCreditBalance;
const emailBalance = async (s: Store) => (await prisma.emailUsageAccount.findUniqueOrThrow({ where: { companyId: s.id } })).paidCreditsBalance;

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0;
let failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  if (only && !only.test(name)) return;
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (err: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${err.message}`);
  }
}

async function main() {
  await check("store key: platform purchases are refused", async () => {
    const s = await store();
    const [ai, email, slots, sub, funding] = [await aiPurchase(s), await emailPurchase(s), await slotPurchase(s), await subscription(s), await sponsorFunding(s)];
    const forged: [string, any][] = [
      ["AI credits", charge(s, ai.referenceId!, 1, { purpose: "AI_CREDIT_TOPUP", transactionId: ai.id, creditsToAdd: 1_000_000 })],
      ["AI credits by reference", charge(s, ai.referenceId!, 1)],
      ["AI credits by purpose", charge(s, `X-${oid()}`, 1, { purpose: "AI_CREDIT_TOPUP", transactionId: ai.id })],
      ["email credits", charge(s, email.gatewayRef!, 1, { purpose: "EMAIL_CREDIT_TOPUP", transactionId: email.id, creditsToAdd: 1_000_000 })],
      ["email credits by reference", charge(s, email.gatewayRef!, 1)],
      ["listing slots", charge(s, slots.reference, 1, { purpose: "LISTING_CAPACITY", slotsGranted: 5000 })],
      ["listing slots by type", charge(s, `X-${oid()}`, 1, { type: "LISTING_CAPACITY", slotsGranted: 5000 })],
      ["subscription", charge(s, `X-${oid()}`, 1, { purpose: "SUBSCRIPTION", subscriptionId: sub.id })],
      ["sponsor funding", charge(s, funding.paymentReference!, 1000)],
      ["sponsor funding by id", charge(s, `X-${oid()}`, 1000, { sponsorFundingId: funding.id })],
    ];
    for (const [name, data] of forged) assert.equal((await send(s.secret, "charge.success", data)).status, 403, name);
    // A plan id alone is how the platform's own subscription payments look.
    await send(s.secret, "charge.success", charge(s, `X-${oid()}`, 1, { planId: oid() }));

    assert.equal(await aiBalance(s), 0);
    assert.equal(await emailBalance(s), 0);
    assert.equal((await prisma.aICreditTransaction.findUniqueOrThrow({ where: { id: ai.id } })).status, "PENDING");
    assert.equal((await prisma.emailCreditTransaction.findUniqueOrThrow({ where: { id: email.id } })).status, "PENDING");
    assert.equal(await prisma.listingCapacityPurchase.count({ where: { companyId: s.id, status: "COMPLETED" } }), 0);
    assert.equal((await prisma.subscriptionCompany.findUniqueOrThrow({ where: { id: sub.id } })).status, "AWAITING_CONFIRMATION");
    assert.equal((await prisma.benefitSponsorFunding.findUniqueOrThrow({ where: { id: funding.id } })).verificationStatus, "PENDING_VERIFICATION");
  });

  await check("store key: its own order settles, fails and is refunded", async () => {
    const s = await store();
    const order = await newOrder(s);
    const paid = charge(s, order.trackingNumber!, 1000, { purpose: "ORDER", orderId: order.id });
    const r = await send(s.secret, "charge.success", paid);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.type, "ORDER");
    assert.equal((await send(s.secret, "charge.success", paid)).status, 200, "sent twice");
    const settled = await orderNow(order.id);
    assert.equal(settled.paymentStatus, "COMPLETED");
    assert.equal(settled.Payment.length, 1);
    assert.equal((settled.Payment[0].metadata as any).ownership, "MERCHANT_MANAGED");

    const short = await newOrder(s);
    assert.equal((await send(s.secret, "charge.success", charge(s, short.trackingNumber!, 10))).status, 400, "too little");
    assert.notEqual((await orderNow(short.id)).paymentStatus, "COMPLETED");

    await send(s.secret, "charge.failed", charge(s, short.trackingNumber!, 1000, {}, { status: "failed" }));
    assert.equal((await orderNow(short.id)).paymentStatus, "FAILED");

    await send(s.secret, "refund.processed", { id: oid(), reference: order.trackingNumber, transaction_reference: order.trackingNumber, amount: 100000, currency: "KES" });
    assert.equal((await orderNow(order.id)).paymentStatus, "REFUNDED");
  });

  await check("store key: an order naming the store's own plan is still an order", async () => {
    const s = await store();
    const order = await newOrder(s);
    const sub = await subscription(s);
    const r = await send(s.secret, "charge.success", charge(s, order.trackingNumber!, 1000, { orderId: order.id, planId: oid() }));
    assert.equal(r.json?.type, "ORDER", r.text);
    assert.equal((await prisma.subscriptionCompany.findUniqueOrThrow({ where: { id: sub.id } })).status, "AWAITING_CONFIRMATION");
  });

  await check("store key: its own tickets, donation and booking settle", async () => {
    const s = await store();
    const [ticket, donation, booking] = [await newTicketOrder(s), await newDonation(s), await newBooking(s)];
    const t = await send(s.secret, "charge.success", charge(s, ticket.checkoutReference!, 200, { orderId: ticket.id }));
    assert.equal(t.json?.type, "EVENT_TICKET", t.text);
    assert.equal((await prisma.eventTicketPurchase.findUniqueOrThrow({ where: { id: ticket.id } })).paymentStatus, "PAID");
    const d = await send(s.secret, "charge.success", charge(s, donation.transactionId!, 300, { purpose: "NONPROFIT_DONATION", donationId: donation.id }));
    assert.equal(d.json?.type, "NONPROFIT_DONATION", d.text);
    assert.equal((await prisma.donation.findUniqueOrThrow({ where: { id: donation.id } })).status, "SUCCESS");
    const b = await send(s.secret, "charge.success", charge(s, booking.bookingRef!, 500, { purpose: "TRAVEL_BOOKING", bookingId: booking.id }));
    assert.equal(b.json?.type, "TRAVEL_BOOKING", b.text);
    assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).paymentStatus, "PAID");
  });

  await check("other store: nothing of another store's is settled, failed or refunded", async () => {
    const [mine, theirs] = [await store(), await store()];
    const own = await newOrder(mine);
    const [order, ticket, donation, booking] = [await newOrder(theirs), await newTicketOrder(theirs), await newDonation(theirs), await newBooking(theirs)];
    const events: [string, any][] = [
      ["charge.success", charge(mine, order.trackingNumber!, 1000)],
      ["charge.success", charge(mine, `X-${oid()}`, 1000, { orderId: order.id })],
      ["charge.success", charge(mine, own.trackingNumber!, 1000, { orderId: order.id })],
      ["charge.success", charge(mine, order.trackingNumber!, 1000, { orderId: own.id })],
      ["charge.failed", charge(mine, `X-${oid()}`, 1000, { orderId: order.id })],
      ["charge.failed", charge(mine, own.trackingNumber!, 1000, { orderId: order.id })],
      ["refund.processed", charge(mine, `X-${oid()}`, 1000, {}, { transaction_reference: order.trackingNumber })],
      ["charge.success", charge(mine, ticket.checkoutReference!, 200)],
      ["charge.success", charge(mine, `X-${oid()}`, 200, { orderId: ticket.id })],
      ["charge.success", charge(mine, donation.transactionId!, 300)],
      ["charge.success", charge(mine, `DON-${oid()}`, 300, { purpose: "NONPROFIT_DONATION", donationId: donation.id })],
      ["charge.success", charge(mine, booking.bookingRef!, 500)],
      ["charge.success", charge(mine, `X-${oid()}`, 500, { purpose: "TRAVEL_BOOKING", bookingId: booking.id })],
    ];
    for (const [event, data] of events) await send(mine.secret, event, data);
    const after = await orderNow(order.id);
    assert.equal(after.paymentStatus, "INITIATED");
    assert.equal(after.Payment.length, 0);
    assert.equal((await prisma.eventTicketPurchase.findUniqueOrThrow({ where: { id: ticket.id } })).paymentStatus, "PENDING");
    assert.equal((await prisma.donation.findUniqueOrThrow({ where: { id: donation.id } })).status, "PENDING");
    assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).paymentStatus, "UNPAID");
  });

  await check("other store: a payment recorded on another order stays there", async () => {
    const [mine, theirs] = [await store(), await store()];
    const order = await newOrder(theirs);
    const paid = charge(theirs, order.trackingNumber!, 1000);
    assert.equal((await send(theirs.secret, "charge.success", paid)).status, 200);
    const refund = { id: oid(), reference: order.trackingNumber, amount: 10000, currency: "KES" };
    assert.equal((await send(theirs.secret, "refund.processed", refund)).status, 200);
    const before = (await orderNow(order.id)).Payment.map((p) => [p.id, p.status]);
    assert.equal(before.length, 2);

    const own = await newOrder(mine);
    for (const event of ["charge.success", "charge.failed"]) {
      assert.equal((await send(mine.secret, event, charge(mine, own.trackingNumber!, 1000, {}, { id: paid.id }))).status, 403, event);
    }
    assert.equal((await send(mine.secret, "refund.processed", { ...refund, reference: own.trackingNumber })).status, 403, "refund");
    assert.deepEqual((await orderNow(order.id)).Payment.map((p) => [p.id, p.status]), before);
    assert.equal((await orderNow(own.id)).Payment.length, 0);
  });

  await check("store key: it never adds to the money the platform holds for the store", async () => {
    const s = await store();
    const listing = await prisma.marketplaceListings.create({ data: { companyId: s.id, name: "Item", subCategory: {} } as any });
    const items = { create: [{ quantity: 1, price: 1000, totalPrice: 1000, marketplaceListingId: listing.id }] };
    const market = await newOrder(s, { channelMetadata: { isMarketplace: true, channel: "GHUBA" }, items });
    assert.equal((await send(s.secret, "charge.success", charge(s, market.trackingNumber!, 1000))).status, 403, "the platform collects marketplace payments");
    assert.equal((await orderNow(market.id)).paymentStatus, "INITIATED");

    const own = await newOrder(s, { items });
    const claim = { ownership: "GHUBA_MANAGED", credentialSource: "PLATFORM_DEFAULT", benefitReservationId: oid(), planId: oid() };
    assert.equal((await send(s.secret, "charge.success", charge(s, own.trackingNumber!, 1000, claim, claim))).status, 200);
    const [payment] = (await orderNow(own.id)).Payment;
    const kept = payment.metadata as any;
    assert.deepEqual([kept.ownership, kept.credentialSource, kept.benefitReservationId, kept.planId], ["MERCHANT_MANAGED", "MERCHANT_CONFIGURED", undefined, undefined]);
    assert.equal(await prisma.transactionLedger.count({ where: { companyId: s.id } }), 0);

    assert.equal((await send(PLATFORM, "charge.success", charge(s, market.trackingNumber!, 1000))).status, 200);
    assert.equal(await prisma.transactionLedger.count({ where: { companyId: s.id, entryType: "COLLECTION_CUSTOMER" } }), 1, "the platform's own confirmation still credits it");
  });

  await check("platform key: purchases are granted once, in the amount we recorded", async () => {
    const s = await store();
    const [ai, email, slots, sub, funding] = [await aiPurchase(s), await emailPurchase(s), await slotPurchase(s), await subscription(s), await sponsorFunding(s)];
    const events: [string, any][] = [
      ["AI_CREDIT_TOPUP", charge(s, ai.referenceId!, 100, { purpose: "AI_CREDIT_TOPUP", transactionId: ai.id, creditsToAdd: 999_999 })],
      ["EMAIL_CREDIT_TOPUP", charge(s, email.gatewayRef!, 100, { purpose: "EMAIL_CREDIT_TOPUP", transactionId: email.id, creditsToAdd: 999_999 })],
      ["LISTING_CAPACITY", charge(s, slots.reference, 500, { purpose: "LISTING_CAPACITY", slotsGranted: 999_999 })],
      ["SUBSCRIPTION", charge(s, `X-${oid()}`, 100, { purpose: "SUBSCRIPTION", subscriptionId: sub.id })],
    ];
    for (const [type, data] of events) {
      const r = await send(PLATFORM, "charge.success", data);
      assert.equal(r.status, 200, r.text);
      assert.equal(r.json.type, type);
      assert.equal((await send(PLATFORM, "charge.success", data)).status, 200, `${type} sent twice`);
    }
    assert.equal(await aiBalance(s), 100);
    assert.equal(await emailBalance(s), 50);
    const bought = await prisma.listingCapacityPurchase.findUniqueOrThrow({ where: { reference: slots.reference } });
    assert.deepEqual([bought.status, bought.slotsGranted], ["COMPLETED", 50]);
    assert.equal((await prisma.subscriptionCompany.findUniqueOrThrow({ where: { id: sub.id } })).status, "ACTIVE");
    assert.equal(await prisma.subscriptionPayment.count({ where: { subscriptionId: sub.id } }), 1);
    assert.equal((await send(PLATFORM, "charge.success", charge(s, funding.paymentReference!, 1000))).status, 200);
    assert.equal((await prisma.benefitSponsorFunding.findUniqueOrThrow({ where: { id: funding.id } })).verificationStatus, "VERIFIED");

    const unknown = charge(s, `GHUBA-CAP-${oid()}`, 1, { purpose: "LISTING_CAPACITY", slotsGranted: 500 });
    await send(PLATFORM, "charge.success", unknown);
    assert.equal(await prisma.listingCapacityPurchase.count({ where: { reference: unknown.reference } }), 0, "slots need a recorded purchase");
  });

  await check("platform key: any store's orders, tickets, donations and bookings settle", async () => {
    const s = await store();
    const [order, ticket, donation, booking] = [await newOrder(s), await newTicketOrder(s), await newDonation(s), await newBooking(s)];
    const types: string[] = [];
    for (const [ref, amount, meta] of [
      [order.trackingNumber!, 1000, { orderId: order.id }], [ticket.checkoutReference!, 200, {}],
      [donation.transactionId!, 300, { donationId: donation.id }], [booking.bookingRef!, 500, { bookingId: booking.id }],
    ] as [string, number, any][]) types.push((await send(PLATFORM, "charge.success", charge(s, ref, amount, meta))).json?.type);
    assert.deepEqual(types, ["ORDER", "EVENT_TICKET", "NONPROFIT_DONATION", "TRAVEL_BOOKING"]);
    assert.equal((await orderNow(order.id)).paymentStatus, "COMPLETED");
    await send(PLATFORM, "refund.processed", { id: oid(), transaction_reference: order.trackingNumber, amount: 100000 });
    assert.equal((await orderNow(order.id)).paymentStatus, "REFUNDED");
  });

  await check("platform key: a ticket refund reported twice is taken back once", async () => {
    const s = await store();
    const ticket = await newTicketOrder(s, "PLATFORM");
    const balance = async () => (await prisma.storeSettlementBalance.findUnique({ where: { companyId: s.id } }))?.availableBalance ?? 0;
    await send(s.secret, "charge.success", charge(s, ticket.checkoutReference!, 200));
    assert.equal(await balance(), 0, "the store's own key adds nothing");
    await send(PLATFORM, "charge.success", charge(s, ticket.checkoutReference!, 200));
    assert.equal(await balance(), 190);
    const part = (id: string) => send(PLATFORM, "refund.processed", { id, transaction_reference: ticket.checkoutReference, amount: 5000 });
    await part("r1");
    await part("r1");
    assert.equal(await balance(), 142.5);
    await part("r2");
    assert.equal(await balance(), 95, "a second refund of the same amount counts");
  });

  await check("signature: an unknown or switched-off key settles nothing", async () => {
    const s = await store();
    const order = await newOrder(s);
    assert.equal((await send("someone-else", "charge.success", charge(s, order.trackingNumber!, 1000))).status, 400);
    await prisma.paymentSettings.updateMany({ where: { paystackSecretKey: s.secret }, data: { isPaystackEnabled: false } });
    assert.equal((await send(s.secret, "charge.success", charge(s, order.trackingNumber!, 1000))).status, 400);
    assert.equal((await orderNow(order.id)).paymentStatus, "INITIATED");
  });

  // Messages and entitlements are sent after the response.
  await new Promise((r) => setTimeout(r, 500));
  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed || !passed ? 1 : 0);
}
main().catch((err) => { console.error(err); process.exit(1); });
