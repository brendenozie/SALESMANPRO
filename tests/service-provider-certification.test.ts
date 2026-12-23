/**
 * tests/service-provider-certification.test.ts
 *
 * The Service Provider lifecycle, customer to business to staff and back, through the real API routes
 * and a real database. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/services_test?replicaSet=rs0" npm run test:services
 *
 * Pass a name pattern to run one group, e.g. "^[A-C]", so groups can run side by side on separate databases.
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

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { syncAuthoritativePayment } from "../lib/payments/syncPayment";
import { expireUnpaidHolds } from "../lib/services/serviceLifecycle";
import { retryCustomerUpdates } from "../lib/services/bookingNotifier";
import { scanAndSendUpcomingBookingReminders } from "../lib/services/bookingReminderNotifier";
import { businessNow, DEFAULT_BOOKING_POLICIES } from "../lib/services/bookingPolicies";
import { getServiceReviews } from "../lib/services/bookingReviews";
import * as bookingsApi from "../app/api/services/bookings/route";
import * as publicApi from "../app/api/services/bookings/public/route";
import * as availabilityApi from "../app/api/services/availability/route";
import * as jobsApi from "../app/api/services/jobcards/route";
import * as schedulesApi from "../app/api/services/schedules/route";
import * as policiesApi from "../app/api/services/policies/route";
import * as queueApi from "../app/api/services/queue/route";
import * as cronApi from "../app/api/cron/services/reminders/route";
import * as quoteApi from "../app/api/services/quote/route";
import * as ordersApi from "../app/api/shop/serviceOrders/route";
import * as verifyApi from "../app/api/payments/verify/route";
import * as listingApi from "../app/api/admin/post-market-list/route";
import * as nextAuth from "next-auth/next";
import { evaluateRouteAccess } from "../lib/route-access/evaluator";
import { canAccessRoute, resolveAuthorizationContext } from "../lib/rbac";
import { readFileSync } from "fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeSectionContainer } from "../lib/website-builder/createThemeSectionAdapter";
import { SERVICES_SECTIONS } from "../lib/website-builder/registry/bookings";
import * as ghubaToggleApi from "../app/api/admin/marketplace-gh/[id]/route";
import * as ghubaStoreApi from "../app/api/ghuba/stores/[slug]/route";
import { getGhubaFeed } from "../lib/ghuba-feed-service";
import { NOT_WEBSITE_ONLY } from "../lib/marketplace/websiteOnly";
import * as myPackagesApi from "../app/api/site/[slug]/me/packages/route";

// Which plan may create listings is a billing rule with its own tests. H1c uses the real one.
import * as limits from "../lib/subscriptions/enforce-limits";
const realLimits = { enforceMarketplaceAccess: limits.enforceMarketplaceAccess, enforceMarketplaceItemLimit: limits.enforceMarketplaceItemLimit };
(limits as any).enforceMarketplaceAccess = async () => ({ allowed: true });
(limits as any).enforceMarketplaceItemLimit = async () => ({ allowed: true });

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
let mailWorks = true;
(EmailService as any).sendEmail = async (m: any) => {
  if (!mailWorks) return { success: false, error: "gateway down" };
  mail.push(m);
  return { success: true, provider: "SMTP" };
};
/** Answers Paystack's verify call in one test. Everything else is blocked. */
let paystack: any = null;
globalThis.fetch = (async (input: any) => {
  if (paystack && /api\.paystack\.co\/transaction\/verify/.test(String(input))) {
    return new Response(JSON.stringify({ status: true, data: paystack }), { status: 200 });
  }
  throw new Error("network blocked in tests");
}) as any;

const id = () => randomBytes(12).toString("hex");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, probe: () => Promise<T | null | undefined | false> | T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const v = await probe();
    if (v) return v;
    await wait(50);
  }
  throw new Error(`Timed out waiting for ${what}`);
}
/** YYYY-MM-DD, `days` ahead on the business calendar. */
const dayAhead = (days: number) => businessNow(DEFAULT_BOOKING_POLICIES, Date.now() + days * 86_400_000).date;
const DAY = dayAhead(3);

async function person(role: string, companyId: string | null, extra: Record<string, any> = {}) {
  const user = id();
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name: extra.name || role, email: `${user}@example.com`, role, isActive: true, authVersion: 1, ...(companyId ? { companyId: { $oid: companyId } } : {}) }],
  });
  const token = await encode({ token: { id: user, sub: user, name: extra.name || role, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token };
}

async function staffMember(companyId: string, name: string, permissions: string[], accessScope: string) {
  const p = await person("STAFF", companyId, { name });
  const role = await prisma.role.create({ data: { name: `${name}-${id()}`, companyId, permissions } as any });
  const profile = await prisma.staffProfile.create({
    data: { userId: p.user, companyId, jobTitle: name, department: "Service", roleId: role.id, accessScope } as any,
  });
  return { ...p, profile: profile.id };
}

async function makeStore(opts: { policies?: any; staff?: boolean; category?: string } = {}) {
  const store = id();
  const owner = await person("ADMIN", store, { name: "Owner" });
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: store }, name: "Shine Services", slug: `s${store}`, category: opts.category || "services", contactEmail: "s@example.com", userId: { $oid: owner.user }, serviceBookingPolicies: { minNoticeMinutes: 0, ...(opts.policies || {}) } }],
  });
  const listing = await prisma.marketplaceListings.create({
    data: {
      companyId: store, name: "Deep Clean", itemType: "SERVICE", subCategory: {}, sellingPrice: 2000, finalPrice: 2000, quantity: 0, duration: "60 mins",
      pricingTiers: [{ name: "Basic", price: 2000, features: [] }, { name: "Premium", price: 5000, features: [] }],
    } as any,
  });
  const s: any = { store, slug: `s${store}`, owner, listing: listing.id };
  if (opts.staff !== false) {
    s.tech = await staffMember(store, "Tech One", ["services.view", "services.manage"], "OWN_RECORDS");
    s.tech2 = await staffMember(store, "Tech Two", ["services.view", "services.manage"], "OWN_RECORDS");
  }
  return s;
}

async function call(handler: any, method: string, opts: { token?: string; body?: any; query?: Record<string, string>; headers?: any; params?: any } = {}) {
  const qs = opts.query ? `?${new URLSearchParams(opts.query)}` : "";
  const req = new NextRequest(`http://localhost/api/test${qs}`, {
    method,
    ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
    headers: { "Content-Type": "application/json", "x-forwarded-for": id(), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}), ...(opts.headers || {}) },
  });
  const res = await handler(req as any, { params: opts.params || {} } as any);
  return { status: res.status, json: await res.json() };
}

const slots = async (s: any, extra: any = {}) =>
  (await call(availabilityApi.GET, "GET", { query: { companyId: s.store, serviceId: s.listing, date: DAY, ...extra } })).json;
const isFree = async (s: any, time: string, extra: any = {}) =>
  Boolean((await slots(s, extra)).slots.find((x: any) => x.startTime === time)?.available);

/** The storefront checkout. */
const checkout = (s: any, extra: any = {}, opts: any = {}) =>
  call(ordersApi.POST, "POST", {
    ...opts,
    body: {
      companyId: s.store, listingId: s.listing, paymentOption: "cod",
      billing: { name: "Wanjiku Kamau", email: "wanjiku@example.com", phone: "0712345678" },
      appointment: { date: DAY, timeSlot: "10:00", ...(extra.appointment || {}) },
      ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== "appointment")),
    },
  });
