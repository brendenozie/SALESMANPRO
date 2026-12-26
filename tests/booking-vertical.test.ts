/**
 * tests/booking-vertical.test.ts
 *
 * Booking & Appointments: all four themes, the admin, staff and customers over one booking engine, through the
 * real API routes and a real database. The engine's own rules are covered by service-provider-certification.
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/bookings_test?replicaSet=rs0" npm run test:bookings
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

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { businessNow, DEFAULT_BOOKING_POLICIES } from "../lib/services/bookingPolicies";
import { getBookingDashboardData } from "../lib/multi-vertical-dashboard-service";
import { evaluateRouteAccess } from "../lib/route-access/evaluator";
import { bookingInsteadOfShopPage, bookingPageFor, serviceBaseForTemplate } from "../lib/services/serviceBase";
import { serviceBaseForCompany } from "../lib/services/storefrontBase";
import { StoreContextProvider } from "../contexts/StoreContext";
import { EditableContentProvider } from "../contexts/EditableContentContext";
import { ContextProvider } from "../contexts/ContextProvider";
import { SessionProvider } from "next-auth/react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import HubSite from "../components/site/layouts/BookingsLayout/body/BookingsSite";
import SalonSite from "../components/site/layouts/SalonBookingsLayout/body/BookingsSite";
import BarberSite from "../components/site/layouts/BarbershopBookingsLayout/body/BarbershopBookingsSite";
import DrySite from "../components/site/layouts/DrycleaningBookingsLayout/body/DrycleaningBookingsSite";
import { BARBERSHOP_BOOKINGS_SECTIONS, BOOKINGS_APPOINTMENTS_SECTIONS, BOOKINGS_TEMPLATES, DRYCLEANING_BOOKINGS_SECTIONS, SALON_BOOKINGS_SECTIONS } from "../lib/website-builder/registry/bookings";
import { ThemeSectionContainer } from "../lib/website-builder/createThemeSectionAdapter";
import * as bookingsApi from "../app/api/services/bookings/route";
import * as publicApi from "../app/api/services/bookings/public/route";
import * as availabilityApi from "../app/api/services/availability/route";
import * as schedulesApi from "../app/api/services/schedules/route";
import * as policiesApi from "../app/api/services/policies/route";
import * as ordersApi from "../app/api/shop/serviceOrders/route";
import * as infoApi from "../app/api/site/[slug]/booking-info/route";
import * as quoteApi from "../app/api/services/quote/route";
import { fetchUnifiedBookingsForCompany } from "../lib/services/unifiedBookingsReader";
import { garmentProgress } from "../components/site/services/garmentProgress";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
(EmailService as any).sendEmail = async (m: any) => (mail.push(m), { success: true, provider: "SMTP" });
globalThis.fetch = (async () => { throw new Error("network blocked in tests"); }) as any;

const ROOT = path.resolve(__dirname, "..");
const id = () => randomBytes(12).toString("hex");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, probe: () => T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const v = probe();
    if (v) return v;
    await wait(50);
  }
  throw new Error(`Timed out waiting for ${what}`);
}
const dayAhead = (days: number) => businessNow(DEFAULT_BOOKING_POLICIES, Date.now() + days * 86_400_000).date;
const DAY = dayAhead(3);

async function person(role: string, companyId: string | null, name: string) {
  const user = id();
  await prisma.$runCommandRaw({ insert: "User", documents: [{ _id: { $oid: user }, name, email: `${user}@example.com`, role, isActive: true, authVersion: 1, ...(companyId ? { companyId: { $oid: companyId } } : {}) }] });
  return { user, token: await encode({ token: { id: user, sub: user, name, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! }) };
}
async function staffMember(companyId: string, name: string, extra: any = {}) {
  const p = await person("STAFF", companyId, name);
  const role = await prisma.role.create({ data: { name: `${name}-${id()}`, companyId, permissions: ["services.view", "services.manage"] } as any });
  const profile = await prisma.staffProfile.create({ data: { userId: p.user, companyId, jobTitle: name, department: "Service", roleId: role.id, accessScope: "OWN_RECORDS", ...extra } as any });
  return { ...p, name, profile: profile.id };
}

const THEMES = {
  hub: { category: "Booking & Appointments", website: "bookings@v1" },
  salon: { category: "Booking & Appointments", variant: "salon", website: "salon-bookings@v1" },
  barber: { category: "Booking & Appointments", variant: "barbershop", website: "barbershop@v1" },
  dry: { category: "Booking & Appointments", variant: "drycleaning", website: "drycleaning@v1" },
};
async function business(theme: keyof typeof THEMES, policies: any = {}) {
  const { website, ...kind } = THEMES[theme];
  const co = id();
  const owner = await person("ADMIN", co, "Owner");
  await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: co }, name: "Amani", slug: `s${co}`, ...kind, contactEmail: "a@example.com", userId: { $oid: owner.user }, serviceBookingPolicies: { minNoticeMinutes: 0, ...policies } }] });
  await prisma.website.create({ data: { companyId: co, name: "Amani", templateKey: website, theme: {}, navigation: {} } });
  const listing = await prisma.marketplaceListings.create({ data: { companyId: co, name: "Facial", itemType: "SERVICE", subCategory: {}, sellingPrice: 3000, finalPrice: 3000, quantity: 0, duration: "60 mins", status: "ACTIVE" } as any });
  return { id: co, slug: `s${co}`, owner, listing: listing.id, one: await staffMember(co, "Zawadi"), two: await staffMember(co, "Neema") };
}
type Biz = Awaited<ReturnType<typeof business>>;

async function call(handler: any, method: string, o: { token?: string; body?: any; query?: any; params?: any } = {}) {
  const req = new NextRequest(`http://localhost/api/test${o.query ? `?${new URLSearchParams(o.query)}` : ""}`, {
    method,
    ...(o.body ? { body: JSON.stringify(o.body) } : {}),
    headers: { "Content-Type": "application/json", "x-forwarded-for": id(), ...(o.token ? { authorization: `Bearer ${o.token}` } : {}) },
  });
  const res = await handler(req as any, { params: Promise.resolve(o.params || {}) } as any);
  return { status: res.status, json: await res.json() };
}
/** What both themes' booking forms end in: the shared checkout. */
const checkout = (b: Biz, time: string, extra: any = {}) =>
  call(ordersApi.POST, "POST", { body: { companyId: b.id, listingId: b.listing, paymentOption: "cod", billing: { name: "Wanjiku Kamau", email: "wanjiku@example.com", phone: "0712345678", ...(extra.billing || {}) }, appointment: { date: extra.date || DAY, timeSlot: time, ...(extra.staffId ? { staffId: extra.staffId } : {}) } } });
