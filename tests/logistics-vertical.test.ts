/**
 * tests/logistics-vertical.test.ts
 *
 * Delivery & Logistics from the website to the driver and back, through the real API routes and a real database.
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/logistics_test?replicaSet=rs0" npm run test:logistics
 *
 * Pass a name pattern to run one group, e.g. "^A", so groups can run side by side on separate databases.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";
process.env.NEXT_PUBLIC_SITE_URL = "http://shop.test";
for (const key of ["WHATSAPP_API_URL", "SMS_API_KEY", "CRON_SECRET"]) process.env[key] = "";
Object.assign(process.env, { MPESA_CONSUMER_KEY: "k", MPESA_CONSUMER_SECRET: "s", MPESA_SHORTCODE: "174379", MPESA_PASSKEY: "p", MPESA_ENVIRONMENT: "sandbox", PAYSTACK_SECRET_KEY: "sk_test_x", PAYSTACK_ENVIRONMENT: "test" });

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { readFileSync } from "fs";
import path from "path";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import * as auth from "../lib/auth";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { placeKey } from "../lib/logistics/places";
import { calculateDeliveryQuote } from "../lib/logistics-pricing";
import { findZone, normalizeSettings, priceShipment } from "../lib/logistics/settings";
import { retryShipmentUpdates } from "../lib/logistics/shipmentNotifier";
import { getLogisticsControlCentreData } from "../lib/logistics/dashboardService";
import { getLogisticsReport } from "../lib/logistics/reports";
import { logisticsInsteadOfShopPage, logisticsPageFor } from "../lib/logistics/sitePages";
import { matchAdminRoutePolicy, staffMayCallAdminApi } from "../lib/rbac/routePolicies";
import { buildSignedTrackingToken } from "../lib/services/trackingToken";
import { processMpesaCallback } from "../lib/whatsapp/payments/mpesaCallbackHandler";
import * as bookApi from "../app/api/logistics/book/route";
import * as quoteApi from "../app/api/logistics/quote/route";
import * as trackApi from "../app/api/logistics/track/[trackingNumber]/route";
import * as payApi from "../app/api/logistics/pay/route";
import * as verifyApi from "../app/api/logistics/pay/verify/route";
import * as infoApi from "../app/api/site/[slug]/logistics-info/route";
import * as meApi from "../app/api/site/[slug]/me/logistics/route";
import * as meOneApi from "../app/api/site/[slug]/me/logistics/[deliveryId]/route";
import * as shipmentsApi from "../app/api/admin/shipments/route";
import * as settingsApi from "../app/api/admin/logistics-settings/route";
import * as deliveriesApi from "../app/api/admin/deliveries/route";
import * as deliveryApi from "../app/api/admin/deliveries/[deliveryId]/route";
import * as assignApi from "../app/api/admin/deliveries/[deliveryId]/assign/route";
import * as statusApi from "../app/api/admin/deliveries/[deliveryId]/status/route";
import * as handoverApi from "../app/api/admin/deliveries/[deliveryId]/verify-handover/route";
import * as actionApi from "../app/api/admin/deliveries/[deliveryId]/shipment/route";
import * as driversApi from "../app/api/admin/transport/store-drivers/route";
import * as driverListApi from "../app/api/driver/deliveries/route";
import * as driverApi from "../app/api/driver/deliveries/[deliveryId]/route";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
let mailWorks = true;
(EmailService as any).sendEmail = async (m: any) => (mailWorks ? (mail.push(m), { success: true }) : { success: false, error: "gateway down" });
let session: any = null;
(auth as any).getAuthSession = async () => (session ? { user: session } : null);
let network: (url: string, init?: any) => any = () => { throw new Error("network blocked in tests"); };
globalThis.fetch = (async (u: any, init?: any) => { const body = network(String(u), init); return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }; }) as any;

const id = () => randomBytes(12).toString("hex");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, probe: () => T | null | undefined | false | Promise<T | null | undefined | false>): Promise<T> {
  for (let i = 0; i < 120; i++) {
    const v = await probe();
    if (v) return v;
    await wait(50);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function person(role: string, companyId: string | null, name: string) {
  const user = id();
  await prisma.$runCommandRaw({ insert: "User", documents: [{ _id: { $oid: user }, name, email: `${user}@example.com`, emailVerified: true, phone: "0700000001", role, isActive: true, authVersion: 1, ...(companyId ? { companyId: { $oid: companyId } } : {}) }] });
  return { id: user, name, role, companyId, email: `${user}@example.com`, token: await encode({ token: { id: user, sub: user, name, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! }) };
}
async function staff(companyId: string, name: string, permissions: string[], accessScope = "COMPANY") {
  const p = await person("STAFF", companyId, name);
  const role = await prisma.role.create({ data: { name: `${name}-${id()}`, companyId, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: p.id, companyId, jobTitle: name, department: "Logistics", roleId: role.id, accessScope } as any });
  return p;
}
async function driver(companyId: string, name: string) {
  const p = await staff(companyId, name, ["dashboard.view", "logistics.view", "orders.view", "orders.process"], "OWN_RECORDS");
  const profile = await prisma.transportDriver.create({ data: { userId: p.id, companyId, licenseNo: `L-${id()}`, loginCode: id().slice(0, 8), status: "ACTIVE" } });
  return { ...p, profile: profile.id };
}
async function business(settings: any = null) {
  const co = id();
  const owner = await person("ADMIN", co, "Owner");
  await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: co }, name: "Twiga Couriers", slug: `s${co}`, category: "Delivery & Logistics", currency: "KES", contactEmail: "a@example.com", userId: { $oid: owner.id } }] });
  if (settings) await prisma.storeDeliveryConfig.create({ data: { companyId: co, logisticsSettings: settings } });
  const vehicle = await prisma.transportVehicle.create({ data: { companyId: co, registration: `K${id().slice(0, 7)}`, make: "Isuzu", model: "NQR", type: "TRUCK", capacity: 3, status: "ACTIVE" } });
  return { id: co, slug: `s${co}`, owner, vehicle: vehicle.id, dispatcher: await staff(co, "Dispatcher", ["dashboard.view", "logistics.view", "logistics.manage"]), driver: await driver(co, "Otieno Driver"), other: await driver(co, "Other Driver") };
}
type Biz = Awaited<ReturnType<typeof business>>;

async function call(handler: any, method: string, o: { as?: any; body?: any; query?: any; params?: any; headers?: any } = {}) {
  session = o.as || null;
  const req = new NextRequest(`http://localhost/api/test${o.query ? `?${new URLSearchParams(o.query)}` : ""}`, {
    method,
    ...(o.body ? { body: JSON.stringify(o.body) } : {}),
    headers: { "Content-Type": "application/json", "x-forwarded-for": id(), ...(o.as ? { authorization: `Bearer ${o.as.token}` } : {}), ...(o.headers || {}) },
  });
  const res = await handler(req as any, { params: Promise.resolve(o.params || {}) } as any);
  session = null;
  const type = res.headers.get("content-type") || "";
  return { status: res.status as number, json: type.includes("json") ? await res.json() : null, location: res.headers.get("location") as string | null };
}

const WESTLANDS = { label: "Westlands, Nairobi, Kenya", at: { lat: -1.2676, lng: 36.8108 } };
const KAREN = { label: "Karen, Nairobi, Kenya", at: { lat: -1.3197, lng: 36.7073 } };
const place = (p: typeof KAREN) => ({ address: p.label, placeKey: placeKey(p.label, p.at) });
const booking = (extra: any = {}) => ({
  serviceType: "STANDARD", paymentMethod: "CASH_ON_DELIVERY",
  customer: { name: "Wanjiku Kamau", email: "wanjiku@example.com", phone: "0712345678" },
  pickup: { ...place(WESTLANDS), contactName: "Shop desk", contactPhone: "0711000111" },
  dropoff: { ...place(KAREN), contactName: "Baraka Mwangi", contactPhone: "0722000222", notes: "Blue gate" },
  packageInfo: { description: "Two boxes of books", weightKg: 8, packageType: "medium" },
  ...extra,
});
const book = (b: Biz, extra: any = {}, as?: any) => call(bookApi.POST, "POST", { as, body: { companySlug: b.slug, ...booking(extra) } });
const act = (b: Biz, as: any, deliveryId: string, body: any) => call(actionApi.POST, "POST", { as, params: { deliveryId }, body });
const assign = (b: Biz, deliveryId: string, d = b.driver, as: any = b.dispatcher) => call(assignApi.POST, "POST", { as, params: { deliveryId }, body: { driverProfileId: d.profile, vehicleId: b.vehicle } });
const drive = (d: any, deliveryId: string, body: any) => call(driverApi.POST, "POST", { as: d, params: { deliveryId }, body });
const track = (b: Biz, n: string, query: any = {}, headers: any = {}, as?: any) => call(trackApi.GET, "GET", { as, params: { trackingNumber: n }, query: { companySlug: b.slug, ...query }, headers });
const customer = (n: string, body: any) => call(trackApi.POST, "POST", { params: { trackingNumber: n }, body });
const row = (deliveryId: string) => prisma.delivery.findUniqueOrThrow({ where: { id: deliveryId }, include: { CustomerOrders: { include: { invoices: true, Payment: true } }, proofs: true, tracking: { orderBy: { recordedAt: "asc" } } } });
const pinOf = async (deliveryId: string) => (await prisma.deliveryProof.findFirstOrThrow({ where: { deliveryId, otpCode: { not: null } } })).otpCode!;
const SIGNATURE = `data:image/png;base64,${"iVBORw0KGgo".repeat(30)}`;
async function onTheRoad(b: Biz, extra: any = {}) {
  const booked = (await book(b, extra)).json;
  assert.equal((await assign(b, booked.deliveryId)).status, 200);
  for (const status of ["DRIVER_EN_ROUTE_TO_PICKUP", "ARRIVED_AT_PICKUP", "PICKED_UP", "OUT_FOR_DELIVERY"]) {
    const r = await drive(b.driver, booked.deliveryId, { status });
    assert.equal(r.status, 200, `${status}: ${JSON.stringify(r.json)}`);
  }
  return booked;
}

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0, failed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  if (only && !only.test(name)) return;
  notices.length = mail.length = 0;
  mailWorks = true;
  network = () => { throw new Error("network blocked in tests"); };
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${String(e?.stack || e).split("\n").filter((l) => !/node_modules|node:/.test(l)).slice(0, 7).join(" | ").slice(0, 900)}`);
  }
}

async function run() {
  /* ------------------------------ A: the whole journey ------------------------------ */
  await check("A1 a shipment goes from the website to the door, and everyone hears about it", async () => {
    const b = await business();
    const info = await call(infoApi.GET, "GET", { params: { slug: b.slug } });
    assert.ok(info.json.services.some((s: any) => s.id === "STANDARD"));

    const quoted = await call(quoteApi.POST, "POST", { body: { companySlug: b.slug, ...booking() } });
    const booked = await book(b);
    assert.equal(booked.status, 200, JSON.stringify(booked.json));
    const { deliveryId, trackingNumber, trackingToken } = booked.json;
    assert.equal(booked.json.total, quoted.json.quote.total, "The price shown is the price booked");
    let d = await row(deliveryId);
    assert.equal(d.companyId, b.id);
    assert.equal(d.status, "CONFIRMED");
    assert.deepEqual([d.recipientName, d.recipientPhone, d.senderName, d.deliveryInstructions], ["Baraka Mwangi", "0722000222", "Shop desk", "Blue gate"]);
    assert.equal(d.CustomerOrders[0].totalFinalPrice, booked.json.total);
    assert.equal(d.CustomerOrders[0].invoices[0].amount, booked.json.total);
    const told = await until("the team notice", () => notices.find((n) => n.title.startsWith("New booking")));
    assert.ok(told.recipientPolicy.userIds.includes(b.dispatcher.id) && !told.recipientPolicy.userIds.includes(b.driver.id));
    await until("the confirmation", () => mail.find((m) => /is confirmed/.test(m.data.message)));

    const list = await call(shipmentsApi.GET, "GET", { as: b.owner, query: { bucket: "awaiting_assignment" } });
    assert.deepEqual(list.json.rows.map((r: any) => r.trackingNumber), [trackingNumber]);
    assert.equal((await assign(b, deliveryId)).status, 200);
    await until("the driver's notice", () => notices.find((n) => n.recipientPolicy.userIds?.[0] === b.driver.id && n.title.startsWith("New delivery")));

    const jobs = await call(driverListApi.GET, "GET", { as: b.driver });
    assert.equal(jobs.json.deliveries.length, 1);
    assert.equal(jobs.json.deliveries[0].customerContact, "0722000222");
    assert.ok(!JSON.stringify(jobs.json).includes(await pinOf(deliveryId)), "The driver must not see the PIN");
    assert.equal((await call(driverListApi.GET, "GET", { as: b.other })).json.deliveries.length, 0);

    for (const status of ["DRIVER_EN_ROUTE_TO_PICKUP", "ARRIVED_AT_PICKUP", "PICKED_UP", "OUT_FOR_DELIVERY"]) {
      const r = await drive(b.driver, deliveryId, { status, location: { lat: -1.28, lng: 36.8 } });
      assert.equal(r.status, 200, `${status}: ${JSON.stringify(r.json)}`);
    }
    const seen = await track(b, trackingNumber, { token: trackingToken });
    assert.equal(seen.json.data.status, "OUT_FOR_DELIVERY");
    assert.equal(seen.json.data.lastPosition.lat, -1.28);
    assert.equal(seen.json.data.handoverPin, await pinOf(deliveryId));
    await until("the PIN message", () => mail.find((m) => m.data.message.includes(seen.json.data.handoverPin)));

    const done = await drive(b.driver, deliveryId, { action: "CONFIRM_DELIVERY", proof: { recipientName: "Baraka Mwangi", otpCode: seen.json.data.handoverPin, signatureUrl: SIGNATURE }, payment: { method: "CASH" } });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    d = await row(deliveryId);
    assert.equal(d.status, "DELIVERED");
    assert.equal(d.proofs.length, 1);
    assert.deepEqual([d.proofs[0].notes, d.proofs[0].recipientName, d.proofs[0].type], ["VERIFIED_HANDOVER", "Baraka Mwangi", "SIGNATURE"]);
    assert.deepEqual([d.CustomerOrders[0].paymentStatus, d.CustomerOrders[0].status, d.CustomerOrders[0].invoices[0].status], ["COMPLETED", "COMPLETED", "PAID"]);
    assert.equal(d.CustomerOrders[0].Payment.length, 1);
    await until("the delivered notice", () => notices.find((n) => n.title.startsWith("Delivered:")));
    await until("the delivered message", () => mail.find((m) => /has been delivered/.test(m.data.message)));

    const proof = (await track(b, trackingNumber, { token: trackingToken })).json.data;
    assert.equal(proof.proofOfDelivery.recipientName, "Baraka Mwangi");
    assert.ok(proof.proofOfDelivery.verifiedByPin && proof.proofOfDelivery.signatureUrl && proof.handoverPin === null);
    const centre = await getLogisticsControlCentreData(b.id);
    assert.deepEqual([centre.operations?.deliveredToday, centre.finance30d?.orderFeesCollected, centre.unavailable.length, centre.activity[0]?.trackingNumber], [1, booked.json.total, 0, trackingNumber]);
    assert.equal((await call(driverListApi.GET, "GET", { as: b.driver })).json.driver.stats.completedToday, 1);
    const report = await getLogisticsReport(b.id, 7);
    assert.deepEqual([report.booked, report.delivered, report.collected, report.drivers[0]?.name], [1, 1, booked.json.total, "Otieno Driver"]);
  });

  await check("A2 a request without a known distance gets a price from the team, which the customer accepts", async () => {
    const b = await business();
    const typed = { pickup: { address: "Behind the old market" }, dropoff: { address: "Near the river", contactName: "B", contactPhone: "0722000222" } };
    const q = await call(quoteApi.POST, "POST", { body: { companySlug: b.slug, ...booking(typed) } });
    assert.deepEqual([q.json.needsQuote, q.json.quote], [true, null], "A distance is never invented");
    const booked = (await book(b, typed)).json;
    assert.deepEqual([booked.status, booked.needsQuote, booked.total], ["REQUESTED", true, null]);
    assert.equal((await assign(b, booked.deliveryId)).status, 409, "Not before a price is agreed");
    assert.equal((await act(b, b.dispatcher, booked.deliveryId, { action: "CONFIRM" })).status, 409);
    assert.equal((await act(b, b.dispatcher, booked.deliveryId, { action: "QUOTE", amount: 1500, note: "By van" })).status, 200);
    await until("the price message", () => mail.find((m) => /price for your shipment is KES 1,500/.test(m.data.message)));
    const token = booked.trackingToken;
    const seen = (await track(b, booked.trackingNumber, { token })).json.data;
    assert.deepEqual([seen.price.total, seen.price.note, seen.can.answerQuote], [1500, "By van", true]);
    assert.equal((await customer(booked.trackingNumber, { action: "ACCEPT_QUOTE", paymentMethod: "CASH_ON_DELIVERY", companySlug: b.slug })).status, 403, "Only the customer may accept");
    assert.equal((await customer(booked.trackingNumber, { action: "ACCEPT_QUOTE", paymentMethod: "CASH_ON_DELIVERY", companySlug: b.slug, token })).status, 200);
    const d = await row(booked.deliveryId);
    assert.deepEqual([d.status, d.totalAmount, d.CustomerOrders[0].totalFinalPrice, d.CustomerOrders[0].invoices.length, d.CustomerOrders[0].invoices[0].amount], ["CONFIRMED", 1500, 1500, 1, 1500]);
    assert.equal((await act(b, b.dispatcher, booked.deliveryId, { action: "QUOTE", amount: 9000 })).status, 409, "The price is fixed once accepted");
    await until("the acceptance notice", () => notices.find((n) => n.title.startsWith("Price accepted")));
  });

  await check("A3 an instruction reaches the office and the driver, who confirms it, and the customer is told", async () => {
    const b = await business();
    const booked = (await book(b)).json;
    await assign(b, booked.deliveryId);
    const at = { companySlug: b.slug, token: booked.trackingToken };
    assert.equal((await customer(booked.trackingNumber, { ...at, action: "INSTRUCTION", text: "Call before you come" })).status, 200);
    await until("both notices", () => notices.filter((n) => n.title.startsWith("Delivery instruction")).length === 2);
    const job = (await call(driverListApi.GET, "GET", { as: b.driver })).json.deliveries[0];
    assert.match(job.deliveryInstructions, /Blue gate\nCall before you come/);
    assert.equal((await drive(b.driver, booked.deliveryId, { action: "SEEN", messageId: job.messages[0].id })).status, 200);
    await until("the answer to the customer", () => mail.find((m) => /instruction has been seen by Otieno Driver/.test(m.data.message)));
    await act(b, b.dispatcher, booked.deliveryId, { action: "MESSAGE", to: "DRIVER", text: "Use the back road" });
    await act(b, b.dispatcher, booked.deliveryId, { action: "MESSAGE", to: "CUSTOMER", text: "We will be there at noon" });
    await customer(booked.trackingNumber, { ...at, action: "COMPLAINT", text: "Nobody answered the phone" });
    const mine = (await track(b, booked.trackingNumber, { token: booked.trackingToken })).json.data.messages.map((m: any) => m.text);
    assert.deepEqual(mine, ["Call before you come", "We will be there at noon", "Nobody answered the phone"], "Internal notes stay internal");
    const theirs = (await call(driverListApi.GET, "GET", { as: b.driver })).json.deliveries[0].messages.map((m: any) => m.text);
    assert.deepEqual(theirs, ["Call before you come", "Use the back road"], "Complaints are for the office");
    await until("the message to the customer", () => mail.find((m) => /We will be there at noon/.test(m.data.message)));
  });

  await check("A4 a failed attempt is reported, planned again and delivered", async () => {
    const b = await business();
    const booked = await onTheRoad(b);
    assert.equal((await drive(b.driver, booked.deliveryId, { action: "REPORT_EXCEPTION", exception: { reason: "RECIPIENT_UNAVAILABLE", notes: "No answer" } })).status, 200);
    assert.equal((await row(booked.deliveryId)).status, "FAILED_DELIVERY");
    assert.ok((await until("the failure notice", () => notices.find((n) => n.title.startsWith("Delivery failed")))).severity === "WARNING");
    await until("the customer's message", () => mail.find((m) => /could not deliver.*Recipient unavailable/.test(m.data.message)));
    const day = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    assert.equal((await act(b, b.dispatcher, booked.deliveryId, { action: "RESCHEDULE", date: day })).status, 200);
    assert.equal((await row(booked.deliveryId)).status, "RESCHEDULED");
    assert.equal((await assign(b, booked.deliveryId, b.other)).status, 200);
    assert.equal((await drive(b.driver, booked.deliveryId, { status: "PICKED_UP" })).status, 404, "The first driver no longer has it");
    const early = (await book(b, { customer: { name: "C", phone: "0733333333" } })).json;
    await assign(b, early.deliveryId);
    await drive(b.driver, early.deliveryId, { action: "REPORT_EXCEPTION", exception: { reason: "NOT_READY" } });
    assert.equal((await row(early.deliveryId)).status, "FAILED_PICKUP");
  });

  await check("A5 customers see and change their bookings from their account, and only theirs", async () => {
    const b = await business();
    const me = await person("CONSUMER", null, "Achieng");
    const stranger = await person("CONSUMER", null, "Stranger");
    const booked = (await book(b, { customer: { name: "Achieng", phone: "0744444444" } }, me)).json;
    const mine = await call(meApi.GET, "GET", { as: me, params: { slug: b.slug } });
    assert.deepEqual(mine.json.activeDeliveries.map((x: any) => x.trackingNumber), [booked.trackingNumber]);
    assert.equal(mine.json.stats.totalSpent, 0, "Unpaid is not spent");
    assert.equal((await call(meApi.GET, "GET", { as: stranger, params: { slug: b.slug } })).json.stats.totalDeliveries, 0);
    const change = (as: any, body: any) => call(meOneApi.PATCH, "PATCH", { as, params: { slug: b.slug, deliveryId: booked.deliveryId }, body });
    assert.equal((await change(stranger, { action: "CANCEL" })).status, 404);
    assert.equal((await change(me, { action: "RESCHEDULE", scheduledFor: "2020-01-01" })).status, 400);
    assert.equal((await change(me, { action: "RESCHEDULE", scheduledFor: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10) })).status, 200);
    assert.equal((await change(me, { action: "CANCEL", reason: "Changed plans" })).status, 200);
    const d = await row(booked.deliveryId);
    assert.deepEqual([d.status, d.CustomerOrders[0].status, d.CustomerOrders[0].invoices[0].status], ["CANCELLED", "CANCELLED", "CANCELLED"]);
    await until("the cancellation notice", () => notices.find((n) => n.title.startsWith("Cancelled:")));
  });

  /* ---------------------------------- B: money ---------------------------------- */
  await check("B1 rates, zones and limits decide the price, and a visitor cannot move the address", async () => {
    const s = normalizeSettings({ rates: { baseFee: 100, perKmRate: 10, taxRate: 0 }, zones: [{ id: "z", name: "Karen", areas: ["Karen", "Lang'ata"], fee: 700, timing: "Same day" }], maxDistanceKm: 50 });
    const near = { serviceType: "STANDARD" as const, pickupAddress: "A", deliveryAddress: "B", pickupCoords: WESTLANDS.at, dropoffCoords: KAREN.at, weightKg: 1 };
    const p = priceShipment(s, "KES", near);
    assert.ok(p.priced && p.quote.total === 100 + Math.round((p.quote.estimatedDistanceKm - 2) * 10));
    const z = priceShipment(s, "KES", { ...near, pickupCoords: undefined, deliveryAddress: "Hardy, Karen, Nairobi" });
    assert.ok(z.priced && z.quote.total === 700 && z.quote.distanceFee === 0);
    assert.equal(findZone(s.zones, "Karengata Road"), null);
    const far = priceShipment(s, "KES", { ...near, dropoffCoords: { lat: -4.04, lng: 39.66 } });
    assert.ok(!far.priced && far.reason === "TOO_FAR");
    assert.equal(calculateDeliveryQuote({ pickupAddress: "x", deliveryAddress: "y" }).distanceFee, 0);
    const b = await business();
    const forged = await call(quoteApi.POST, "POST", { body: { companySlug: b.slug, ...booking({ dropoff: { address: "Mombasa, Kenya", placeKey: placeKey(KAREN.label, KAREN.at) } }), customDistanceKm: 1, pickupCoords: KAREN.at, dropoffCoords: KAREN.at } });
    assert.equal(forged.json.needsQuote, true);
    const own = await call(bookApi.POST, "POST", { body: { companySlug: b.slug, ...booking(), agreedPrice: 1, total: 1 } });
    assert.ok(own.json.total > 100, "A price from the website is ignored");
  });

  await check("B2 the owner sets services and rates, and the website follows", async () => {
    const b = await business();
    const start = (await call(settingsApi.GET, "GET", { as: b.owner })).json.data;
    assert.equal(start.saved, false);
    const s = start.settings;
    s.rates.baseFee = 999; s.rates.taxRate = 0;
    s.services = s.services.map((x: any) => ({ ...x, enabled: ["STANDARD", "FREIGHT"].includes(x.id) }));
    s.autoConfirm = false; s.acceptOnlinePayment = false;
    assert.equal((await call(settingsApi.PUT, "PUT", { as: b.driver, body: s })).status, 403);
    assert.equal((await call(settingsApi.PUT, "PUT", { as: b.owner, body: { ...s, acceptPayOnDelivery: false } })).status, 400);
    assert.equal((await call(settingsApi.PUT, "PUT", { as: b.owner, body: s })).status, 200);
    const info = (await call(infoApi.GET, "GET", { params: { slug: b.slug } })).json;
    assert.deepEqual([info.services.map((x: any) => x.id), info.rates.baseFee, info.payment.online], [["STANDARD", "FREIGHT"], 999, []]);
    assert.equal((await book(b, { serviceType: "EXPRESS" })).status, 400, "Not offered");
    assert.equal((await book(b, { paymentMethod: "ONLINE" })).status, 400);
    const booked = (await book(b)).json;
    assert.equal(booked.status, "REQUESTED", "Waits for approval");
    assert.equal((await act(b, b.dispatcher, booked.deliveryId, { action: "CONFIRM" })).status, 200);
    assert.equal((await row(booked.deliveryId)).status, "CONFIRMED");
  });

  const mpesa = (paid: { ok: boolean }) => (u: string) => {
    if (u.includes("oauth")) return { access_token: "t", expires_in: "3599" };
    if (u.includes("stkpushquery")) return { ResponseCode: "0", ResultCode: paid.ok ? "0" : "1032", ResultDesc: paid.ok ? "ok" : "Cancelled", CheckoutRequestID: "x" };
    if (u.includes("processrequest")) return { ResponseCode: "0", CheckoutRequestID: `ws_${id()}`, MerchantRequestID: id() };
    throw new Error(`unexpected ${u}`);
  };
  await check("B3 an M-Pesa payment confirms the booking from the callback alone, once", async () => {
    const b = await business();
    const booked = (await book(b, { paymentMethod: "ONLINE" })).json;
    assert.equal(booked.status, "PENDING_PAYMENT");
    assert.equal((await assign(b, booked.deliveryId)).status, 409, "Not before it is paid");
    network = mpesa({ ok: true });
    const started = await call(payApi.POST, "POST", { body: { trackingNumber: booked.trackingNumber, method: "MPESA", phoneNumber: "0712345678" } });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    const callback = { Body: { stkCallback: { CheckoutRequestID: started.json.checkoutRequestId, ResultCode: 0, CallbackMetadata: { Item: [{ Name: "Amount", Value: 1 }, { Name: "MpesaReceiptNumber", Value: `R${id().slice(0, 8)}` }] } } } };
    await processMpesaCallback(callback as any, { attempts: 1 });
    await processMpesaCallback(callback as any, { attempts: 1 });
    const d = await row(booked.deliveryId);
    assert.deepEqual([d.status, d.CustomerOrders[0].paymentStatus, d.CustomerOrders[0].status, d.CustomerOrders[0].invoices[0].status, d.CustomerOrders[0].Payment.length], ["CONFIRMED", "COMPLETED", "PROCESSING", "PAID", 1]);
    assert.equal(d.CustomerOrders[0].Payment[0].amount, Math.ceil(booked.total));
    assert.equal((d.customerUpdates as any[]).filter((u) => u.event === "PAYMENT_RECEIVED").length, 1);
    assert.equal((await call(verifyApi.GET, "GET", { query: { provider: "mpesa", reference: booked.trackingNumber } })).json.paid, true);
    assert.equal((await call(payApi.POST, "POST", { body: { trackingNumber: booked.trackingNumber, method: "MPESA", phoneNumber: "0712345678" } })).status, 409, "No second charge");
    assert.equal((await assign(b, booked.deliveryId)).status, 200);
  });
  await check("B4 a refused M-Pesa prompt leaves the booking unpaid", async () => {
    const b = await business();
    const booked = (await book(b, { paymentMethod: "ONLINE" })).json;
    network = mpesa({ ok: false });
    const started = await call(payApi.POST, "POST", { body: { trackingNumber: booked.trackingNumber, method: "MPESA", phoneNumber: "0712345678" } });
    await processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: started.json.checkoutRequestId, ResultCode: 0 } } } as any, { attempts: 1 });
    const d = await row(booked.deliveryId);
    assert.equal(d.status, "PENDING_PAYMENT");
    assert.notEqual(d.CustomerOrders[0].paymentStatus, "COMPLETED");
  });
  await check("B5 a card payment is checked with the gateway, for the right amount, and can be tried again", async () => {
    const b = await business();
    const booked = (await book(b, { paymentMethod: "ONLINE" })).json;
    const sent: any[] = [];
    let charge: any = { status: "abandoned" };
    network = (u, init) => {
      if (u.includes("transaction/initialize")) { const j = JSON.parse(init.body); sent.push(j); return { status: true, data: { authorization_url: "https://pay.test/x", access_code: "a", reference: j.reference } }; }
      if (u.includes("transaction/verify")) return { status: true, data: { ...charge, reference: decodeURIComponent(u.split("/").pop()!) } };
      throw new Error(`unexpected ${u}`);
    };
    const start = () => call(payApi.POST, "POST", { body: { trackingNumber: booked.trackingNumber, method: "PAYSTACK", email: "w@example.com" } });
    assert.equal((await start()).status, 200);
    const second = await start();
    assert.notEqual(sent[0].reference, sent[1].reference, "A gateway refuses a used reference");
    assert.equal(sent[1].amount, booked.total * 100);
    const back = () => call(verifyApi.GET, "GET", { query: { provider: "paystack", reference: second.json.reference } });
    assert.match((await back()).location!, /checkout.*payment=failed/);
    charge = { status: "success", id: 1, amount: 100, currency: "KES" };
    await back();
    assert.equal((await row(booked.deliveryId)).status, "PENDING_PAYMENT", "Too little money confirms nothing");
    charge = { status: "success", id: Number(`9${Date.now()}`), amount: booked.total * 100, currency: "KES" };
    assert.match((await back()).location!, /trackorder.*payment=received/);
    const d = await row(booked.deliveryId);
    assert.deepEqual([d.status, d.CustomerOrders[0].paymentStatus], ["CONFIRMED", "COMPLETED"]);
  });
  await check("B6 staff record a payment and a refund once each, and only when it makes sense", async () => {
    const b = await business();
    const booked = (await book(b)).json;
    const pay = () => act(b, b.dispatcher, booked.deliveryId, { action: "RECORD_PAYMENT", method: "CASH" });
    const both = await Promise.all([pay(), pay()]);
    assert.ok(both.some((r) => r.status === 200));
    assert.equal((await pay()).status, 409);
    assert.equal((await row(booked.deliveryId)).CustomerOrders[0].Payment.filter((p) => p.status === "COMPLETED").length, 1);
    assert.equal((await act(b, b.owner, booked.deliveryId, { action: "RECORD_REFUND" })).status, 409, "Not while it is still going ahead");
    assert.equal((await act(b, b.dispatcher, booked.deliveryId, { action: "CANCEL", reason: "Road closed" })).status, 200);
    assert.match((await until("the refund reminder", () => notices.find((n) => n.title.startsWith("Cancelled:")))).message, /owed a refund/);
    assert.equal((await row(booked.deliveryId)).CustomerOrders[0].invoices[0].status, "PAID", "A paid invoice is not erased by cancelling");
    assert.equal((await act(b, b.dispatcher, booked.deliveryId, { action: "RECORD_REFUND" })).status, 403, "A dispatcher does not handle refunds");
    assert.equal((await act(b, b.owner, booked.deliveryId, { action: "RECORD_REFUND", reference: "BANK-1" })).status, 200);
    const d = await row(booked.deliveryId);
    assert.deepEqual([d.status, d.CustomerOrders[0].paymentStatus, d.CustomerOrders[0].invoices[0].status], ["CANCELLED", "REFUNDED", "CANCELLED"]);
    await until("the refund message", () => mail.find((m) => /we have refunded/.test(m.data.message)));
  });
  await check("B7 the same booking sent twice is saved once", async () => {
    const b = await business();
    const key = id();
    const [one, two] = await Promise.all([book(b, { idempotencyKey: key }), book(b, { idempotencyKey: key })]);
    const third = await book(b, { idempotencyKey: key });
    assert.ok([one, two].some((r) => r.status === 200));
    assert.equal(third.json.duplicate, true);
    assert.equal(await prisma.delivery.count({ where: { companyId: b.id } }), 1);
    const copy = await book(b, {});
    assert.equal(copy.json.duplicate, true);
    assert.equal(copy.json.trackingToken, null, "A copy of someone's details gets no key to their booking");
  });

  /* --------------------------------- C: access --------------------------------- */
  await check("C1 a tracking number shows progress only; the PIN needs the link or the account", async () => {
    const b = await business();
    const me = await person("CONSUMER", null, "Achieng");
    const booked = (await book(b, {}, me)).json;
    const n = booked.trackingNumber;
    const pin = await pinOf(booked.deliveryId);
    for (const as of [undefined, await person("CONSUMER", null, "Stranger"), b.driver]) {
      const r = JSON.stringify((await track(b, n, {}, {}, as)).json);
      for (const secret of [pin, "0712345678", "0722000222", "Baraka Mwangi", "Blue gate", "wanjiku@example.com"]) assert.ok(!r.includes(secret), `${secret} shown to ${as?.name || "a visitor"}`);
    }
    const byPhone = (await track(b, n, {}, { "x-customer-phone": "+254712345678" })).json.data;
    assert.deepEqual([byPhone.isOwner, byPhone.handoverPin, byPhone.token], [true, null, null], "The driver knows the phone number too");
    assert.equal((await track(b, n, {}, {}, me)).json.data.handoverPin, pin);
    const other = (await book(b, { customer: { name: "X", phone: "0755555555" } })).json;
    assert.equal((await track(b, n, { token: other.trackingToken })).json.data.isOwner, false);
    assert.equal((await track(b, n, { token: buildSignedTrackingToken(id(), n) })).json.data.isOwner, false);
    const elsewhere = await business();
    assert.equal((await track(elsewhere, n)).status, 404);
  });
  await check("C2 nobody can complete a delivery without the PIN, by any route", async () => {
    const b = await business();
    const booked = await onTheRoad(b);
    const at = { params: { deliveryId: booked.deliveryId } };
    const deliver = (proof: any) => drive(b.driver, booked.deliveryId, { action: "CONFIRM_DELIVERY", proof: { recipientName: "B", ...proof }, payment: { method: "CASH" } });
    assert.equal((await deliver({ signatureUrl: SIGNATURE })).status, 422);
    assert.equal((await deliver({ otpCode: "0000" })).status, 422);
    assert.equal((await drive(b.driver, booked.deliveryId, { status: "DELIVERED" })).status, 403);
    assert.equal((await call(statusApi.POST, "POST", { as: b.driver, ...at, body: { status: "DELIVERED" } })).status, 422);
    assert.equal((await call(statusApi.POST, "POST", { as: b.driver, ...at, body: { status: "DELIVERED", recipientName: "B" } })).status, 422);
    assert.equal((await call(handoverApi.POST, "POST", { as: b.driver, ...at, body: { overrideReason: "trust me" } })).status, 403);
    assert.equal((await row(booked.deliveryId)).status, "OUT_FOR_DELIVERY");
    const seen = JSON.stringify([(await call(deliveryApi.GET, "GET", { as: b.driver, ...at })).json, (await call(deliveriesApi.GET, "GET", { as: b.driver })).json]);
    assert.ok(!seen.includes(`"${await pinOf(booked.deliveryId)}"`));
    const old = await pinOf(booked.deliveryId);
    assert.equal((await act(b, b.dispatcher, booked.deliveryId, { action: "NEW_PIN" })).status, 200);
    const fresh = await pinOf(booked.deliveryId);
    if (fresh !== old) assert.equal((await deliver({ otpCode: old })).status, 422);
    const stored = JSON.stringify((await row(booked.deliveryId)).customerUpdates);
    assert.ok(stored.includes("{PIN}") && !stored.includes(`PIN: ${fresh}`), "The PIN is not kept in the message log");
    for (let i = 0; i < 8; i++) await deliver({ otpCode: "0001" });
    assert.equal((await deliver({ otpCode: fresh })).status, 429, "Guessing is stopped");
    assert.equal((await call(handoverApi.POST, "POST", { as: b.owner, ...at, body: { recipientName: "B", overrideReason: "Confirmed by phone" } })).status, 200, "A manager may, with a reason");
    assert.equal((await track(b, booked.trackingNumber, { token: booked.trackingToken })).json.data.proofOfDelivery.verifiedByPin, false, "The record says how it was confirmed");
  });
  await check("C3 one business cannot see or touch another's shipments, drivers or vehicles", async () => {
    const [a, b] = [await business(), await business()];
    const booked = (await book(a)).json;
    const at = { params: { deliveryId: booked.deliveryId } };
    assert.equal((await call(shipmentsApi.GET, "GET", { as: b.owner })).json.rows.length, 0);
    assert.equal((await call(deliveryApi.GET, "GET", { as: b.owner, ...at })).status, 404);
    for (const body of [{ action: "CONFIRM" }, { action: "QUOTE", amount: 5 }, { action: "CANCEL", reason: "x" }, { action: "RECORD_PAYMENT", method: "CASH" }, { action: "MESSAGE", to: "CUSTOMER", text: "x" }, { action: "NEW_PIN" }]) {
      assert.equal((await act(b, b.owner, booked.deliveryId, body)).status, 404, body.action);
    }
    assert.equal((await call(shipmentsApi.GET, "GET", { as: b.owner, query: { companyId: a.id } })).status, 403);
    assert.ok([403, 404].includes((await assign(a, booked.deliveryId, b.driver)).status), "Another business's driver");
    assert.ok([403, 404].includes((await call(assignApi.POST, "POST", { as: a.owner, ...at, body: { driverProfileId: a.driver.profile, vehicleId: b.vehicle } })).status), "Another business's vehicle");
    assert.equal((await drive(b.driver, booked.deliveryId, { status: "PICKED_UP" })).status, 404);
    assert.equal((await row(booked.deliveryId)).status, "CONFIRMED");
  });
  await check("C4 drivers do their own work and nothing more", async () => {
    const b = await business();
    const [mine, theirs] = [(await book(b)).json, (await book(b, { customer: { name: "Y", phone: "0766666666" } })).json];
    await assign(b, mine.deliveryId); await assign(b, theirs.deliveryId, b.other);
    assert.deepEqual((await call(shipmentsApi.GET, "GET", { as: b.driver })).json.rows.map((r: any) => r.id), [mine.deliveryId]);
    assert.equal((await call(deliveryApi.GET, "GET", { as: b.driver, params: { deliveryId: theirs.deliveryId } })).status, 404);
    assert.equal((await act(b, b.driver, mine.deliveryId, { action: "CANCEL", reason: "x" })).status, 403);
    assert.equal((await assign(b, theirs.deliveryId, b.driver, b.driver)).status, 403);
    assert.equal((await call(shipmentsApi.POST, "POST", { as: b.driver, body: booking() })).status, 403);
    for (const status of ["CANCELLED", "CONFIRMED", "COMPLETED"]) assert.equal((await drive(b.driver, mine.deliveryId, { status })).status, 403);
    assert.equal((await drive(b.driver, mine.deliveryId, { status: "OUT_FOR_DELIVERY" })).status, 409, "Not before it is collected");
    assert.equal((await drive(b.driver, mine.deliveryId, { action: "CONFIRM_DELIVERY", proof: { recipientName: "B", otpCode: await pinOf(mine.deliveryId) } })).status, 409);
    const colleagues = (await call(driversApi.GET, "GET", { as: b.driver })).json.data;
    assert.ok(colleagues.every((d: any) => d.loginCode === null), "A login code signs its driver in");
    assert.ok((await call(driversApi.GET, "GET", { as: b.dispatcher })).json.data.every((d: any) => d.loginCode));
    const DRIVER = ["logistics.view", "orders.view", "orders.process", "dashboard.view"];
    const open = (page: string) => matchAdminRoutePolicy(`/admin/x/${page}`)!.anyOf.some((p) => DRIVER.includes(p));
    assert.deepEqual(["logistics-billing", "logistics-reports", "logistics-drivers", "logistics-settings"].map(open), [false, false, false, false]);
    assert.deepEqual(["deliveries", "orders", "logistics-tracking", "deliveries-vehicles", "store-transport-fuel-logs"].map(open), [true, true, true, true, true]);
    for (const api of ["deliveries/[deliveryId]/assign", "deliveries/[deliveryId]/shipment", "logistics-settings"]) assert.ok(staffMayCallAdminApi(`/api/admin/${api}`, ["logistics.manage"]), api);
    await prisma.transportDriver.update({ where: { id: b.driver.profile }, data: { status: "SUSPENDED" } });
    assert.equal((await call(driverListApi.GET, "GET", { as: b.driver })).json.deliveries.length, 0);
    assert.equal((await drive(b.driver, mine.deliveryId, { status: "DRIVER_EN_ROUTE_TO_PICKUP" })).status, 403);
  });
  await check("C5 every admin and driver route refuses a visitor and a customer", async () => {
    const b = await business();
    const booked = (await book(b)).json;
    const buyer = await person("CONSUMER", b.id, "Buyer");
    for (const as of [undefined, buyer]) {
      for (const [name, r] of Object.entries({
        shipments: await call(shipmentsApi.GET, "GET", { as }), settings: await call(settingsApi.GET, "GET", { as }), one: await call(deliveryApi.GET, "GET", { as, params: { deliveryId: booked.deliveryId } }),
        action: await act(b, as, booked.deliveryId, { action: "CONFIRM" }), assign: await assign(b, booked.deliveryId, b.driver, as || null), driver: await drive(as, booked.deliveryId, { status: "PICKED_UP" }),
      })) assert.ok([401, 403, 404].includes(r.status), `${name}: ${r.status}`);
    }
  });

  /* ------------------------------- D: reliability ------------------------------- */
  await check("D1 a message a gateway refused is kept and sent later, once", async () => {
    const b = await business();
    mailWorks = false;
    const booked = (await book(b)).json;
    const update = async () => ((await row(booked.deliveryId)).customerUpdates as any[])[0];
    await until("the failed attempt", async () => (await update()).status === "FAILED");
    assert.match((await update()).error, /gateway down/);
    mailWorks = true;
    await prisma.delivery.update({ where: { id: booked.deliveryId }, data: { customerUpdateDueAt: new Date() } });
    await retryShipmentUpdates();
    await retryShipmentUpdates();
    assert.deepEqual([(await update()).status, (await update()).channel, mail.filter((m) => /is confirmed/.test(m.data.message) && m.data.message.includes(booked.trackingNumber)).length], ["SENT", "EMAIL", 1]);
  });
  await check("D2 a second tap changes nothing, and two people cannot move one shipment two ways", async () => {
    const b = await business();
    const booked = await onTheRoad(b);
    const steps = (await row(booked.deliveryId)).tracking.length;
    await drive(b.driver, booked.deliveryId, { status: "OUT_FOR_DELIVERY" });
    assert.equal((await row(booked.deliveryId)).tracking.length, steps);
    const pin = await pinOf(booked.deliveryId);
    const body = { action: "CONFIRM_DELIVERY", proof: { recipientName: "B", otpCode: pin }, payment: { method: "CASH" } };
    await Promise.all([drive(b.driver, booked.deliveryId, body), drive(b.driver, booked.deliveryId, { action: "REPORT_EXCEPTION", exception: { reason: "REFUSED" } })]);
    const d = await row(booked.deliveryId);
    const ends = d.tracking.filter((t) => ["DELIVERED", "FAILED_DELIVERY"].includes(t.status || ""));
    assert.equal(ends.length, 1, "One outcome");
    assert.equal(d.status, ends[0].status);
    // Cash taken at the door is a note in the history, not a second "Delivered".
    const c = await business(), paid = await onTheRoad(c);
    const done = await drive(c.driver, paid.deliveryId, { ...body, proof: { recipientName: "B", otpCode: await pinOf(paid.deliveryId) } });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    const seen = async (query: any = {}) => (await track(c, paid.trackingNumber, query)).json.data.timeline as any[];
    assert.equal((await seen()).filter((t) => t.label === "Delivered").length, 1);
    assert.equal((await seen()).some((t) => t.label === "Update"), false);
    assert.equal((await seen({ token: paid.trackingToken })).some((t) => t.label === "Update" && /Payment of/.test(t.note)), true);
  });
  await check("D3 a phone booking uses the same rates, or the price that was agreed", async () => {
    const b = await business();
    const site = (await book(b)).json.total;
    const desk = await call(shipmentsApi.POST, "POST", { as: b.dispatcher, body: booking({ customer: { name: "Walk in", phone: "0777777777" } }) });
    assert.equal(desk.status, 201, JSON.stringify(desk.json));
    assert.equal(desk.json.data.total, site);
    const agreed = await call(shipmentsApi.POST, "POST", { as: b.dispatcher, body: booking({ customer: { name: "Regular", phone: "0788888888" }, agreedPrice: 450 }) });
    const d = await row(agreed.json.data.id);
    assert.deepEqual([d.totalAmount, d.status, d.CustomerOrders[0].invoices[0].amount, d.proofs.length], [450, "CONFIRMED", 450, 1]);
  });
  await check("D4 a house move keeps its details for the crew", async () => {
    const b = await business();
    const booked = await book(b, { serviceType: "RESIDENTIAL_MOVING", movingDetails: { propertyType: "HOUSE", roomsCount: 4, crewSize: 5, originFloor: 2, packingService: true, inventory: [{ item: "Fridge", qty: 1 }] } });
    assert.equal(booked.status, 200, JSON.stringify(booked.json));
    assert.ok(booked.json.quote.movingCrewFee > 0 && booked.json.quote.stairCarryFee > 0);
    await assign(b, booked.json.deliveryId);
    const job = (await call(driverListApi.GET, "GET", { as: b.driver })).json.deliveries[0];
    assert.deepEqual([job.moving.rooms, job.moving.crew, job.moving.inventory[0].item], [4, 5, "Fridge"]);
  });
  await check("D5 short and older addresses lead to real pages, and invented content is gone", () => {
    for (const [a, p] of [["track", "trackorder"], ["logistics/track", "trackorder"], ["logistics/contact%20us", "contact"], ["delivery/services", "services"], ["products", "services"], ["cart", "services"], ["book", "book"], ["logistics/faq", "helpcenter"]]) {
      assert.equal(logisticsPageFor(a), `/logistics/${p}`, a);
      readFileSync(path.resolve(__dirname, `../app/site/[slug]/logistics/${p}/page.tsx`));
    }
    assert.equal(logisticsPageFor("anything-else"), null);
    assert.equal(logisticsInsteadOfShopPage("/site/abc/products", "abc"), "/logistics/services");
    assert.equal(logisticsInsteadOfShopPage("/site/abc/logistics/services", "abc"), null);
    const read = (f: string) => readFileSync(path.resolve(__dirname, "..", f), "utf8");
    const theme = ["header/Header", "footer/Footer", ...["AbSection", "BookingSection", "CallToActionSection", "NetworkMap", "ProcessTimeline", "ServicesSection", "SocialProofSection", "TeamSection", "WorkShowCase"].map((s) => `body/components/${s}/index`)].map((f) => read(`components/site/layouts/DeliveryLayout/${f}.tsx`)).join("\n");
    assert.doesNotMatch(theme, /99\.4%|98\.7%|Peter Jabuya|Lusingeti|0700 700|IMV-NET|15k|Dispatchers Online 24\/7/);
    assert.doesNotMatch(read("components/admin/StoreDriverDashboard.tsx"), /simulat|base64,signed|base64,captured/i);
    assert.doesNotMatch(read("components/admin/deliveries/DeliveryDetailsDrawer.tsx"), /7492/);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}
run();