async function booked(s: any, extra: any = {}) {
  const r = await checkout(s, extra);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return { ...r.json.data.serviceBooking, trackingToken: r.json.data.trackingToken };
}
const load = (bookingId: string) => prisma.serviceBooking.findUniqueOrThrow({ where: { id: bookingId }, include: { jobCards: true, order: { include: { Payment: true } } } }) as any;
const admin = (s: any, body: any, token = s.owner.token) => call(bookingsApi.PATCH, "PATCH", { token, body: { companyId: s.store, ...body } });
const customer = (b: any, action: string, body: any = {}) => call(publicApi.PATCH, "PATCH", { body: { token: b.trackingToken, action, ...body } });
const track = (b: any) => call(publicApi.GET, "GET", { query: { token: b.trackingToken } });

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0, failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  if (only && !only.test(name)) return;
  notices.length = mail.length = 0;
  mailWorks = true;
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${String(e?.stack || e).split("\n").filter((l) => !/node_modules|node:/.test(l)).slice(0, 6).join(" | ").slice(0, 700)}`);
  }
}

async function run() {
  // ---------------------------------------------------------------- A. New customer booking
  await check("A1 customer checks slots, books, is told, and the admin sees every detail", async () => {
    const s = await makeStore();
    assert.ok(await isFree(s, "10:00"));
    const b = await booked(s, { customerInstructions: "Gate code 12", appointment: { locationType: "customer_location", address: "Kilimani 4B" } });
    assert.equal(b.status, "CONFIRMED");
    assert.match(b.bookingReference, /^BK-\d{8}$/);
    const list = await call(bookingsApi.GET, "GET", { token: s.owner.token, query: { companyId: s.store } });
    const row = list.json.data[0];
    assert.deepEqual(
      [row.customerName, row.customerPhone, row.marketplaceListing.name, row.startTime, row.endTime, row.serviceLocationType, row.serviceAddress, row.customerInstructions, row.totalAmount, row.paymentStatus],
      ["Wanjiku Kamau", "0712345678", "Deep Clean", "10:00", "11:00", "CUSTOMER_LOCATION", "Kilimani 4B", "Gate code 12", 2000, "PENDING"]
    );
    assert.ok(notices.some((n) => /New Service Booking/.test(n.title) && n.recipientPolicy.type === "COMPANY_ADMINS"));
    const sent = await until("confirmation", () => mail.find((m) => /is confirmed/.test(m.data.message)));
    assert.match(sent.data.actionUrl, /trackorder\?token=/);
    const seen = await track(b);
    assert.deepEqual([seen.json.data.booking.status, seen.json.data.booking.balanceDue], ["CONFIRMED", 2000]);
  });
  await check("A2 a service has no stock: it can be booked again and stays on sale", async () => {
    const s = await makeStore();
    await booked(s);
    await booked(s, { appointment: { timeSlot: "12:00" } });
    const l = await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: s.listing } });
    assert.deepEqual([l.isAvailable, l.quantity], [true, 0]);
  });
  await check("A3 a package costs its own price, and a made-up price or package is ignored or refused", async () => {
    const s = await makeStore();
    const base = await booked(s, { price: 1, totalPrice: 1 });
    assert.equal(base.totalAmount, 2000);
    const premium = await booked(s, { tierId: "Premium", appointment: { timeSlot: "12:00" } });
    assert.equal(premium.totalAmount, 5000);
    const fake = await checkout(s, { tierId: "Free", appointment: { timeSlot: "14:00" } });
    assert.equal(fake.status, 400, JSON.stringify(fake.json));
  });
  await check("A4 extras add their price and their time", async () => {
    const s = await makeStore({ staff: false });
    const extra = await prisma.serviceAddon.create({ data: { companyId: s.store, name: "Oven", price: 500, durationMinutes: 30 } as any });
    const b = await booked(s, { selectedAddons: [{ addonId: extra.id }] });
    assert.deepEqual([b.totalAmount, b.endTime], [2500, "11:30"]);
    assert.equal(await isFree(s, "11:00"), false);
  });
  await check("A5 times that cannot be booked are refused with a reason", async () => {
    const closed = dayAhead(4);
    const s = await makeStore({ policies: { closedDates: [closed], minNoticeMinutes: 24 * 60 } });
    for (const [appointment, why] of [
      [{ date: dayAhead(-1) }, /no longer|passed/i],
      [{ date: closed }, /closed/i],
      [{ timeSlot: "05:00" }, /no longer available/i],
      [{ timeSlot: "17:30" }, /no longer available/i],
      [{ date: dayAhead(0) }, /no longer available|too soon/i],
      [{ timeSlot: "lunchtime" }, /date and time|valid start time/i],
    ] as any) {
      const r = await checkout(s, { appointment });
      assert.ok(r.status >= 400 && r.status < 500, JSON.stringify([appointment, r]));
      assert.match(r.json.error, why);
      const direct = await call(bookingsApi.POST, "POST", { body: { companyId: s.store, marketplaceListingId: s.listing, customerName: "A", customerPhone: "0712345678", bookingDate: appointment.date || DAY, startTime: appointment.timeSlot || "10:00", durationMinutes: 1, endTime: "00:01" } });
      assert.ok(direct.status >= 400 && direct.status < 500, "direct API must refuse too: " + JSON.stringify([appointment, direct]));
    }
    assert.equal(await prisma.serviceBooking.count({ where: { companyId: s.store } }), 0);
    assert.equal(await prisma.customerOrder.count({ where: { companyId: s.store, status: { not: "CANCELLED" } } }), 0);
  });

  await check("A6 a time window from another theme is read as its start time", async () => {
    const b = await booked(await makeStore(), { appointment: { timeSlot: "02:00 PM - 04:30 PM" } });
    assert.deepEqual([b.startTime, b.endTime], ["14:00", "15:00"]);
  });
  await check("A7 the quoted price is the price charged", async () => {
    const s = await makeStore();
    const extra = await prisma.serviceAddon.create({ data: { companyId: s.store, name: "Oven", price: 500, durationMinutes: 30 } as any });
    const q = await call(quoteApi.GET, "GET", { query: { companyId: s.store, serviceId: s.listing, tierId: "Premium", addons: extra.id } });
    assert.equal(q.status, 200, JSON.stringify(q.json));
    const b = await booked(s, { tierId: "Premium", selectedAddons: [{ addonId: extra.id }] });
    assert.deepEqual([q.json.data.total, q.json.data.durationMinutes, q.json.data.packages.length], [b.totalAmount, 90, 2]);
  });

  // ---------------------------------------------------------------- B. Admin approval
  await check("B1 the admin approves and assigns; the staff member and the customer both see it", async () => {
    const s = await makeStore({ policies: { confirmationMode: "MANUAL" } });
    const b = await booked(s);
    assert.equal(b.status, "PENDING_APPROVAL");
    const r = await admin(s, { id: b.id, status: "CONFIRMED", assignedStaffId: s.tech.profile });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const mine = await call(bookingsApi.GET, "GET", { token: s.tech.token, query: { companyId: s.store } });
    assert.deepEqual(mine.json.data.map((x: any) => x.id), [b.id]);
    const seen = await track(b);
    assert.deepEqual([seen.json.data.booking.status, seen.json.data.booking.staffName], ["CONFIRMED", "Tech One"]);
    await until("staff notice", () => notices.find((n) => n.recipientPolicy.userIds?.includes(s.tech.user) && /assigned/.test(n.title)));
    await until("customer approval", () => mail.find((m) => /is confirmed/.test(m.data.message)));
  });
  await check("B2 assignment respects shifts, breaks, leave and existing work", async () => {
    const s = await makeStore();
    const dow = new Date(`${DAY}T00:00:00Z`).getUTCDay();
    const shift = await call(schedulesApi.POST, "POST", { token: s.owner.token, body: { companyId: s.store, staffId: s.tech.profile, schedules: [{ dayOfWeek: dow, startTime: "09:00", endTime: "13:00", breakStart: "11:00", breakEnd: "11:30" }] } });
    assert.equal(shift.status, 200, JSON.stringify(shift.json));
    const a = await booked(s);
    assert.equal((await admin(s, { id: a.id, assignedStaffId: s.tech.profile })).status, 200);
    const same = await booked(s);
    assert.match((await admin(s, { id: same.id, assignedStaffId: s.tech.profile })).json.error, /already booked/);
    const late = await booked(s, { appointment: { timeSlot: "14:00" } });
    assert.match((await admin(s, { id: late.id, assignedStaffId: s.tech.profile })).json.error, /09:00 to 13:00/);
    const lunch = await booked(s, { appointment: { timeSlot: "11:00" } });
    assert.match((await admin(s, { id: lunch.id, assignedStaffId: s.tech.profile })).json.error, /break/);
    await prisma.staffLeave.create({ data: { userId: s.tech2.user, companyId: s.store, leaveType: "ANNUAL", startDate: new Date(`${DAY}T00:00:00Z`), endDate: new Date(`${DAY}T00:00:00Z`), status: "APPROVED" } as any });
    assert.match((await admin(s, { id: late.id, assignedStaffId: s.tech2.profile })).json.error, /not available/);
    const other = await makeStore();
    assert.equal((await admin(s, { id: late.id, assignedStaffId: other.tech.profile })).status, 409, "another company's staff");
  });
  await check("B3 front desk bookings keep their price, items and walk-in flag", async () => {
    const s = await makeStore();
    const r = await call(bookingsApi.POST, "POST", {
      token: s.owner.token,
      body: { companyId: s.store, customerName: "Walk In", customerPhone: "0700111222", bookingDate: DAY, startTime: "10:00", isWalkIn: true, items: [{ title: "Trim", unitPrice: 300, durationMinutes: 20 }, { title: "Wash", unitPrice: 200, durationMinutes: 10 }] },
    });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const b = await load(r.json.data.id);
    assert.deepEqual([b.isWalkIn, b.totalAmount, b.durationMinutes, b.channel, b.auditHistory[0].actorId], [true, 500, 30, "POS", s.owner.user]);
  });

  // ---------------------------------------------------------------- C. Staff completes the work
  await check("C1 staff starts, works the job card and completes it; admin and customer agree", async () => {
    const s = await makeStore();
    const b = await booked(s, { customerInstructions: "Mind the cat" });
    await admin(s, { id: b.id, assignedStaffId: s.tech.profile });
    assert.equal((await admin(s, { id: b.id, status: "IN_PROGRESS" }, s.tech.token)).status, 200);
    const jobs = await call(jobsApi.GET, "GET", { token: s.tech.token, query: { companyId: s.store, includeMeta: "true" } });
    assert.equal(jobs.json.data.length, 1);
    const card = jobs.json.data[0];
    assert.deepEqual([card.stage, card.diagnosticFindings, card.assignedStaffId, card.finalAmount], ["INTAKE", "Mind the cat", s.tech.profile, 2000]);
    const dup = await call(jobsApi.POST, "POST", { token: s.owner.token, body: { companyId: s.store, bookingId: b.id, customerName: "x", customerPhone: "0712345678" } });
    assert.deepEqual([dup.json.alreadyExists, dup.json.data.id], [true, card.id]);
    const patch = (body: any) => call(jobsApi.PATCH, "PATCH", { token: s.tech.token, body: { companyId: s.store, id: card.id, ...body } });
    assert.equal((await patch({ stage: "QUALITY_CONTROL", inspectionNotes: "Kitchen done" })).status, 200);
    assert.equal((await track(b)).json.data.booking.status, "IN_PROGRESS");
    const done = await patch({ stage: "COMPLETED" });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    const final = await load(b.id);
    assert.deepEqual([final.status, final.jobCards[0].stage], ["COMPLETED", "COMPLETED"]);
    assert.equal((await track(b)).json.data.booking.status, "COMPLETED");
    await until("completion message", () => mail.find((m) => /is complete/.test(m.data.message)));
  });
  await check("C2 booking and job card never disagree: complete or cancel either one", async () => {
    const s = await makeStore();
    const a = await booked(s);
    await admin(s, { id: a.id, status: "CHECKED_IN" });
    await admin(s, { id: a.id, status: "COMPLETED" });
    assert.equal((await load(a.id)).jobCards[0].stage, "COMPLETED");
    const c = await booked(s, { appointment: { timeSlot: "12:00" } });
    await admin(s, { id: c.id, status: "CHECKED_IN" });
    const card = (await load(c.id)).jobCards[0];
    const r = await call(jobsApi.PATCH, "PATCH", { token: s.owner.token, body: { companyId: s.store, id: card.id, stage: "CANCELLED" } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal((await load(c.id)).status, "CANCELLED");
    assert.ok(await isFree(s, "12:00"));
    const d = await booked(s, { appointment: { timeSlot: "14:00" } });
    const made = await Promise.all([1, 2, 3].map(() => call(jobsApi.POST, "POST", { token: s.owner.token, body: { companyId: s.store, bookingId: d.id, customerName: "x", customerPhone: "0712345678" } })));
    assert.equal(new Set(made.map((m) => m.json.data.id)).size, 1, "one card however many clicks");
  });
  await check("C3 quote: the customer approves only what is waiting, and can review only finished work", async () => {
    const s = await makeStore();
    const b = await booked(s);
    await admin(s, { id: b.id, status: "CHECKED_IN" });
    assert.equal((await customer(b, "APPROVE_QUOTE")).status, 409);
    const card = (await load(b.id)).jobCards[0];
    const quote = await call(jobsApi.PATCH, "PATCH", { token: s.owner.token, body: { companyId: s.store, id: card.id, action: "CREATE_QUOTATION", amount: 3500 } });
    assert.equal(quote.status, 201, JSON.stringify(quote.json));
    assert.equal((await customer(b, "REVIEW", { rating: 5 })).status, 409);
    const yes = await customer(b, "APPROVE_QUOTE");
    assert.equal(yes.status, 200, JSON.stringify(yes.json));
    assert.deepEqual([yes.json.data.jobCard.stage, yes.json.data.booking.status, yes.json.data.booking.balanceDue], ["IN_REPAIR", "IN_PROGRESS", 3500]);
    await admin(s, { id: b.id, status: "COMPLETED" });
    assert.equal((await customer(b, "REVIEW", { rating: 4, comment: "Spotless" })).json.data.booking.review.rating, 4);
    const reviews = await getServiceReviews(s.store, s.listing);
    assert.deepEqual([reviews.average, reviews.count, reviews.latest[0].name], [4, 1, "Wanjiku K."]);
  });

  // ---------------------------------------------------------------- D. Payment
  /** An online checkout, stopped where the customer leaves for the gateway. */
  async function heldBooking(s: any, minutes = 30) {
    const order = await prisma.customerOrder.create({ data: { companyId: s.store, name: "Wanjiku", email: "w@example.com", phone: "0712345678", totalPrice: 2000, totalFinalPrice: 2000, paymentStatus: "INITIATED", trackingNumber: `T-${id()}`, items: { create: [{ marketplaceListingId: s.listing, quantity: 1, price: 2000, totalPrice: 2000 }] } } as any });
    const { createAuthoritativeServiceBooking } = await import("../lib/services/serviceLifecycle");
    const { booking } = await createAuthoritativeServiceBooking({ companyId: s.store, marketplaceListingId: s.listing, orderId: order.id, customerName: "Wanjiku", customerPhone: "0712345678", customerEmail: "w@example.com", bookingDate: DAY, startTime: "10:00", initialStatus: "AWAITING_DEPOSIT", holdExpiresAt: new Date(Date.now() + minutes * 60_000), depositRequired: true, depositAmount: 2000, totalAmount: 2000 });
    return { order, booking: booking as any };
  }
  const pay = (s: any, order: any, tx: string) => syncAuthoritativePayment({ orderId: order.id, companyId: s.store, transactionId: tx, amount: 2000, provider: "PAYSTACK", status: "COMPLETED", metadata: { ownership: "MERCHANT_MANAGED" } });

  await check("C4 a visit booked from a paid package obeys the diary, and cancelling gives the visit back", async () => {
    const s = await makeStore();
    const buyer = await person("CUSTOMER", null, { name: "Buyer" });
    const visits = async (units: number) => {
      const cp = await prisma.customerPackage.create({
        data: { companyId: s.store, storePackageId: id(), orderId: id(), userId: buyer.user, customerName: "Buyer", customerPhone: "0712345678", packageType: "SERVICE_PACKAGE", packageName: "Visits", voucherCode: `PKG-${id()}`, status: "ACTIVE", packageSnapshot: {}, idempotencyKey: id() } as any,
      });
      const ent = await prisma.packageEntitlement.create({
        data: { customerPackageId: cp.id, companyId: s.store, targetId: s.listing, title: "Deep Clean", totalUnits: units, remainingUnits: units } as any,
      });
      return { cp, ent };
    };
    const { cp, ent } = await visits(1);
    const real = (nextAuth as any).getServerSession;
    (nextAuth as any).getServerSession = async () => ({ user: { id: buyer.user, name: "Buyer", email: "buyer@example.com" } });
    try {
      const book = async (startTime: string) => {
        const res = await myPackagesApi.POST(
          new Request("http://localhost/api/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerPackageId: cp.id, entitlementId: ent.id, bookingDate: DAY, startTime }) }),
          { params: Promise.resolve({ slug: s.slug }) }
        );
        return { status: res.status, json: await res.json() };
      };
      const left = async () => (await prisma.packageEntitlement.findUniqueOrThrow({ where: { id: ent.id } })).remainingUnits;
      await booked(s);
      await booked(s, { billing: { name: "Second", email: "second@example.com", phone: "0722222222" } });
      assert.equal((await book("10:00")).status, 409, "a full slot is refused");
      assert.equal((await book("03:00")).status, 409, "outside opening hours is refused");
      assert.equal(await left(), 1, "a refused booking costs nothing");

      const ok = await book("14:00");
      assert.equal(ok.json.success, true, JSON.stringify(ok.json));
      const b = await load(ok.json.data.booking.id);
      assert.deepEqual([b.status, b.startTime, b.endTime, b.totalAmount, b.paymentStatus, await left()], ["CONFIRMED", "14:00", "15:00", 0, "COMPLETED", 0]);
      assert.equal((await book("16:00")).json.success, false, "no visits left");

      assert.equal((await admin(s, { id: b.id, status: "CANCELLED", reason: "Closed" })).status, 200);
      assert.equal(await left(), 1);
      assert.equal((await prisma.customerPackage.findUniqueOrThrow({ where: { id: cp.id } })).status, "PARTIALLY_REDEEMED");
      const race = await Promise.all([book("15:00"), book("16:00")]);
      assert.equal(race.filter((r) => r.json.success).length, 1, "one visit cannot be used twice");
      assert.equal(await prisma.serviceBooking.count({ where: { customerPackageId: cp.id, status: "CONFIRMED" } }), 1);
    } finally {
      (nextAuth as any).getServerSession = real;
    }
  });

  await check("D1 online: the slot is held, not confirmed, until the gateway confirms the money", async () => {
    const s = await makeStore({ staff: false });
    const { order, booking } = await heldBooking(s);
    assert.deepEqual([booking.status, booking.paymentStatus, booking.depositPaid], ["AWAITING_DEPOSIT", "PENDING", false]);
    assert.equal(await isFree(s, "10:00"), false);
    const tx = `PS-${id()}`;
    await pay(s, order, tx);
    await pay(s, order, tx); // the gateway repeats itself
    const b = await load(booking.id);
    assert.deepEqual([b.status, b.paymentStatus, b.amountPaid, b.order.paymentStatus, b.order.Payment.length], ["CONFIRMED", "COMPLETED", 2000, "COMPLETED", 1]);
    await until("confirmation", () => mail.find((m) => /is confirmed/.test(m.data.message)));
    assert.equal(mail.filter((m) => /is confirmed/.test(m.data.message)).length, 1);
  });
  await check("D1b returning from Paystack confirms the booking, and a short payment does not", async () => {
    process.env.PAYSTACK_SECRET_KEY = "test-only";
    const s = await makeStore({ staff: false });
    const { order, booking } = await heldBooking(s);
    const back = async (amount: number) => {
      paystack = { id: `90${Date.now()}`, status: "success", amount: amount * 100, reference: order.trackingNumber };
      const req = new NextRequest(`http://localhost/api/payments/verify?provider=paystack&reference=${order.trackingNumber}`, { headers: { "x-forwarded-for": id() } });
      const res = await verifyApi.GET(req as any);
      paystack = null;
      return res.headers.get("location") || "";
    };
    assert.match(await back(1), /failed/);
    assert.equal((await load(booking.id)).status, "AWAITING_DEPOSIT");
    assert.match(await back(2000), /trackorder\?token=/);
    const b = await load(booking.id);
    assert.deepEqual([b.status, b.paymentStatus, b.order.paymentStatus], ["CONFIRMED", "COMPLETED", "COMPLETED"]);
  });
  await check("D2 an unpaid hold runs out and frees the slot; paying late never double-books", async () => {
    const s = await makeStore({ staff: false });
    const { order, booking } = await heldBooking(s, -1);
    assert.ok(await isFree(s, "10:00"), "a stale hold must not block");
    const winner = await booked(s);
    assert.ok((await expireUnpaidHolds()).expired >= 1);
    assert.equal((await load(booking.id)).status, "EXPIRED");
    await pay(s, order, `PS-${id()}`);
    const late = await load(booking.id);
    assert.deepEqual([late.status, late.amountPaid], ["PENDING_APPROVAL", 2000]);
    assert.equal((await load(winner.id)).status, "CONFIRMED");
    assert.ok(notices.some((n) => /needs a decision/.test(n.title)));
  });
  await check("D3 a gateway that cannot start leaves no booking, no hold and no open order", async () => {
    const s = await makeStore({ staff: false });
    const r = await checkout(s, { paymentOption: "paystack" });
    assert.equal(r.status, 502, JSON.stringify(r.json));
    assert.ok(await isFree(s, "10:00"));
    assert.equal(await prisma.customerOrder.count({ where: { companyId: s.store, status: { not: "CANCELLED" } } }), 0);
  });
  await check("D4 cash recorded by the admin is paid once, reported, and never becomes payable to the store", async () => {
    const s = await makeStore();
    const b = await booked(s);
    const r = await Promise.all([1, 2].map(() => admin(s, { id: b.id, paymentStatus: "COMPLETED", paymentMethod: "CASH" })));
    assert.ok(r.some((x) => x.status === 200), JSON.stringify(r.map((x) => x.json)));
    const done = await load(b.id);
    assert.deepEqual([done.paymentStatus, done.amountPaid, done.order.paymentStatus, done.order.Payment.filter((p: any) => p.status === "COMPLETED").length], ["COMPLETED", 2000, "COMPLETED", 1]);
    assert.equal(await prisma.payment.count({ where: { companyId: s.store, status: "COMPLETED" } }), 1);
    assert.equal(await prisma.storeSettlementBalance.count({ where: { companyId: s.store } }), 0);
    assert.equal((await track(b)).json.data.booking.balanceDue, 0);
    assert.equal((await admin(s, { id: b.id, paymentStatus: "REFUNDED" })).status, 400);
  });
  await check("D5 M-Pesa balance: only a payment made for this booking counts, once", async () => {
    const s = await makeStore();
    const b = await booked(s);
    const b2 = await booked(s, { appointment: { timeSlot: "12:00" } });
    const stk = (ref: string, amount: number, status = "COMPLETED") =>
      prisma.posMpesaTransaction.create({ data: { checkoutRequestId: `ws_${id()}`, companyId: s.store, phone: "254712345678", amount, accountReference: ref, status, mpesaReceiptNumber: `R${id().slice(0, 9).toUpperCase()}` } });
    const foreign = await stk("POS-ORDER", 2000);
    assert.equal((await customer(b, "SETTLE_BALANCE", { checkoutRequestId: foreign.checkoutRequestId })).status, 404);
    const pending = await stk(b.bookingReference, 2000, "PENDING");
    assert.equal((await customer(b, "SETTLE_BALANCE", { checkoutRequestId: pending.checkoutRequestId })).status, 402);
    const part = await stk(b.bookingReference, 500);
    const half = await customer(b, "SETTLE_BALANCE", { checkoutRequestId: part.checkoutRequestId });
    assert.equal(half.status, 200, JSON.stringify(half.json));
    assert.deepEqual([half.json.data.booking.amountPaid, half.json.data.booking.balanceDue, half.json.data.booking.paymentStatus], [500, 1500, "PENDING"]);
    await customer(b, "SETTLE_BALANCE", { checkoutRequestId: part.checkoutRequestId });
    assert.equal((await load(b.id)).amountPaid, 500, "the same payment again adds nothing");
    assert.equal((await customer(b2, "SETTLE_BALANCE", { checkoutRequestId: part.checkoutRequestId })).status, 404);
    const rest = await stk(b.bookingReference, 1500);
    assert.deepEqual((({ balanceDue, paymentStatus }) => [balanceDue, paymentStatus])((await customer(b, "SETTLE_BALANCE", { checkoutRequestId: rest.checkoutRequestId })).json.data.booking), [0, "COMPLETED"]);
  });
  await check("D6 a refund shows on the booking", async () => {
    const s = await makeStore();
    const b = await booked(s);
    await admin(s, { id: b.id, paymentStatus: "COMPLETED", paymentMethod: "CASH" });
    const { orderId } = await load(b.id);
    await syncAuthoritativePayment({ orderId, companyId: s.store, transactionId: `RF-${id()}`, amount: 2000, provider: "CASH", status: "REFUNDED", metadata: { ownership: "MERCHANT_MANAGED" } });
    const r = await load(b.id);
    assert.deepEqual([r.paymentStatus, r.amountPaid], ["REFUNDED", 0]);
  });
  await check("D7 POS settles an existing booking, and walk-ins do not clash with each other", async () => {
    const s = await makeStore({ category: "barbershop" });
    const b = await booked(s);
    const pos = (extra: any) => call(ordersApi.POST, "POST", { token: s.owner.token, body: { companyId: s.store, source: "POS", channel: "POS", paymentOption: "cash", name: "Guest", phone: "0700000000", items: [{ marketplaceListingId: s.listing, quantity: 1 }], totalPrice: 2000, ...extra } });
    const settled = await pos({ jobCardId: b.id });
    assert.equal(settled.status, 201, JSON.stringify(settled.json));
    assert.equal((await load(b.id)).paymentStatus, "COMPLETED");
    assert.equal(await prisma.customerOrder.count({ where: { companyId: s.store, status: "PENDING" } }), 0, "no unpaid leftovers");
    assert.equal((await pos({ jobCardId: b.id })).status, 409, "not charged twice");
    const walkIns = [await pos({ isWalkIn: true }), await pos({ isWalkIn: true }), await pos({ isWalkIn: true })];
    for (const w of walkIns) assert.ok(w.json.data.serviceBooking && !w.json.data.bookingWarning, JSON.stringify(w.json));
    const guest = await checkout(s, { jobCardId: b.id, appointment: { timeSlot: "15:00" } });
    assert.equal(guest.status, 403, "a guest cannot settle a job card");
  });

  // ---------------------------------------------------------------- E. Rescheduling
  await check("E1 a customer moves a booking: old time freed, new time held, everyone told", async () => {
    const s = await makeStore({ staff: false });
    const b = await booked(s);
    const blocker = await booked(s, { appointment: { timeSlot: "14:00" } });
    assert.equal((await customer(b, "RESCHEDULE", { newDate: DAY, newStartTime: "14:30" })).status, 409, "overlaps 14:00 to 15:00");
    assert.equal((await customer(b, "RESCHEDULE", { newDate: DAY, newStartTime: "22:00" })).status, 409);
    assert.equal((await customer(b, "RESCHEDULE", { newDate: DAY, newStartTime: "10:30" })).status, 200, "may overlap its own old time");
    const r = await customer(b, "RESCHEDULE", { newDate: DAY, newStartTime: "16:00" });
    assert.deepEqual([r.json.data.booking.startTime, r.json.data.booking.endTime, r.json.data.booking.status], ["16:00", "17:00", "CONFIRMED"]);
    assert.deepEqual([await isFree(s, "10:00"), await isFree(s, "16:00")], [true, false]);
    assert.ok(notices.some((n) => n.title === "Booking moved"));
    await until("moved message", () => mail.find((m) => /has moved to/.test(m.data.message)));
    assert.equal((await load(blocker.id)).startTime, "14:00");
  });
  await check("E2 with approval on, the business can accept the new time or keep the old one", async () => {
    const s = await makeStore({ policies: { confirmationMode: "MANUAL" } });
    const b = await booked(s);
    await customer(b, "RESCHEDULE", { newDate: DAY, newStartTime: "12:00" });
    assert.equal((await load(b.id)).status, "PENDING_APPROVAL", "moving must not approve");
    await admin(s, { id: b.id, status: "CONFIRMED" });
    assert.equal((await customer(b, "RESCHEDULE", { newDate: DAY, newStartTime: "15:00" })).json.data.booking.status, "RESCHEDULE_REQUESTED");
    const no = await admin(s, { id: b.id, action: "DECLINE_RESCHEDULE" });
    assert.equal(no.status, 200, JSON.stringify(no.json));
    const kept = await load(b.id);
    assert.deepEqual([kept.status, kept.startTime], ["CONFIRMED", "12:00"]);
  });
  await check("E3 rescheduling an unpaid booking does not skip its payment", async () => {
    const s = await makeStore({ staff: false });
    const { booking } = await heldBooking(s);
    const r = await call(publicApi.PATCH, "PATCH", { body: { bookingReference: booking.bookingReference, phone: "+254712345678", companyId: s.store, action: "RESCHEDULE", newDate: DAY, newStartTime: "12:00" } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const b = await load(booking.id);
    assert.deepEqual([b.status, b.startTime], ["AWAITING_DEPOSIT", "12:00"]);
    assert.ok(b.holdExpiresAt, "the hold still runs out");
  });

  // ---------------------------------------------------------------- F. Cancellation
  await check("F1 cancelling frees the slot, closes the unpaid order and tells both sides", async () => {
    const s = await makeStore({ staff: false });
    const b = await booked(s);
    assert.equal((await customer(b, "CANCEL")).json.data.booking.status, "CANCELLED");
    assert.ok(await isFree(s, "10:00"));
    assert.equal((await load(b.id)).order.status, "CANCELLED");
    assert.ok(notices.some((n) => n.title === "Booking cancelled"));
    await until("cancel message", () => mail.find((m) => /has been cancelled/.test(m.data.message)));
    assert.equal((await customer(b, "CANCEL")).status, 200, "repeating is harmless");
    assert.equal((await customer(b, "RESCHEDULE", { newDate: DAY, newStartTime: "12:00" })).status, 409);
  });
  await check("F2 the business's cancellation rules are enforced", async () => {
    const off = await makeStore({ policies: { allowCustomerCancel: false } });
    assert.equal((await customer(await booked(off), "CANCEL")).status, 403);
    const cutoff = await makeStore({ policies: { changeCutoffHours: 24 * 7 } });
    const b = await booked(cutoff);
    assert.equal((await customer(b, "CANCEL")).status, 409);
    assert.equal((await track(b)).json.data.policies.allowCustomerCancel, false, "and the button is not offered");
    assert.equal((await admin(cutoff, { id: b.id, status: "CANCELLED", reason: "Burst pipe" })).status, 200);
    await until("reason", () => mail.find((m) => /Burst pipe/.test(m.data.message)));
  });
  await check("F3 cancelling a paid booking keeps the payment and asks for a refund decision", async () => {
    const s = await makeStore();
    const b = await booked(s);
    await admin(s, { id: b.id, paymentStatus: "COMPLETED", paymentMethod: "CASH" });
    await customer(b, "CANCEL");
    const r = await load(b.id);
    assert.deepEqual([r.status, r.paymentStatus, r.order.paymentStatus], ["CANCELLED", "COMPLETED", "COMPLETED"]);
    assert.ok(notices.some((n) => /decide on a refund/.test(n.message)));
  });

  // ---------------------------------------------------------------- G. Unauthorized access
  await check("G1 another business cannot read or change anything", async () => {
    const s = await makeStore();
    const evil = await makeStore();
    const b = await booked(s);
    await admin(s, { id: b.id, status: "CHECKED_IN" });
    const card = (await load(b.id)).jobCards[0];
    const t = evil.owner.token;
    for (const api of [bookingsApi, jobsApi, schedulesApi, queueApi, policiesApi]) {
      assert.equal((await call(api.GET, "GET", { token: t, query: { companyId: s.store } })).status, 403);
      assert.equal((await call(api.GET, "GET", { query: { companyId: s.store } })).status, 401);
    }
    assert.equal((await admin(s, { id: b.id, status: "CANCELLED" }, t)).status, 403);
    assert.equal((await call(bookingsApi.PATCH, "PATCH", { token: t, body: { id: b.id, status: "CANCELLED" } })).status, 404);
    assert.equal((await call(jobsApi.PATCH, "PATCH", { token: t, body: { id: card.id, stage: "CANCELLED" } })).status, 404);
    assert.equal((await load(b.id)).status, "CHECKED_IN");
  });
  await check("G2 a customer account of the same store sees no business data", async () => {
    const s = await makeStore();
    await booked(s);
    const c = await person("CONSUMER", s.store);
    for (const api of [bookingsApi, jobsApi, schedulesApi, queueApi, policiesApi]) {
      const r = await call(api.GET, "GET", { token: c.token, query: { companyId: s.store } });
      assert.equal(r.status, 403, JSON.stringify(r.json));
    }
    const free = await call(bookingsApi.POST, "POST", { token: c.token, body: { companyId: s.store, marketplaceListingId: s.listing, customerName: "Me", customerPhone: "0712345678", bookingDate: DAY, startTime: "12:00", totalAmount: 0, basePrice: 1, depositPaid: true, isWalkIn: true, orderId: id() } });
    assert.equal(free.status, 201, JSON.stringify(free.json));
    const b = await load(free.json.data.id);
    assert.deepEqual([b.totalAmount, b.depositPaid, b.isWalkIn, b.orderId, b.paymentStatus], [2000, false, false, null, "PENDING"]);
    assert.equal(free.json.data.auditHistory, undefined);
  });
  await check("G3 technicians see and change only their own work, and not money or assignment", async () => {
    const s = await makeStore();
    const mine = await booked(s);
    const theirs = await booked(s);
    await admin(s, { id: mine.id, assignedStaffId: s.tech.profile, status: "CHECKED_IN" });
    await admin(s, { id: theirs.id, assignedStaffId: s.tech2.profile, status: "CHECKED_IN" });
    const list = await call(bookingsApi.GET, "GET", { token: s.tech.token, query: { companyId: s.store } });
    assert.deepEqual(list.json.data.map((x: any) => x.id), [mine.id]);
    const jobs = await call(jobsApi.GET, "GET", { token: s.tech.token, query: { companyId: s.store, includeMeta: "true" } });
    assert.equal(jobs.json.data.length, 1);
    assert.deepEqual([jobs.json.workspaceMeta.bookingsList.length, jobs.json.workspaceMeta.staffList.length], [1, 1]);
    assert.equal((await admin(s, { id: theirs.id, status: "COMPLETED" }, s.tech.token)).status, 404);
    for (const body of [{ status: "CANCELLED" }, { assignedStaffId: s.tech2.profile }, { newStartTime: "15:00" }, { paymentStatus: "COMPLETED" }]) {
      assert.equal((await admin(s, { id: mine.id, ...body }, s.tech.token)).status, 403, JSON.stringify(body));
    }
    const card = jobs.json.data[0];
    assert.equal((await call(jobsApi.PATCH, "PATCH", { token: s.tech.token, body: { companyId: s.store, id: card.id, finalAmount: 1 } })).status, 403);
    assert.equal((await call(schedulesApi.POST, "POST", { token: s.tech.token, body: { companyId: s.store, staffId: s.tech.profile, schedules: [] } })).status, 403);
  });
  await check("G4 a booking cannot be looked up by guessing, and wrong answers look the same", async () => {
    const s = await makeStore();
    const b = await booked(s);
    const look = (ref: string, phone: string) => call(publicApi.GET, "GET", { query: { ref, phone, companyId: s.store } });
    const wrongPhone = await look(b.bookingReference, "0799999999");
    const wrongRef = await look("BK-00000000", "0712345678");
    assert.deepEqual([wrongPhone.status, wrongPhone.json.error], [wrongRef.status, wrongRef.json.error]);
    assert.equal((await look(b.bookingReference, "+254 712 345 678")).status, 200);
    assert.equal((await call(publicApi.GET, "GET", { query: { token: `${b.trackingToken}x` } })).status, 403);
    assert.notEqual((await call(cronApi.GET, "GET", { headers: { "x-cron-secret": "salesmanpro-cron-secret-key-2026" } })).status, 200, "the old built-in secret must not work");
  });

  // ---------------------------------------------------------------- H. Website configuration
  await check("G5 a guest can open the services checkout, but not a customer profile or the admin", async () => {
    const s = await makeStore({ staff: false });
    const open = async (pathname: string) =>
      (await evaluateRouteAccess({ pathname, httpMethod: "GET", host: "shop.test", user: null, authoritativeCompanyId: s.store, authoritativeCompanySlug: s.slug } as any)).allowed;
    assert.equal(await open(`/site/${s.slug}/service-provider/checkout`), true);
    assert.equal(await open(`/site/${s.slug}/bookings/checkout`), true);
    assert.equal(await open(`/site/${s.slug}/service-provider/profile`), false);
    assert.equal(await open(`/admin/${s.slug}/appointments`), false);
  });

  await check("G6 staff can open the pages their permissions allow, and no others", async () => {
    const s = await makeStore();
    const office = await staffMember(s.store, "Stock Clerk", ["products.view"], "OWN_RECORDS");
    const open = async (who: any, page: string) => {
      const user = { id: who.user, role: "STAFF", companyId: s.store, emailVerified: true, isActive: true };
      const ctx = await resolveAuthorizationContext(user as any, s.store);
      const pathname = `/admin/${s.slug}/${page}`;
      // The two checks the admin layout makes, in its order.
      if (!canAccessRoute(ctx, pathname).allowed) return false;
      return (await evaluateRouteAccess({ pathname, httpMethod: "GET", user: { ...user, permissions: ctx.permissions }, authoritativeCompanyId: s.store, authoritativeCompanySlug: s.slug } as any)).allowed;
    };
    for (const page of ["appointments", "calendar", "job-cards"]) {
      assert.equal(await open(s.tech, page), true, `technician: ${page}`);
      assert.equal(await open(office, page), false, `stock clerk: ${page}`);
    }
    assert.equal(await open(s.tech, "settings"), false);
    const direct = async (page: string) =>
      (await evaluateRouteAccess({ pathname: `/admin/${s.slug}/${page}`, httpMethod: "GET", user: { id: s.tech.user, role: "STAFF", companyId: s.store, emailVerified: true, isActive: true, permissions: ["services.view"] }, authoritativeCompanyId: s.store } as any)).allowed;
    assert.deepEqual([await direct("appointments"), await direct("settings")], [true, false], "the route check stands on its own");
    const noRights = await evaluateRouteAccess({ pathname: `/admin/${s.slug}/appointments`, httpMethod: "GET", user: { id: s.tech.user, role: "STAFF", companyId: s.store, emailVerified: true, isActive: true, permissions: [] }, authoritativeCompanyId: s.store } as any);
    assert.equal(noRights.allowed, false, "a role without permissions stays out");
  });

  await check("H1 a service saved in the admin form is bookable, and a price change reaches the checkout", async () => {
    const s = await makeStore();
    const cat = { id: id() };
    await prisma.$runCommandRaw({ insert: "ProductCategory", documents: [{ _id: { $oid: cat.id }, name: "Cleaning", slug: cat.id, status: "ACTIVE" }] });
    const form = { companyId: s.store, name: "Sofa Wash", productCategoryId: cat.id, sellingPrice: 1000, quantity: 0, isAvailable: true, itemType: "SERVICE", listingTransactionType: "SALE", duration: "45 mins", subCategory: {}, status: "PENDING" };
    const made = await call(listingApi.POST, "POST", { token: s.owner.token, body: form });
    assert.equal(made.status, 201, JSON.stringify(made.json));
    const listingId = (made.json.data || made.json.message).id;
    const first = await booked({ ...s, listing: listingId });
    assert.deepEqual([first.totalAmount, first.endTime], [1000, "10:45"]);
    const saved = await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: listingId } });
    assert.equal(saved.itemType, "SERVICE");
    const edit = await call(listingApi.PUT, "PUT", { token: s.owner.token, body: { ...form, id: listingId, sellingPrice: 1500 } });
    assert.equal(edit.status, 200, JSON.stringify(edit.json));
    assert.equal((await booked({ ...s, listing: listingId }, { appointment: { timeSlot: "12:00" } })).totalAmount, 1500);
  });
  await check("H1c a service on the store's own website needs no marketplace plan, and stays off Ghuba without one", async () => {
    const stubs = { enforceMarketplaceAccess: limits.enforceMarketplaceAccess, enforceMarketplaceItemLimit: limits.enforceMarketplaceItemLimit };
    Object.assign(limits as any, realLimits);
    try {
      const s = await makeStore();
      await prisma.company.update({ where: { id: s.store }, data: { showOnGhuba: false } });
      const cat = id();
      await prisma.$runCommandRaw({ insert: "ProductCategory", documents: [{ _id: { $oid: cat }, name: "Cleaning", slug: cat, status: "ACTIVE" }] });
      const form = { companyId: s.store, name: "Rug Wash", productCategoryId: cat, sellingPrice: 900, quantity: 0, isAvailable: true, itemType: "SERVICE", showOnGhuba: false, listingTransactionType: "SALE", duration: "45 mins", subCategory: {}, status: "ACTIVE" };
      const save = (method: "POST" | "PUT", extra: any) => call(listingApi[method], method, { token: s.owner.token, body: { ...form, ...extra } });

      const made = await save("POST", {});
      assert.equal(made.status, 201, JSON.stringify(made.json));
      const listing = made.json.data.id;
      assert.equal((await booked({ ...s, listing })).totalAmount, 900);
      const edited = await save("PUT", { id: listing, sellingPrice: 950 });
      assert.equal(edited.status, 200, JSON.stringify(edited.json));

      assert.equal((await save("POST", { showOnGhuba: true })).status, 403, "a Ghuba service needs a plan");
      assert.equal((await save("POST", { itemType: "PRODUCT" })).status, 403, "a product listing needs a plan");
      assert.equal((await save("PUT", { id: listing, showOnGhuba: true })).status, 403, "moving it to Ghuba needs a plan");
      const toggle = await call(ghubaToggleApi.PATCH, "PATCH", { token: s.owner.token, params: { id: listing }, body: { showOnGhuba: true } });
      assert.equal(toggle.status, 403, JSON.stringify(toggle.json));
      assert.equal((await prisma.marketplaceListings.findUniqueOrThrow({ where: { id: listing } })).showOnGhuba, false);

      // Ghuba hides it, and keeps everything else, including old rows without these fields.
      const old = id();
      await prisma.$runCommandRaw({ insert: "marketplaceListings", documents: [{ _id: { $oid: old }, companyId: { $oid: s.store }, name: "Old row" }] });
      const product = await prisma.marketplaceListings.create({ data: { companyId: s.store, name: "Mop", itemType: "PRODUCT", showOnGhuba: false, subCategory: {} } as any });
      const kept = await prisma.marketplaceListings.findMany({ where: { companyId: s.store, AND: [NOT_WEBSITE_ONLY] }, select: { id: true } });
      assert.deepEqual(kept.map((l) => l.id).sort(), [s.listing, old, product.id].sort());
      const shop = await call(ghubaStoreApi.GET, "GET", { params: { slug: s.slug } });
      assert.equal(shop.status, 200, JSON.stringify(shop.json));
      assert.ok(JSON.stringify(shop.json).includes(s.listing) && !JSON.stringify(shop.json).includes(listing), "Ghuba store page");
      const feed = JSON.stringify(await getGhubaFeed({ limit: 25 } as any));
      assert.ok(feed.includes("Deep Clean") && !feed.includes("Rug Wash"), "Ghuba feed");
    } finally {
      Object.assign(limits as any, stubs);
    }
  });
  await check("H1b notice and how-far-ahead rules on a service are applied", async () => {
    const s = await makeStore();
    const set = (data: any) => prisma.marketplaceListings.update({ where: { id: s.listing }, data });
    await set({ maxBookingAhead: "2 days" });
    assert.equal((await slots(s)).slots.length, 0, "three days ahead is past the limit");
    await set({ maxBookingAhead: "30 days", minNoticePeriod: "4 days" });
    assert.equal((await slots(s)).slots.length, 0, "three days ahead is inside the notice");
    await set({ minNoticePeriod: "2 days" });
    assert.ok(await isFree(s, "10:00"));
  });
  await check("H2 saved booking rules change what customers are offered", async () => {
    const s = await makeStore();
    const dow = new Date(`${DAY}T00:00:00Z`).getUTCDay();
    const set = (body: any) => call(policiesApi.PATCH, "PATCH", { token: s.owner.token, body: { companyId: s.store, ...body } });
    assert.equal((await set({ openTime: "11:00", closeTime: "13:00", minNoticeMinutes: 0, defaultBufferMinutes: 30 })).status, 200);
    assert.deepEqual((await slots(s)).slots.map((x: any) => x.startTime), ["11:00", "11:30", "12:00"]);
    assert.equal((await set({ openTime: "13:00", closeTime: "09:00" })).status, 400);
    const saved = await set({ closedDays: [dow] });
    assert.deepEqual([saved.json.data.openTime, saved.json.data.closedDays], ["11:00", [dow]]);
    const closed = await slots(s);
    assert.deepEqual([closed.slots.length, closed.closedReason], [0, "The business is closed on this day."]);
  });

  // ---------------------------------------------------------------- I. Failed communication
  await check("H3 every landing page section in the builder shows its own content, once", async () => {
    const source = readFileSync("components/site/layouts/ServicesLayout/body/ServiceSite.tsx", "utf8");
    const map = Object.fromEntries([...source.matchAll(/^\s+'([a-z-]+)': <(\w+)/gm)].map((m) => [m[1], createElement("p", null, m[2])]));
    const show = (sections: any[]) =>
      [...renderToStaticMarkup(createElement(ThemeSectionContainer, { sections, sectionMap: map })).matchAll(/<p>(\w+)<\/p>/g)].map((m) => m[1]);
    const sections = SERVICES_SECTIONS.map((x) => ({ ...x, content: { ...x.defaultContent } }));
    assert.deepEqual(show(sections), SERVICES_SECTIONS.map((x) => x.component));
    assert.deepEqual(show([{ ...sections[4], id: "services-pricing-1712" }]), ["PricingSection"], "a duplicated section keeps its type");
    assert.deepEqual(show([{ ...sections[4], visible: false }, sections[0]]), ["HeroSection"], "a hidden section stays hidden");
  });

  await check("I1 a failed message is recorded as failed, retried, and only then marked sent", async () => {
    const s = await makeStore();
    mailWorks = false;
    const b = await booked(s);
    const failedOnce = await until("failure recorded", async () => {
      const u = (await load(b.id)).customerUpdates?.[0];
      return u?.status === "FAILED" ? u : null;
    });
    assert.deepEqual([failedOnce.attempts, failedOnce.sentAt], [1, undefined]);
    assert.equal((await load(b.id)).status, "CONFIRMED", "the booking itself stands");
    await prisma.serviceBooking.update({ where: { id: b.id }, data: { customerUpdateDueAt: new Date(0) } });
    mailWorks = true;
    await retryCustomerUpdates();
    const fixed = await load(b.id);
    assert.deepEqual([fixed.customerUpdates[0].status, fixed.customerUpdates[0].channel, fixed.customerUpdateDueAt], ["SENT", "EMAIL", null]);
    await retryCustomerUpdates();
    assert.equal(mail.filter((m) => /is confirmed/.test(m.data.message)).length, 1);
  });
  await check("I2 a manual reminder never claims to be sent when it was not", async () => {
    const s = await makeStore();
    const b = await booked(s);
    mailWorks = false;
    const r = await admin(s, { id: b.id, action: "SEND_REMINDER" });
    assert.equal(r.status, 502, JSON.stringify(r.json));
    assert.equal(((await load(b.id)).propertyDetails as any)?.reminderSentAt, undefined);
    mailWorks = true;
    assert.equal((await admin(s, { id: b.id, action: "SEND_REMINDER" })).status, 200);
  });
  await check("I3 automatic reminders go out once, at the business's local time", async () => {
    const s = await makeStore({ staff: false });
    const soon = businessNow(DEFAULT_BOOKING_POLICIES, Date.now() + 90 * 60_000);
    const mk = (at: { date: string; time: string }) =>
      prisma.serviceBooking.create({ data: { companyId: s.store, customerName: "R", customerPhone: "0712345678", customerEmail: "r@example.com", bookingDate: new Date(`${at.date}T00:00:00Z`), startTime: at.time, endTime: at.time, status: "CONFIRMED", bookingReference: `BK-${id().slice(0, 8)}` } as any });
    const due = await mk(soon);
    await mk(businessNow(DEFAULT_BOOKING_POLICIES, Date.now() + 4 * 3_600_000));
    const r = await scanAndSendUpcomingBookingReminders(2, s.store);
    assert.deepEqual([r.scanned, r.sent, r.failed], [1, 1, 0]);
    assert.equal((await scanAndSendUpcomingBookingReminders(2, s.store)).skippedAlreadySent, 1);
    assert.match(mail[0].data.message, new RegExp(due.bookingReference!));
  });
  await check("I4 customer and business can talk about a booking", async () => {
    const s = await makeStore();
    const b = await booked(s);
    await admin(s, { id: b.id, assignedStaffId: s.tech.profile });
    assert.equal((await customer(b, "MESSAGE", { message: "Is parking free?" })).status, 200);
    await until("both told", () => notices.filter((n) => /Message from Wanjiku/.test(n.title)).length >= 2);
    assert.equal((await admin(s, { id: b.id, action: "MESSAGE", message: "Yes, at the back." }, s.tech.token)).status, 200);
    assert.deepEqual((await track(b)).json.data.booking.messages.map((m: any) => [m.from, m.text]), [["CUSTOMER", "Is parking free?"], ["BUSINESS", "Yes, at the back."]]);
    await until("reply sent", () => mail.find((m) => /Yes, at the back/.test(m.data.message)));
    assert.equal((await customer(b, "MESSAGE", { message: " " })).status, 400);
  });

  // ---------------------------------------------------------------- J. Concurrent booking
  await check("J1 many customers, one slot: exactly one is booked", async () => {
    const s = await makeStore({ staff: false });
    const r = await Promise.all(Array.from({ length: 8 }, () => checkout(s)));
    assert.deepEqual([r.filter((x) => x.status === 201).length, r.filter((x) => x.status === 409).length], [1, 7], JSON.stringify(r.map((x) => [x.status, x.json.error])));
    assert.equal(await prisma.customerOrder.count({ where: { companyId: s.store, status: { not: "CANCELLED" } } }), 1);
  });
  await check("J2 overlapping start times and shared staff are counted together", async () => {
    const s = await makeStore(); // two technicians
    const at = (timeSlot: string) => checkout(s, { appointment: { timeSlot } });
    const r = await Promise.all(["10:00", "10:30", "10:00", "10:30", "10:00", "10:30"].map(at));
    assert.equal(r.filter((x) => x.status === 201).length, 2, JSON.stringify(r.map((x) => [x.status, x.json.error])));
    assert.equal(await isFree(s, "10:00"), false);
  });
  await check("J3 separate server processes cannot both take the slot", async () => {
    const s = await makeStore({ staff: false });
    const { fork } = await import("node:child_process");
    const child = () =>
      new Promise<string>((resolve) => {
        const p = fork(__filename, ["--child", s.store, s.listing, DAY], { execArgv: process.execArgv, env: { ...process.env, TEST_DATABASE_URL: url }, silent: true });
        let out = "";
        p.stdout!.on("data", (d) => (out += d));
        p.on("exit", () => resolve(/RESULT:(\w+)/.exec(out)?.[1] || out.slice(-300)));
      });
    const results = await Promise.all([child(), child(), child()]);
    assert.deepEqual(results.sort(), ["BOOKED", "TAKEN", "TAKEN"]);
  });
  await check("J4 a double-clicked checkout is one booking", async () => {
    const s = await makeStore();
    const key = id();
    const r = await Promise.all([checkout(s, { idempotencyKey: key }), checkout(s, { idempotencyKey: key })]);
    const again = await checkout(s, { idempotencyKey: key });
    assert.equal(again.json.data?.alreadyExists, true, JSON.stringify(again.json));
    assert.ok(r.some((x) => x.status === 201));
    assert.equal(await prisma.serviceBooking.count({ where: { companyId: s.store } }), 1);
    assert.equal(await prisma.customerOrder.count({ where: { companyId: s.store, status: { not: "CANCELLED" } } }), 1);
  });

  await check("J5 trying again after a time-out finds the booking that was made", async () => {
    const s = await makeStore({ staff: false });
    const key = id();
    const first = await checkout(s, { idempotencyKey: key });
    assert.equal(await isFree(s, "10:00"), false, "their own booking fills the slot");
    const again = await checkout(s, { idempotencyKey: key });
    assert.equal(again.json.data?.serviceBooking?.bookingReference, first.json.data.serviceBooking.bookingReference, JSON.stringify(again.json));
    assert.ok(again.json.data.trackingToken);
    await admin(s, { id: first.json.data.serviceBooking.id, status: "CANCELLED", reason: "Closed" });
    assert.equal((await checkout(s, { idempotencyKey: key })).status, 409, "a cancelled attempt is not reported as booked");
    const form = { companyId: s.store, marketplaceListingId: s.listing, customerName: "Amina", customerPhone: "0712345678", bookingDate: DAY, startTime: "14:00", idempotencyKey: id() };
    const a = await call(bookingsApi.POST, "POST", { body: form });
    const b = await call(bookingsApi.POST, "POST", { body: form });
    assert.deepEqual([b.json.success, b.json.data.bookingReference], [true, a.json.data.bookingReference], JSON.stringify(b.json));
    assert.ok(b.json.trackingToken);
  });

  await wait(300); // let background sends finish
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

/** One contender in J3: starts on the same clock tick as the others, in its own process. */
async function contend([store, listing, date]: string[]) {
  const { createAuthoritativeServiceBooking, SlotConflictError } = await import("../lib/services/serviceLifecycle");
  await prisma.$connect();
  await wait(8000 - (Date.now() % 8000));
  try {
    await createAuthoritativeServiceBooking({ companyId: store, marketplaceListingId: listing, customerName: "C", customerPhone: "0712345678", bookingDate: date, startTime: "10:00" });
    console.log("RESULT:BOOKED");
  } catch (e) {
    console.log(e instanceof SlotConflictError ? "RESULT:TAKEN" : `RESULT:ERROR ${e}`);
  }
  await wait(200);
  process.exit(0);
}

if (process.argv[2] === "--child") contend(process.argv.slice(3));
else run().catch((e) => (console.error(e), process.exit(1)));