const patch = (b: Biz, token: string, body: any) => call(bookingsApi.PATCH, "PATCH", { token, body: { companyId: b.id, ...body } });
const seen = (b: Biz, token: string, query: any = {}) => call(bookingsApi.GET, "GET", { token, query: { companyId: b.id, ...query } });
const slots = async (b: Biz, extra: any = {}) => (await call(availabilityApi.GET, "GET", { query: { companyId: b.id, serviceId: b.listing, date: DAY, ...extra } })).json;
const info = (b: Biz) => call(infoApi.GET, "GET", { params: { slug: b.slug } });

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0, failed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  if (only && !only.test(name)) return;
  notices.length = mail.length = 0;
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
  for (const theme of ["hub", "salon", "barber", "dry"] as const) {
    await check(`A-${theme} the whole visit: customer books, admin approves and assigns, staff works, customer is told at each step`, async () => {
      const b = await business(theme, { confirmationMode: "MANUAL" });
      const made = await checkout(b, "10:00");
      assert.equal(made.status, 201, JSON.stringify(made.json));
      const { serviceBooking: bk, trackingToken } = made.json.data;
      assert.equal(bk.status, "PENDING_APPROVAL");
      assert.ok(notices.some((n) => n.recipientPolicy.type === "COMPANY_ADMINS" && /Approval needed\. Nobody is assigned yet/.test(n.message)));
      const received = await until("receipt", () => mail.find((m) => JSON.stringify(m).includes(bk.bookingReference)));
      assert.ok(JSON.stringify(received).includes("/bookings/trackorder?token="), "the link stays in the business's own website");

      const inAdmin = (await seen(b, b.owner.token)).json.data;
      assert.deepEqual(inAdmin.map((x: any) => x.id), [bk.id]);
      const board = await getBookingDashboardData(b.id, "30d");
      assert.equal(board.stats.pendingRequests, 1, "the dashboard shows it too");
      assert.equal(board.reports.unassigned, 1);
      assert.equal((await seen(b, b.one.token)).json.data.length, 0, "not theirs yet");

      const ok = await patch(b, b.owner.token, { id: bk.id, status: "CONFIRMED", assignedStaffId: b.one.profile });
      assert.equal(ok.status, 200, JSON.stringify(ok.json));
      await until("staff told", () => notices.find((n) => n.recipientPolicy.userIds?.includes(b.one.user) && /assigned/.test(n.title)));
      await until("customer told", () => mail.find((m) => /is confirmed/.test(m.data.message)));
      assert.deepEqual((await seen(b, b.one.token)).json.data.map((x: any) => x.id), [bk.id]);
      assert.equal((await seen(b, b.two.token)).json.data.length, 0, "a colleague does not see it");

      assert.equal((await patch(b, b.one.token, { id: bk.id, action: "NOTE", note: "Sensitive skin" })).status, 200);
      for (const status of ["CHECKED_IN", "IN_PROGRESS", "COMPLETED"]) assert.equal((await patch(b, b.one.token, { id: bk.id, status })).status, 200, status);
      const row = (await seen(b, b.owner.token, { id: bk.id })).json.data[0];
      assert.equal(row.status, "COMPLETED");
      assert.equal(row.propertyDetails.teamNotes[0].text, "Sensitive skin");
      assert.equal(row.propertyDetails.teamNotes[0].by, "Zawadi");
      await until("completion", () => mail.find((m) => /is complete/.test(m.data.message)));
      const steps = row.auditHistory.map((h: any) => h.toStatus);
      for (const s of ["PENDING_APPROVAL", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED"]) assert.ok(steps.includes(s), `${s} is recorded`);
      const mine = await call(publicApi.GET, "GET", { query: { token: trackingToken } });
      assert.equal(mine.json.data.booking.status, "COMPLETED");
      assert.ok(!JSON.stringify(mine.json).includes("Sensitive skin"), "team notes never reach the customer");
    });
  }

  await check("B1 with automatic assignment the work is shared out and each person is told at once", async () => {
    const b = await business("salon", { autoAssignStaff: true });
    const first = (await checkout(b, "09:00")).json.data.serviceBooking;
    const second = (await checkout(b, "11:00", { billing: { phone: "0722000001" } })).json.data.serviceBooking;
    const rows = await prisma.serviceBooking.findMany({ where: { id: { in: [first.id, second.id] } }, select: { assignedStaffId: true } });
    assert.deepEqual(rows.map((r: any) => r.assignedStaffId).sort(), [b.one.profile, b.two.profile].sort(), "the second goes to whoever has less to do");
    for (const p of [b.one, b.two]) await until("staff told", () => notices.find((n) => n.recipientPolicy.userIds?.includes(p.user)));
  });

  await check("B2 the customer's own choice of person is kept", async () => {
    const b = await business("salon", { autoAssignStaff: true });
    const bk = (await checkout(b, "09:00", { staffId: b.two.profile })).json.data.serviceBooking;
    assert.equal((await prisma.serviceBooking.findUniqueOrThrow({ where: { id: bk.id } })).assignedStaffId, b.two.profile);
  });

  await check("B3 a cashier is not offered to customers, adds no capacity and is not on the website", async () => {
    const b = await business("hub");
    const save = (staffId: string, extra: any) => call(schedulesApi.POST, "POST", { token: b.owner.token, body: { companyId: b.id, staffId, schedules: [], ...extra } });
    assert.equal((await save(b.two.profile, { takesBookings: false })).status, 200);
    assert.equal((await save(b.one.profile, { publicBio: "Ten years with clay masks." })).status, 200);
    const day = await slots(b);
    assert.deepEqual(day.staffMembers.map((s: any) => s.id), [b.one.profile]);
    assert.equal(day.slots.find((s: any) => s.startTime === "10:00").remainingCapacity, 1);
    const site = (await info(b)).json.data;
    assert.deepEqual(site.team.map((p: any) => [p.id, p.bio]), [[b.one.profile, "Ten years with clay masks."]]);
    assert.equal((await checkout(b, "10:00", { staffId: b.two.profile })).status, 409, "nor can they be booked directly");
    assert.equal((await save(b.one.profile, { publicPhoto: "javascript:alert(1)" })).status, 400);
  });

  await check("C1 staff cannot reach a colleague's booking by any action", async () => {
    const b = await business("hub");
    const bk = (await checkout(b, "10:00", { staffId: b.one.profile })).json.data.serviceBooking;
    for (const body of [{ action: "MESSAGE", message: "hi" }, { action: "NOTE", note: "hi" }, { action: "DECLINE_RESCHEDULE" }, { action: "SEND_REMINDER" }, { status: "COMPLETED" }]) {
      assert.equal((await patch(b, b.two.token, { id: bk.id, ...body })).status, 404, JSON.stringify(body));
    }
    assert.equal((await patch(b, b.one.token, { id: bk.id, action: "DECLINE_RESCHEDULE" })).status, 403, "deciding on times is for a manager");
    assert.equal((await patch(b, b.one.token, { id: bk.id, assignedStaffId: b.two.profile })).status, 403);
  });

  await check("C2 two businesses never see or change each other's bookings, staff, customers or money", async () => {
    const [a, b] = [await business("hub"), await business("salon")];
    const bk = (await checkout(a, "10:00", { staffId: a.one.profile })).json.data.serviceBooking;
    await patch(a, a.owner.token, { id: bk.id, paymentStatus: "COMPLETED", paymentMethod: "CASH" });
    assert.equal((await seen(b, b.owner.token)).json.data.length, 0);
    const across = await seen(a, b.owner.token);
    assert.ok(across.status === 403 || across.json.data.length === 0, "asking for the other company");
    assert.ok([403, 404].includes((await patch(a, b.owner.token, { id: bk.id, status: "CANCELLED" })).status));
    assert.ok([403, 404].includes((await patch(b, b.owner.token, { id: bk.id, action: "NOTE", note: "x" })).status));
    const board = await getBookingDashboardData(b.id, "30d");
    assert.deepEqual([board.stats.totalBookings, board.stats.bookingRevenue, board.staffAvailability.some((s: any) => s.id === a.one.profile)], [0, 0, false]);
    assert.ok([403, 404].includes((await call(schedulesApi.POST, "POST", { token: b.owner.token, body: { companyId: b.id, staffId: a.one.profile, schedules: [] } })).status));
    assert.ok(!(await info(b)).json.data.team.some((p: any) => p.id === a.one.profile));
  });

  await check("D1 the dashboard counts real bookings, money, leave and staff work", async () => {
    const b = await business("hub");
    const today = dayAhead(0);
    const make = (startTime: string, extra: any) => call(bookingsApi.POST, "POST", { token: b.owner.token, body: { companyId: b.id, marketplaceListingId: b.listing, customerName: "Ann", customerPhone: "0733000001", bookingDate: today, startTime, durationMinutes: 60, basePrice: 3000, totalAmount: 3000, channel: "POS", isWalkIn: true, ...extra } });
    const one = (await make("09:00", { assignedStaffId: b.one.profile })).json.data;
    await make("12:00", { customerPhone: "0733000002" });
    assert.equal((await patch(b, b.owner.token, { id: one.id, paymentStatus: "COMPLETED", paymentMethod: "CASH" })).status, 200);
    assert.equal((await patch(b, b.owner.token, { id: one.id, status: "COMPLETED" })).status, 200);
    await prisma.staffLeave.create({ data: { userId: b.two.user, companyId: b.id, leaveType: "ANNUAL", status: "APPROVED", startDate: new Date(`${today}T00:00:00Z`), endDate: new Date(`${today}T23:59:59Z`) } as any });
    const board = await getBookingDashboardData(b.id, "7d");
    assert.equal(board.today, today);
    assert.equal(board.stats.todayBookings, 2);
    assert.equal(board.stats.bookingRevenue, 3000, "cash recorded on a booking counts once");
    assert.equal(board.stats.outstandingPayments, 3000);
    assert.equal(board.staffAvailability.find((s: any) => s.id === b.two.profile)!.onLeave, true);
    assert.deepEqual(board.staffPerformance.map((p: any) => [p.id, p.completed, p.hours, p.revenue]), [[b.one.profile, 1, 1, 3000]]);
    assert.equal(board.services![0].durationMinutes, 60, "read from '60 mins'");
  });

  await check("D2 what the website says about hours, rules and reviews is what the engine applies", async () => {
    const b = await business("salon");
    const weekday = new Date(`${DAY}T00:00:00Z`).getUTCDay();
    const saved = await call(policiesApi.PATCH, "PATCH", { token: b.owner.token, body: { companyId: b.id, openTime: "10:00", closeTime: "15:00", closedDays: [(weekday + 1) % 7], allowCustomerCancel: false, changeCutoffHours: 24, autoAssignStaff: true } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    assert.equal(saved.json.data.autoAssignStaff, true);
    const site = (await info(b)).json.data;
    assert.deepEqual([site.hours[weekday].open, site.hours[weekday].close, site.hours[(weekday + 1) % 7].open], ["10:00", "15:00", null]);
    const free = (await slots(b)).slots.filter((s: any) => s.available).map((s: any) => s.startTime);
    assert.deepEqual([free[0], free.at(-1)], ["10:00", "14:00"]);
    assert.ok((await slots(b, { date: dayAhead(4) })).closedReason);
    assert.deepEqual([site.terms.allowCustomerCancel, site.terms.changeCutoffHours], [false, 24]);
    assert.deepEqual([site.reviews.average, site.reviews.count, site.stats.completed], [null, 0, 0], "nothing is invented for a new business");
    const bk = (await checkout(b, "11:00")).json.data.serviceBooking;
    await prisma.serviceBooking.update({ where: { id: bk.id }, data: { status: "COMPLETED", reviewRating: 4, reviewComment: "Lovely", reviewedAt: new Date() } });
    const after = (await info(b)).json.data;
    assert.deepEqual([after.reviews.average, after.reviews.latest[0].name, after.stats.completed], [4, "Wanjiku K.", 1]);
    assert.ok(!/0712345678|wanjiku@example\.com|serviceBookingPolicies|permissions/.test(JSON.stringify(after)), "no personal data");
  });

  await check("E1 ten people, one slot, two therapists: exactly two get it", async () => {
    const b = await business("salon", { autoAssignStaff: true });
    const all = await Promise.all(Array.from({ length: 10 }, (_, i) => checkout(b, "10:00", { billing: { phone: `07220000${10 + i}` } })));
    const won = all.filter((r) => r.status === 201).map((r) => r.json.data.serviceBooking.id);
    assert.equal(won.length, 2, all.map((r) => r.status).join());
    const people = await prisma.serviceBooking.findMany({ where: { id: { in: won } }, select: { assignedStaffId: true } });
    assert.equal(new Set(people.map((p: any) => p.assignedStaffId)).size, 2, "each has their own therapist");
  });

  await check("G1 a dry cleaning order: many garments, collection, one garment ticket the customer can follow", async () => {
    const b = await business("dry");
    const suit = await prisma.marketplaceListings.create({ data: { companyId: b.id, name: "Suit", itemType: "SERVICE", subCategory: {}, sellingPrice: 900, finalPrice: 900, quantity: 0, duration: "2 days", status: "ACTIVE" } as any });
    const shirt = await prisma.marketplaceListings.create({ data: { companyId: b.id, name: "Shirt", itemType: "SERVICE", subCategory: {}, sellingPrice: 200, finalPrice: 200, quantity: 0, duration: "1 day", status: "ACTIVE" } as any });
    const quote = await call(quoteApi.GET, "GET", { query: { companyId: b.id, items: `${suit.id}:2,${shirt.id}:3` } });
    assert.deepEqual([quote.status, quote.json.data.total, quote.json.data.turnaround, quote.json.data.durationMinutes], [200, 2400, "2 days", 30], JSON.stringify(quote.json));
    const order = (extra: any = {}) => call(ordersApi.POST, "POST", { body: { companyId: b.id, listingId: suit.id, items: [{ listingId: suit.id, quantity: 2, price: 1 }, { listingId: shirt.id, quantity: 3, price: 1 }], paymentOption: "cod", customerInstructions: "Wine on the left sleeve", billing: { name: "Wanjiku Kamau", email: "w@example.com", phone: "0712345678" }, appointment: { date: DAY, timeSlot: "10:00", locationType: "CUSTOMER_LOCATION", address: "Rose Avenue 12", ...extra } } });
    const made = await order();
    assert.equal(made.status, 201, JSON.stringify(made.json));
    const { serviceBooking: bk, trackingToken } = made.json.data;
    assert.equal(bk.totalAmount, 2400, "the server's prices, not the ones sent");
    const row = await prisma.serviceBooking.findUniqueOrThrow({ where: { id: bk.id }, include: { items: { orderBy: { createdAt: "asc" } } } });
    assert.deepEqual(row.items.map((i: any) => [i.title, i.quantity, i.totalPrice]).sort(), [["Shirt", 3, 600], ["Suit", 2, 1800]]);
    assert.deepEqual([row.vertical, row.serviceAddress, row.durationMinutes], ["DRYCLEANING_LAUNDRY", "Rose Avenue 12", 30], "two days of cleaning do not fill the diary");
    const diary = await fetchUnifiedBookingsForCompany(b.id, { limit: 10 });
    assert.match(diary.find((x) => x.id === bk.id)!.serviceName, /2 x Suit/);
    assert.equal((await patch(b, b.owner.token, { id: bk.id, status: "CHECKED_IN" })).status, 200);
    const card = await prisma.serviceJobCard.findFirstOrThrow({ where: { bookingId: bk.id } });
    assert.deepEqual((card.servicePayload as any).garments.map((g: any) => [g.type, g.qty]).sort(), [["Shirt", 3], ["Suit", 2]]);
    const step = async () => { const d = (await call(publicApi.GET, "GET", { query: { token: trackingToken } })).json.data; const p = garmentProgress(d.booking, d.jobCard); return p.steps[p.at]; };
    assert.equal(await step(), "Collected");
    for (const [stage, words] of [["WASHING", "Cleaning"], ["READY_FOR_COLLECTION", "Ready"], ["DISPATCHED", "On its way back"], ["DELIVERED", "With you"]]) {
      await prisma.serviceJobCard.update({ where: { id: card.id }, data: { stage: stage as any } });
      assert.equal(await step(), words, stage);
    }
  });

  await check("G2 customers are only offered, and can only use, the places a business serves", async () => {
    const b = await business("barber");
    assert.deepEqual((await info(b)).json.data.terms.places, ["ON_SITE", "CUSTOMER_LOCATION", "REMOTE"], "nothing changes until the business says so");
    const saved = await call(policiesApi.PATCH, "PATCH", { token: b.owner.token, body: { companyId: b.id, servicePlaces: ["ON_SITE", "MOON"] } });
    assert.deepEqual(saved.json.data.servicePlaces, ["ON_SITE"]);
    assert.deepEqual((await info(b)).json.data.terms.places, ["ON_SITE"]);
    const at = (locationType: string, timeSlot: string) => call(ordersApi.POST, "POST", { body: { companyId: b.id, listingId: b.listing, paymentOption: "cod", billing: { name: "Ann Otieno", email: "a@example.com", phone: "0712345678" }, appointment: { date: DAY, timeSlot, locationType } } });
    assert.equal((await at("CUSTOMER_LOCATION", "10:00")).status, 400);
    assert.equal((await at("ON_SITE", "10:00")).status, 201);
  });

  await check("G3 a basket cannot carry another business's service or one that is not offered", async () => {
    const [a, b] = [await business("dry"), await business("dry")];
    assert.equal((await call(quoteApi.GET, "GET", { query: { companyId: a.id, items: `${a.listing}:1,${b.listing}:1` } })).status, 409);
    const mixed = await call(ordersApi.POST, "POST", { body: { companyId: a.id, listingId: a.listing, items: [{ listingId: a.listing, quantity: 1 }, { listingId: b.listing, quantity: 1 }], paymentOption: "cod", billing: { name: "Ann Otieno", email: "a@example.com", phone: "0712345678" }, appointment: { date: DAY, timeSlot: "10:00" } } });
    assert.ok(mixed.status >= 400, String(mixed.status));
    assert.equal(await prisma.serviceBooking.count({ where: { companyId: a.id } }), 0);
  });

  await check("G4 collection areas: the server adds the fee once, everywhere the same, and free over the limit", async () => {
    const b = await business("dry", { serviceAreas: [{ name: "Kilimani", fee: 200 }, { name: "Karen", fee: 450 }], freeAreaFeeOver: 5000 });
    const suit = await prisma.marketplaceListings.create({ data: { companyId: b.id, name: "Suit", itemType: "SERVICE", subCategory: {}, sellingPrice: 900, finalPrice: 900, quantity: 0, duration: "2 days", status: "ACTIVE" } as any });
    const quote = (q: number, area?: string) => call(quoteApi.GET, "GET", { query: { companyId: b.id, items: `${suit.id}:${q}`, ...(area ? { area } : {}) } });
    assert.deepEqual([(await quote(2, "karen")).json.data.total, (await quote(2)).json.data.total, (await quote(6, "Karen")).json.data.total], [2250, 1800, 5400]);
    assert.equal((await quote(2, "Mombasa")).status, 400);
    const order = (appointment: any) => call(ordersApi.POST, "POST", { body: { companyId: b.id, listingId: suit.id, items: [{ listingId: suit.id, quantity: 2 }], paymentOption: "cod", billing: { name: "Ann Otieno", email: "a@example.com", phone: "0712345678" }, appointment: { date: DAY, timeSlot: "10:00", address: "Rose Avenue 12", ...appointment } } });
    assert.equal((await order({ locationType: "CUSTOMER_LOCATION" })).status, 400, "an area is needed");
    assert.equal((await order({ locationType: "CUSTOMER_LOCATION", area: "Mombasa" })).status, 400);
    const made = await order({ locationType: "CUSTOMER_LOCATION", area: "Kilimani", areaFee: 0, returnDate: dayAhead(5), returnTime: "11:00" });
    assert.equal(made.status, 201, JSON.stringify(made.json));
    const row = await prisma.serviceBooking.findUniqueOrThrow({ where: { id: made.json.data.serviceBooking.id }, include: { items: true, order: true } });
    assert.deepEqual([row.totalAmount, row.order!.totalFinalPrice, row.items.reduce((n: number, i: any) => n + i.totalPrice, 0)], [2000, 2000, 2000]);
    const dropped = await order({ locationType: "ON_SITE", area: "Karen", timeSlot: "12:00" });
    assert.equal(dropped.json.data.serviceBooking.totalAmount, 1800, "no fee when the customer comes in");
    const haircut = await business("barber", { serviceAreas: [{ name: "Karen", fee: 450 }] });
    const visit = await call(ordersApi.POST, "POST", { body: { companyId: haircut.id, listingId: haircut.listing, paymentOption: "cod", billing: { name: "Ann Otieno", email: "a@example.com", phone: "0712345678" }, appointment: { date: DAY, timeSlot: "10:00", locationType: "CUSTOMER_LOCATION", address: "Karen Road", area: "Karen" } } });
    assert.equal(visit.json.data.serviceBooking.totalAmount, 3450, "a home visit too");
    assert.equal((await prisma.serviceBooking.findUniqueOrThrow({ where: { id: visit.json.data.serviceBooking.id } })).durationMinutes, 60);
  });

  await check("G5 the return of clean clothes: not before they are ready, never on a closed day, and it follows the order", async () => {
    const shut = new Date(`${dayAhead(6)}T00:00:00Z`).getUTCDay();
    const b = await business("dry", { closedDays: [shut] });
    await prisma.marketplaceListings.update({ where: { id: b.listing }, data: { duration: "2 days" } });
    const order = (returnDate?: string, returnTime = "11:00", timeSlot = "10:00") => call(ordersApi.POST, "POST", { body: { companyId: b.id, listingId: b.listing, paymentOption: "cod", billing: { name: "Ann Otieno", email: "a@example.com", phone: "0712345678" }, appointment: { date: DAY, timeSlot, locationType: "CUSTOMER_LOCATION", address: "Rose Avenue 12", ...(returnDate ? { returnDate, returnTime } : {}) } } });
    for (const [d, t] of [[dayAhead(4), "11:00"], [dayAhead(6), "11:00"], [dayAhead(5), "23:00"], ["soon", "11:00"], [dayAhead(200), "11:00"]]) assert.equal((await order(d, t)).status, 400, `${d} ${t}`);
    assert.equal((await order(undefined, "", "14:00")).status, 201, "older apps send none");
    const made = await order(dayAhead(5));
    assert.equal(made.status, 201, JSON.stringify(made.json));
    const { serviceBooking: bk, trackingToken } = made.json.data;
    assert.deepEqual([bk.returnVisit.method, bk.returnVisit.date, bk.returnVisit.startTime], ["DELIVER", dayAhead(5), "11:00"]);
    const seenBy = async () => (await call(publicApi.GET, "GET", { query: { token: trackingToken } })).json.data;
    assert.equal((await seenBy()).booking.returnVisit.date, dayAhead(5));

    const moved = await patch(b, b.owner.token, { id: bk.id, newDate: dayAhead(4), newStartTime: "10:00" });
    assert.equal(moved.status, 200, JSON.stringify(moved.json));
    assert.equal((await seenBy()).booking.returnVisit.date, dayAhead(7), "a day later would be the closed day, so the next open one");

    assert.equal((await patch(b, b.one.token, { id: bk.id, action: "SET_RETURN", returnDate: dayAhead(8), returnTime: "15:00" })).status, 404, "not their booking");
    assert.equal((await patch(b, b.owner.token, { id: bk.id, status: "CHECKED_IN" })).status, 200);
    const card = () => prisma.serviceJobCard.findFirstOrThrow({ where: { bookingId: bk.id } });
    assert.equal((await card()).estimatedReadyDate!.toISOString(), `${dayAhead(7)}T08:00:00.000Z`, "11:00 in Nairobi");
    assert.equal((await patch(b, b.owner.token, { id: bk.id, action: "SET_RETURN", returnDate: dayAhead(6), returnTime: "15:00" })).status, 400, "closed");
    const set = await patch(b, b.owner.token, { id: bk.id, action: "SET_RETURN", returnDate: dayAhead(8), returnTime: "15:00" });
    assert.equal(set.status, 200, JSON.stringify(set.json));
    assert.equal((await card()).estimatedReadyDate!.toISOString(), `${dayAhead(8)}T12:00:00.000Z`);
    const after = await seenBy();
    assert.equal(after.booking.returnVisit.startTime, "15:00");
    assert.ok(after.booking.messages.some((m: any) => /bring your clothes back/.test(m.text)), "the customer is told");
  });

  await check("F1 every link and builder page of all four themes leads to a page that exists", () => {
    const folder = path.join(ROOT, "app/site/[slug]");
    const has = (p: string) => existsSync(path.join(folder, p.replace(/^\//, ""), "page.tsx"));
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? walk(path.join(dir, f)) : [path.join(dir, f)]));
    for (const theme of ["BookingsLayout", "SalonBookingsLayout", "BarbershopBookingsLayout", "DrycleaningBookingsLayout"]) {
      for (const file of walk(path.join(ROOT, "components/site/layouts", theme))) {
        const src = readFileSync(file, "utf8");
        for (const m of src.matchAll(/\bpage\('([\w-]+)'/g)) assert.ok(has(`bookings/${m[1]}`), `${file}: page('${m[1]}')`);
        for (const m of src.matchAll(/\burl\('(\/bookings\/[\w-]+)'/g)) assert.ok(has(m[1]), `${file}: ${m[1]}`);
        assert.ok(!/href="#"|via\.placeholder|254712345678|service-provider/.test(src), `${file} has a dead or foreign link`);
        assert.ok(!/addToCart|\/cart/.test(src), `${file}: appointments do not go through a cart`);
        assert.ok(!/setTheme|localStorage|toggleTheme/.test(src), `${file}: light and dark mode belong to the platform`);
      }
    }
    for (const t of ["bookings@v1", "salon-bookings@v1", "barbershop@v1", "drycleaning@v1"]) {
      for (const p of BOOKINGS_TEMPLATES[t].defaultPages) if (p.nativeSubpath) assert.ok(has(p.nativeSubpath), `${t}: ${p.nativeSubpath}`);
      for (const n of (BOOKINGS_TEMPLATES[t] as any).shell.navigation || (BOOKINGS_TEMPLATES[t] as any).shell.navItems || []) assert.ok(has(n.url), `${t}: ${n.url}`);
    }
    for (const s of ["services", "book", "booking", "about", "contact", "track", "my-bookings", "faq", "terms"]) assert.ok(has(bookingPageFor(s)!), s);
    assert.equal(bookingPageFor("constructor"), null);
    // On the platform address and on the business's own domain.
    for (const at of ["/site/amani", ""]) {
      const to = (p: string) => bookingInsteadOfShopPage(at + p, "amani");
      assert.deepEqual([to("/products"), to("/products/abc123"), to("/checkout"), to("/track"), to("/trackorder/")], ["/bookings/services", "/bookings/products/abc123", "/bookings/checkout", "/bookings/trackorder", "/bookings/trackorder"]);
      assert.deepEqual([to(""), to("/bookings/checkout"), to("/bookings/products/abc"), to("/packages")], [null, null, null, null]);
    }
  });

  await check("F1b a guest can open every booking page except their own account", async () => {
    const b = await business("hub");
    for (const page of ["", ...readdirSync(path.join(ROOT, "app/site/[slug]/bookings")).filter((d) => !d.includes(".")).map((d) => `/${d}`), `/products/${b.listing}`, `/listings/${b.listing}`]) {
      const { allowed } = await evaluateRouteAccess({ pathname: `/site/${b.slug}/bookings${page}`, httpMethod: "GET", host: "shop.test", user: null, authoritativeCompanyId: b.id, authoritativeCompanySlug: b.slug } as any);
      assert.equal(allowed, page !== "/profile", page);
    }
  });

  await check("F2 links stay in the website the business has", () => {
    assert.equal(serviceBaseForTemplate("salon-bookings@v1"), "/bookings");
    assert.equal(serviceBaseForTemplate("services@v1"), "/service-provider");
    assert.equal(serviceBaseForCompany({ category: "Booking & Appointments" }), "/bookings");
    assert.equal(serviceBaseForCompany({ category: "Booking & Appointments", variant: "salon" }), "/bookings");
    assert.equal(serviceBaseForCompany({ category: "services" }), "/service-provider");
    assert.equal(serviceBaseForCompany(null), "/service-provider");
  });

  await check("F3 the builder shows each section of all four themes once, in the theme's own order", () => {
    const ids = (l: any[]) => l.map((s) => s.id);
    assert.deepEqual(ids(BOOKINGS_APPOINTMENTS_SECTIONS).sort(), ids(SALON_BOOKINGS_SECTIONS).sort(), "same engine, same sections");
    assert.notDeepEqual(ids(BOOKINGS_APPOINTMENTS_SECTIONS), ids(SALON_BOOKINGS_SECTIONS), "own order");
    for (const list of [BOOKINGS_APPOINTMENTS_SECTIONS, SALON_BOOKINGS_SECTIONS, BARBERSHOP_BOOKINGS_SECTIONS, DRYCLEANING_BOOKINGS_SECTIONS]) {
      const map = Object.fromEntries(list.map((s) => [s.id, React.createElement("i", null, `[${s.id}]`)]));
      // As stored by the builder, with its "sec-" prefix.
      const html = renderToStaticMarkup(React.createElement(ThemeSectionContainer, { sections: list.map((s) => ({ ...s, id: `sec-${s.id}`, visible: true })), sectionMap: map } as any));
      for (const s of list) assert.equal(html.split(`[${s.id}]`).length - 1, 1, s.id);
    }
  });

  await check("F4 owners edit all four themes in the builder, and nothing is shown that is not true", () => {
    const router: any = { back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} };
    const listing = { id: id(), name: "Quiet Facial", finalPrice: 5500, duration: "1 hour", category: "Skin", images: [], isAvailable: true };
    const show = (Site: any, templateId: string, store: any = {}, edit: any = {}) => {
      const data = { id: id(), slug: "amani", name: "Amani House", currency: "KES", templateId, marketplaceListings: [listing], ...store };
      const h = React.createElement as any;
      return renderToStaticMarkup(
        h(AppRouterContext.Provider, { value: router }, h(SessionProvider, { session: null }, h(ContextProvider, null,
          h(EditableContentProvider, { componentOverrides: edit.overrides || {}, tenantSlug: "amani", isEditorMode: Boolean(edit.editor), isPreviewMode: false },
            h(StoreContextProvider, { initialStore: data }, h(Site, { pageData: data, companyId: data.id }))))))
      );
    };
    for (const [Site, tpl, headline, list] of [[HubSite, "bookings@v1", "bookings.home.hero.headline", BOOKINGS_APPOINTMENTS_SECTIONS], [SalonSite, "salon-bookings@v1", "salon.home.hero.title", SALON_BOOKINGS_SECTIONS], [BarberSite, "barbershop@v1", "barbershop.home.hero.headline", BARBERSHOP_BOOKINGS_SECTIONS], [DrySite, "drycleaning@v1", "drycleaning.home.hero.headline", DRYCLEANING_BOOKINGS_SECTIONS]] as any[]) {
      const plain = show(Site, tpl);
      assert.ok(plain.includes("Quiet Facial") && plain.includes("5,500") && plain.includes("1 hour"), `${tpl}: real services`);
      const words = plain.replace(/<[^>]+>/g, " ");
      // Headings are set in two styles, so read them without their tags.
      const read = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
      assert.equal(/Sarah L\.|SwiftServe|4\.9|verified bookings|24\/7|Starter|Enterprise|guarantee/i.exec(words)?.[0], undefined, `${tpl}: no sample text`);
      assert.equal(/<(?:img|video)[^>]*(?:unsplash|placehold)[^>]*>/i.exec(plain)?.[0], undefined, `${tpl}: no sample photos`);
      assert.ok(!plain.includes("No times are free"), `${tpl}: does not look full before the diary has loaded`);
      assert.ok(read(show(Site, tpl, {}, { overrides: { [headline]: "Rest starts here" } })).includes("Rest starts here"), `${tpl}: an edit shows on the website`);

      const sections = list.map((s: any) => ({ id: `sec-${s.id}`, type: s.type, component: s.component, isVisible: !s.id.endsWith("-faqs"), content: ["MessagesSection", "MassageFeatures"].includes(s.component) ? { title: "What we do best" } : { ...s.defaultContent } }));
      const published = show(Site, tpl, { sections });
      assert.ok(read(published).includes("What we do best"), `${tpl}: text typed in the side panel`);
      assert.ok(!published.includes('id="faq"'), `${tpl}: a hidden section is gone`);

      const editor = show(Site, tpl, { sections: sections.map((s: any) => ({ ...s, isVisible: true })) }, { editor: true });
      for (const s of list) assert.ok(editor.includes(`data-editor-section="sec-${s.id}"`), `${tpl}: ${s.id} can be selected`);
      for (const part of ["hero", tpl === "barbershop@v1" ? "messages" : "services", "team", "pricing", "benefits", "testimonials", "visit"]) assert.ok(new RegExp(`data-editable-id="${headline.split(".")[0]}\\.home\\.${part}`).test(editor), `${tpl}: ${part} has editable text`);
    }
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
run().catch((e) => (console.error(e), process.exit(1)));
