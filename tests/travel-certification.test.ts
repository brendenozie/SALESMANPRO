/**
 * tests/travel-certification.test.ts
 *
 * The travel business lifecycle through the real API routes and a real database: publishing, booking, staff,
 * payments, messages, departures, reports and tenant isolation. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/travel_test?replicaSet=rs0" npm run test:travel-business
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
process.env.CRON_SECRET = "";
// The platform's gateways, with made-up keys. The network is replaced below, so nothing leaves this machine.
Object.assign(process.env, {
  MPESA_ENVIRONMENT: "sandbox", MPESA_CONSUMER_KEY: "k", MPESA_CONSUMER_SECRET: "s", MPESA_SHORTCODE: "111111", MPESA_PASSKEY: "p",
  MPESA_BASE_URL: "https://mpesa.test", PAYSTACK_ENVIRONMENT: "test", PAYSTACK_SECRET_KEY: "sk_platform",
  MPESA_LIVE_CONSUMER_KEY: "", MPESA_LIVE_SHORTCODE: "", PAYSTACK_LIVE_SECRET_KEY: "", PAYSTACK_BASE_URL: "", WHATSAPP_API_URL: "", SMS_API_KEY: "",
});

import assert from "node:assert/strict";
import { createHmac, randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import * as nextAuth from "next-auth/next";
// Outside a running Next.js server this has no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SWRConfig } from "swr";
import { SessionProvider } from "next-auth/react";
(globalThis as any).React = React;
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { processMpesaCallback } from "../lib/whatsapp/payments/mpesaCallbackHandler";
import { pageDataInclude } from "../lib/company-fetcher";
import { getTravelDashboardData } from "../lib/multi-vertical-dashboard-service";
import { expireTravelHolds } from "../lib/travel/bookings";
import { retryTravelUpdates } from "../lib/travel/travelNotifications";
import { scanAndSendTravelReminders } from "../lib/travel/travelReminderNotifier";
import { POST as paystackWebhook } from "../app/api/webhooks/paystack/route";
import { LIFESTYLE_TEMPLATES } from "../lib/website-builder/registry/lifestyle";
import { StoreContextProvider } from "../contexts/StoreContext";
import { EditableContentProvider } from "../contexts/EditableContentContext";
import TravelSite from "../components/site/layouts/TravelLayout/body/TravelSite";
import * as destinationsApi from "../app/api/admin/destinations/route";
import * as destinationApi from "../app/api/admin/destinations/[id]/route";
import * as packagesApi from "../app/api/admin/travel-packages/route";
import * as packageApi from "../app/api/admin/travel-packages/[id]/route";
import * as departuresApi from "../app/api/admin/travel-departures/route";
import * as departureApi from "../app/api/admin/travel-departures/[departureId]/route";
import * as manifestApi from "../app/api/admin/travel-departures/[departureId]/manifest/route";
import * as bookingsApi from "../app/api/admin/travel-bookings/route";
import * as bookingApi from "../app/api/admin/travel-bookings/[bookingId]/route";
import * as travellersApi from "../app/api/admin/travel-users/route";
import * as travellerApi from "../app/api/admin/travel-users/[userId]/route";
import * as dashboardApi from "../app/api/admin/dashboard/travel/[slug]/route";
import * as inquiriesApi from "../app/api/admin/inquiries/route";
import * as publicApi from "../app/api/site/[slug]/travel/packages/route";
import * as bookApi from "../app/api/site/[slug]/travel/bookings/route";
import * as verifyApi from "../app/api/site/[slug]/travel/bookings/verify/route";
import * as manageApi from "../app/api/site/[slug]/travel/bookings/manage/route";
import * as cancelApi from "../app/api/site/[slug]/travel/bookings/[bookingId]/cancel/route";
import * as reviewsApi from "../app/api/site/[slug]/travel/reviews/route";
import * as mineApi from "../app/api/site/[slug]/me/travel/route";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
let mailWorks = true;
(EmailService as any).sendEmail = async (m: any) => (mailWorks ? (mail.push(m), { success: true, provider: "SMTP" }) : { success: false, error: "mail server is down" });

/** Who is using the website. The admin API reads a bearer token instead. */
let visitor: { id: string; email: string; role: string; companyId?: string | null; name?: string } | null = null;
Object.defineProperty(nextAuth, "getServerSession", { value: async () => (visitor ? { user: visitor } : null), configurable: true });

// ---------------------------------------------------------------- pretend gateways
const mpesaAnswers = new Map<string, { code: string; desc: string }>();
const cards = new Map<string, any>();
let prompts = 0;
let cardPagesOpen = true;
globalThis.fetch = (async (input: any, init: any = {}) => {
  const target = String(input?.url || input);
  const json = (body: any, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  if (target.startsWith("https://mpesa.test/oauth")) return json({ access_token: "t" });
  if (target.endsWith("/processrequest")) {
    const id = `ws_${++prompts}_${randomBytes(4).toString("hex")}`;
    return json({ ResponseCode: "0", CheckoutRequestID: id, MerchantRequestID: `m_${id}` });
  }
  if (target.includes("/stkpushquery/")) {
    const answer = mpesaAnswers.get(JSON.parse(init.body).CheckoutRequestID);
    return answer ? json({ ResponseCode: "0", ResultCode: answer.code, ResultDesc: answer.desc }) : json({ errorMessage: "The transaction is being processed" }, 500);
  }
  if (target === "https://api.paystack.co/transaction/initialize") {
    if (!cardPagesOpen) return json({ status: false, message: "Down" }, 500);
    const sent = JSON.parse(init.body);
    cards.set(sent.reference, { ...sent, status: "abandoned", sentWith: init.headers.Authorization });
    return json({ status: true, data: { authorization_url: `https://checkout.paystack.com/${sent.reference}`, access_code: "x", reference: sent.reference } });
  }
  if (target.startsWith("https://api.paystack.co/transaction/verify/")) {
    const card = cards.get(decodeURIComponent(target.split("/").pop()!));
    return card ? json({ status: true, data: card }) : json({ status: false }, 404);
  }
  throw new Error(`network blocked in tests: ${target}`);
}) as any;

// ---------------------------------------------------------------- people and stores
const id = () => randomBytes(12).toString("hex");
let ip = 0;
async function person(role: string, companyId: string | null, name = role, emailVerified = true) {
  const user = id();
  const email = `${user}@example.com`;
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name, email, role, status: "ACTIVE", isActive: true, authVersion: 1, ...(emailVerified ? { emailVerified: true } : {}), ...(companyId ? { companyId: { $oid: companyId } } : {}) }],
  });
  const token = await encode({ token: { id: user, sub: user, name, email, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token, email, name, role, companyId };
}
type Person = Awaited<ReturnType<typeof person>>;
const browse = (p: Person | null) => (visitor = p && { id: p.user, email: p.email, role: p.role, companyId: p.companyId, name: p.name });

async function staff(companyId: string, name: string, permissions: string[], accessScope = "COMPANY") {
  const p = await person("STAFF", companyId, name);
  const role = await prisma.role.create({ data: { name: `${name}-${id()}`, companyId, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: p.user, companyId, jobTitle: name, department: "Tours", roleId: role.id, accessScope } as any });
  return p;
}
async function store(extra: Record<string, any> = {}) {
  const companyId = id();
  const owner = await person("ADMIN", companyId, "Owner");
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: companyId }, name: "Test Tours", slug: `t${companyId}`, category: "Travel & Tourism", currency: "KES", contactEmail: "tours@example.com", userId: { $oid: owner.user }, ...extra }] as any,
  });
  return { id: companyId, slug: `t${companyId}`, owner };
}
type Store = Awaited<ReturnType<typeof store>>;

interface Call { who?: Person; params?: any; query?: Record<string, string>; body?: any }
async function call(handler: any, method: string, { who, params, query, body }: Call = {}) {
  const target = new URL("http://localhost/api/admin/x");
  for (const [k, v] of Object.entries(query || {})) target.searchParams.set(k, v);
  const req = new NextRequest(target, {
    method,
    headers: { "x-forwarded-for": `10.0.${++ip >> 8}.${ip & 255}`, ...(who ? { authorization: `Bearer ${who.token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  } as any);
  const res: Response = await handler(req, { params: Promise.resolve(params || {}) });
  const isJson = (res.headers.get("content-type") || "").includes("json");
  return { status: res.status, json: isJson ? await res.json() : null, res };
}
async function until(what: string, probe: () => any) {
  for (let i = 0; i < 100; i++) {
    const v = await probe();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0;
const failures: string[] = [];
async function check(name: string, run: () => Promise<void>) {
  if (only && !only.test(name)) return;
  browse(null);
  try {
    await run();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err: any) {
    failures.push(name);
    console.error(`FAIL  ${name}\n      ${String(err?.stack || err).split("\n").slice(0, 6).join("\n      ")}`);
  }
}

/** Making a collection can take seconds on a new database, which would count against the first request. */
async function prepareDatabase() {
  const have = new Set(((await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true, cursor: { batchSize: 1000 } })) as any).cursor.firstBatch.map((c: any) => c.name));
  const need = ["User", "Company", "Role", "StaffProfile", "Consumer", "Client", "TourPackage", "TourDeparture", "TourReview", "Destination", "Location", "Content", "Inquiry", "Expert", "Task",
    "Booking", "PromotionDiscount", "MpesaPrompt", "PaymentSettings", "StoreSettlementBalance", "TransactionLedger", "PaymentException", "CustomerOrder", "Payment", "AuditLog"];
  for (const name of need) if (!have.has(name)) await prisma.$runCommandRaw({ create: name });
}

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const PACKAGE = {
  name: "Mara Safari", description: "Three days in the Mara", duration: "3 Days, 2 Nights", durationDays: 3, price: 10_000, childPrice: 5_000, currency: "KES",
  imageUrl: "https://x.test/mara.jpg", status: "ACTIVE", bookingMode: "INSTANT", supplierCost: 6_000, maxParticipants: 20, category: "Safari",
};
async function addPackage(s: Store, extra: Record<string, any> = {}) {
  const r = await call(packagesApi.POST, "POST", { who: s.owner, body: { ...PACKAGE, ...extra } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data;
}
async function addDeparture(s: Store, tourPackageId: string, extra: Record<string, any> = {}) {
  const r = await call(departuresApi.POST, "POST", { who: s.owner, body: { tourPackageId, departureDate: inDays(20), returnDate: inDays(22), totalCapacity: 10, ...extra } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data;
}
const ANN = { contactName: "Ann Wanjiru", contactEmail: "ann@example.com", contactPhone: "0712345678" };
const book = (s: Store, tourPackageId: string, extra: Record<string, any> = {}) =>
  call(bookApi.POST, "POST", { params: { slug: s.slug }, body: { tourPackageId, adultsCount: 2, childrenCount: 0, ...ANN, ...extra } });
const manage = (s: Store, body: any) => call(manageApi.POST, "POST", { params: { slug: s.slug }, body });
const shown = async (s: Store, query = {}) => (await call(publicApi.GET, "GET", { params: { slug: s.slug }, query })).json.data as any[];
const change = (who: Person, bookingId: string, body: any) => call(bookingApi.PUT, "PUT", { who, params: { bookingId }, body });
const moveDeparture = (who: Person, departureId: string, body: any) => call(departureApi.PUT, "PUT", { who, params: { departureId }, body });
const row = (bookingId: string) => prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
const seats = async (departureId: string) => {
  const d = await prisma.tourDeparture.findUniqueOrThrow({ where: { id: departureId } });
  return [d.bookedSeats, d.status];
};
/** Lets a trip that was booked for later leave today. */
const leaveToday = async (departureId: string) => {
  const at = new Date(new Date().toISOString().slice(0, 10));
  await prisma.tourDeparture.update({ where: { id: departureId }, data: { departureDate: at } });
  await prisma.booking.updateMany({ where: { departureId }, data: { startDate: at } });
};
const answer = async (checkoutRequestId: string, paid: boolean) => {
  mpesaAnswers.set(checkoutRequestId, paid ? { code: "0", desc: "Processed" } : { code: "1032", desc: "Cancelled by user" });
  return processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: checkoutRequestId, ResultCode: 0 } } }, { attempts: 1 });
};
const gateway = async (event: string, data: any, secret = "sk_platform") => {
  const body = JSON.stringify({ event, data });
  const res = await paystackWebhook(new Request("http://localhost/api/webhooks/paystack", {
    method: "POST", body, headers: { "x-paystack-signature": createHmac("sha512", secret).update(body).digest("hex"), "x-forwarded-for": `10.9.${++ip >> 8}.${ip & 255}` },
  }));
  return res.status;
};
const paidByCard = (reference: string, amount: number, extra: any = {}, secret?: string) => {
  cards.set(reference, { ...cards.get(reference), status: "success", amount: amount * 100, currency: "KES", id: 9001, reference });
  return gateway("charge.success", { id: 9001, reference, amount: amount * 100, currency: "KES", metadata: { purpose: "TRAVEL_BOOKING" }, ...extra }, secret);
};
const balance = async (s: Store) => (await prisma.storeSettlementBalance.findUnique({ where: { companyId: s.id } }))?.availableBalance ?? 0;

async function main() {
  await prepareDatabase();
  // ================================================================ A. the whole business, once
  await check("A1 a trip from publishing to review: website, desk, guide, money, messages and reports agree", async () => {
    const s = await store();
    const guide = await staff(s.id, "Guide", ["services.view", "services.manage"], "OWN_RECORDS");
    const accountant = await staff(s.id, "Accountant", ["finance.view", "finance.transactions"]);
    // 1. The store publishes. The customer finds it.
    const pkg = await addPackage(s, { bookingMode: "DEPOSIT", depositPercent: 30, status: "DRAFT" });
    assert.deepEqual(await shown(s), [], "a draft is not on the website");
    assert.equal((await call(packageApi.PUT, "PUT", { who: s.owner, params: { id: pkg.id }, body: { status: "ACTIVE", price: 12_000 } })).status, 200);
    const dep = await addDeparture(s, pkg.id, { totalCapacity: 4, guideId: guide.user });
    const [card] = await shown(s);
    assert.deepEqual([card.name, card.price, card.departures[0].remainingSeats], ["Mara Safari", 12_000, 4]);
    await until("the guide's assignment", () => notices.find((n) => n.eventType === "TASK_ASSIGNED" && n.recipientPolicy.userIds.includes(guide.user)));

    // 2. The customer books and pays the deposit by M-Pesa.
    const made = await book(s, pkg.id, {
      departureId: dep.id, adultsCount: 2, childrenCount: 1, paymentOption: "DEPOSIT", paymentMethod: "MPESA", specialRequests: "Vegetarian meals",
      travelers: [{ fullName: "Ann Wanjiru" }, { fullName: "Ben Otieno", dietaryOrAccessibility: "Nut allergy" }, { fullName: "Cy Otieno", type: "CHILD" }],
    });
    assert.equal(made.status, 201, JSON.stringify(made.json));
    const { booking, payment } = made.json.data;
    assert.deepEqual([booking.totalPrice, payment.amount, booking.status], [29_000, 8_700, "PENDING"], "priced by the server: 2 x 12,000 + 5,000");
    assert.deepEqual(await seats(dep.id), [3, "OPEN"]);

    // 3. The desk sees it at once, waiting for the payment.
    const desk = async (who = s.owner) => (await call(bookingsApi.GET, "GET", { who })).json.data.bookings;
    assert.deepEqual((await desk()).map((b: any) => [b.id, b.awaitingPayment]), [[booking.id, true]]);

    // 5. Safaricom confirms. The booking is confirmed, the store is credited, the customer hears.
    assert.equal((await answer(payment.reference, true)).success, true);
    let b = await row(booking.id);
    assert.deepEqual([b.status, b.paymentStatus, b.amountPaid, b.balanceDue], ["CONFIRMED", "PARTIALLY_PAID", 8_700, 20_300]);
    assert.equal(await balance(s), 8_265, "8,700 less 5%");
    await until("the confirmation email", () => mail.find((m) => m.recipient === ANN.contactEmail && /is confirmed/.test(m.data.message) && /20,300/.test(m.data.message)));

    // 4. A guide limited to their own work sees this booking because they lead the trip, and the manifest.
    assert.deepEqual((await desk(guide)).map((x: any) => x.id), [booking.id]);
    const manifest = (await call(manifestApi.GET, "GET", { who: guide, params: { departureId: dep.id } })).json.data;
    assert.deepEqual(manifest.bookings[0].travelers.map((t: any) => [t.fullName, t.dietaryOrAccessibility]), [["Ann Wanjiru", ""], ["Ben Otieno", "Nut allergy"], ["Cy Otieno", ""]]);

    // The customer pays the rest from their link by card.
    const pay = await manage(s, { action: "PAY", token: booking.token, method: "PAYSTACK" });
    assert.equal(pay.json.payment.amount, 20_300, JSON.stringify(pay.json));
    assert.equal(await paidByCard(pay.json.payment.reference, 20_300), 200);
    b = await row(booking.id);
    assert.deepEqual([b.paymentStatus, b.amountPaid, b.balanceDue], ["PAID", 29_000, 0]);
    assert.equal((await desk(accountant))[0].payments.filter((p: any) => p.status === "PAID").length, 2, "finance sees both payments");

    // 6. The store writes to the customer, who writes back.
    assert.equal((await change(s.owner, booking.id, { messageToCustomer: "We meet at 6am at the office." })).status, 200);
    await until("the store's message", () => mail.find((m) => /6am at the office/.test(m.data.message)));
    assert.equal((await manage(s, { action: "MESSAGE", token: booking.token, message: "Can we be picked up?" })).status, 200);
    assert.ok(notices.find((n) => n.eventType === "CUSTOMER_MESSAGE" && n.message === "Can we be picked up?"));
    const seen = (await call(manageApi.GET, "GET", { params: { slug: s.slug }, query: { token: booking.token } })).json.data;
    assert.deepEqual(seen.messages.slice(-2).map((m: any) => m.from), ["STORE", "CUSTOMER"]);

    // 7. The guide runs the trip.
    assert.equal((await moveDeparture(guide, dep.id, { status: "IN_PROGRESS" })).status, 409, "not before the day");
    await leaveToday(dep.id);
    assert.equal((await moveDeparture(guide, dep.id, { status: "IN_PROGRESS" })).status, 200);
    assert.equal((await moveDeparture(guide, dep.id, { problem: { text: "Flat tyre near Narok", urgent: true } })).status, 200);
    assert.ok(notices.find((n) => n.severity === "CRITICAL" && /Flat tyre/.test(n.message)));
    assert.equal(await prisma.task.count({ where: { companyId: s.id, kind: "ISSUE" } }), 1);
    const done = await moveDeparture(guide, dep.id, { status: "COMPLETED" });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    assert.equal((await row(booking.id)).status, "COMPLETED");
    await until("the managers' notice", () => notices.find((n) => /is finished/.test(n.title)));
    await until("the review invitation", () => mail.find((m) => /leave a review/.test(m.data.message)));

    // 8. Reports.
    const report = await getTravelDashboardData(s.id, "30d");
    assert.deepEqual([report.stats.completedBookings, report.stats.amountCollected, report.stats.outstandingBalance], [1, 29_000, 0]);
    assert.equal(await balance(s), 8_265 + 19_285);
  });

  // ================================================================ B. public website
  await check("B1 visitors never receive supplier costs, view counts, staff notes or drafts", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    await addPackage(s, { name: "Secret plan", status: "DRAFT" });
    await addDeparture(s, pkg.id, { notes: "Pay the ranger in cash", guideName: "Kim" });
    const place = await prisma.location.create({ data: { name: "Narok", slug: `n${id()}` } as any });
    await prisma.destination.create({ data: { companyId: s.id, name: "Hidden", slug: "hidden", country: "Kenya", continent: "Africa", description: "x", bannerImage: "", images: [], activities: [], locationId: place.id, published: false } });
    const pages = [await shown(s), await shown(s, { home: "1" }), await shown(s, { id: pkg.id }), await prisma.company.findUnique({ where: { id: s.id }, select: { TourPackage: pageDataInclude().TourPackage as any, Destination: pageDataInclude().Destination as any } as any })];
    for (const page of pages) assert.equal(JSON.stringify(page).match(/supplierCost|"viewCount"|ranger|Secret plan|Hidden|"notes"/)?.[0], undefined);
    const draft = await prisma.tourPackage.findFirstOrThrow({ where: { companyId: s.id, status: "DRAFT" } });
    assert.equal((await call(publicApi.GET, "GET", { params: { slug: s.slug }, query: { id: draft.id } })).status, 404);
    assert.equal((await book(s, draft.id, { startDate: inDays(9) })).status, 404);
  });
  await check("B2 search, place, date, party size, price and order narrow the list", async () => {
    const s = await store();
    const place = await prisma.location.create({ data: { name: "Coast", slug: `c${id()}` } as any });
    const diani = await prisma.destination.create({ data: { companyId: s.id, name: "Diani", slug: "diani", country: "Kenya", continent: "Africa", description: "x", bannerImage: "", images: [], activities: [], locationId: place.id, published: true } });
    const mara = await addPackage(s);
    await addDeparture(s, mara.id, { departureDate: inDays(10), returnDate: inDays(12), totalCapacity: 3 });
    await addPackage(s, { name: "Beach week", description: "Sun and sand", price: 40_000, category: "Beach", destinationIds: [diani.id], maxParticipants: 4 });
    await addPackage(s, { name: "Dhow cruise", price: 90_000, category: "Beach", destinationIds: [diani.id], maxParticipants: 1, description: "Sail" });
    assert.deepEqual((await shown(s, { destination: "diani" })).map((p) => p.name).sort(), ["Beach week", "Dhow cruise"], "one place, two packages");
    await prisma.tourPackage.deleteMany({ where: { companyId: s.id, name: "Dhow cruise" } });
    const names = async (q: any) => (await shown(s, q)).map((p) => p.name).sort();
    assert.deepEqual(await names({ search: "mara" }), ["Mara Safari"]);
    assert.deepEqual(await names({ search: "(" }), []);
    assert.deepEqual(await names({ destination: "diani" }), ["Beach week"]);
    assert.deepEqual(await names({ category: "safari" }), ["Mara Safari"]);
    assert.deepEqual(await names({ date: inDays(15) }), ["Beach week"], "the safari leaves earlier");
    assert.deepEqual(await names({ guests: "4" }), ["Beach week"], "only three safari places");
    assert.deepEqual(await names({ guests: "5" }), []);
    assert.deepEqual(await names({ maxPrice: "20000" }), ["Mara Safari"]);
    assert.deepEqual((await shown(s, { sort: "priceDesc" })).map((p) => p.name), ["Beach week", "Mara Safari"]);
    assert.equal((await shown(s, { home: "1" }) as any).destinations[0].packages, 1);
  });
  await check("B3 a wrong date, party, departure or price sent by a browser is refused or ignored", async () => {
    const s = await store();
    const open = await addPackage(s, { minParticipants: 2, maxParticipants: 4 });
    const bad = async (extra: any) => (await book(s, open.id, { startDate: inDays(9), ...extra })).status;
    assert.equal(await bad({ startDate: inDays(-1) }), 400);
    assert.equal(await bad({ startDate: inDays(0) }), 400);
    assert.equal(await bad({ startDate: "soon" }), 400);
    assert.equal(await bad({ startDate: undefined }), 400);
    assert.equal(await bad({ adultsCount: 1 }), 400);
    assert.equal(await bad({ adultsCount: 5 }), 400);
    assert.equal(await bad({ contactEmail: "nope" }), 400);
    assert.equal(await bad({ travelers: [1, 2, 3].map((n) => ({ fullName: `P${n}` })) }), 400);
    const cheap = await book(s, open.id, { startDate: inDays(9), totalPrice: 1, amountPaid: 99_999, paymentStatus: "PAID", status: "COMPLETED" });
    assert.deepEqual([cheap.json.data.booking.totalPrice, cheap.json.data.booking.amountPaid, cheap.json.data.booking.status], [20_000, 0, "PENDING"]);
    const timed = await addPackage(s, { name: "Timed" });
    const dep = await addDeparture(s, timed.id);
    const closed = await addDeparture(s, timed.id, { cutoffDate: inDays(1) });
    await prisma.tourDeparture.update({ where: { id: closed.id }, data: { cutoffDate: new Date(Date.now() - DAY) } });
    assert.equal((await book(s, timed.id, { startDate: inDays(9) })).status, 400, "a trip with a timetable needs a departure");
    assert.equal((await book(s, timed.id, { departureId: closed.id })).status, 409);
    assert.equal((await book(s, open.id, { departureId: dep.id })).status, 409, "another package's departure");
  });
  await check("B4 a promo code is priced by the server, scoped, and used up once", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const promo = (code: string, extra = {}) => prisma.promotionDiscount.create({ data: { companyId: s.id, name: code, code: `${code}${id().slice(-6)}`, discountType: "PERCENTAGE", discountValue: 10, startDate: new Date(Date.now() - DAY), endDate: new Date(Date.now() + DAY), status: "ACTIVE", maxRedemptions: 1, applicableTargetType: "TRAVEL", ...extra } as any });
    const good = await promo("SAFARI");
    const gym = await promo("GYM", { applicableTargetType: "FITNESS" });
    const quote = await book(s, pkg.id, { startDate: inDays(9), promoCode: good.code, quote: true });
    assert.deepEqual([quote.json.data.total, quote.json.data.promoDiscount], [18_000, 2_000]);
    assert.equal(await prisma.booking.count({ where: { companyId: s.id } }), 0, "a quote books nothing");
    assert.equal((await book(s, pkg.id, { startDate: inDays(9), promoCode: gym.code })).status, 400);
    assert.equal((await book(s, pkg.id, { startDate: inDays(9), promoCode: good.code })).json.data.booking.totalPrice, 18_000);
    assert.equal((await book(s, pkg.id, { startDate: inDays(9), promoCode: good.code, contactEmail: "other@example.com" })).status, 400);
  });
  await check("B5 a question about a package reaches the store", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const sent = await call(inquiriesApi.POST, "POST", { body: { companyId: s.id, clientName: "Ann", clientEmail: "ann@example.com", message: "Is it safe for toddlers?", propertyId: pkg.id, propertyName: pkg.name } });
    assert.equal(sent.status, 201, JSON.stringify(sent.json));
    assert.equal((await call(inquiriesApi.GET, "GET", { who: s.owner })).json.data.results[0].propertyName, "Mara Safari");
    assert.ok(notices.find((n) => /enquiry from Ann/.test(n.title)));
  });

  // ================================================================ C. seats
  await check("C1 eight people after the last three places: three get them, nobody is overbooked", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const dep = await addDeparture(s, pkg.id, { totalCapacity: 3 });
    const all = await Promise.all(Array.from({ length: 8 }, (_, n) => book(s, pkg.id, { departureId: dep.id, adultsCount: 1, contactEmail: `p${n}@example.com` })));
    assert.deepEqual(all.map((r) => r.status).sort(), [201, 201, 201, 409, 409, 409, 409, 409]);
    assert.deepEqual(await seats(dep.id), [3, "FULL"]);
    assert.equal(await prisma.booking.count({ where: { departureId: dep.id } }), 3);
  });
  await check("C2 a double click books once", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const dep = await addDeparture(s, pkg.id);
    const same = { departureId: dep.id, requestId: "form-1", paymentMethod: "MPESA", paymentOption: "FULL" };
    const first = await book(s, pkg.id, same);
    const again = await book(s, pkg.id, same);
    assert.equal(again.json.data.booking.id, first.json.data.booking.id);
    assert.equal(again.json.data.payment.reference, first.json.data.payment.reference, "and sends one prompt");
    assert.deepEqual(await seats(dep.id), [2, "OPEN"]);
  });
  await check("C3 changing travellers, moving, cancelling and restoring keep the seats right", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const [one, two] = [await addDeparture(s, pkg.id, { totalCapacity: 4 }), await addDeparture(s, pkg.id, { departureDate: inDays(30), returnDate: inDays(32), totalCapacity: 2 })];
    const b = (await book(s, pkg.id, { departureId: one.id })).json.data.booking;
    assert.equal((await change(s.owner, b.id, { adultsCount: 4 })).status, 200);
    assert.deepEqual(await seats(one.id), [4, "FULL"]);
    assert.equal((await change(s.owner, b.id, { adultsCount: 5 })).status, 409);
    assert.deepEqual(await seats(one.id), [4, "FULL"], "a refused change leaves everything as it was");
    assert.equal((await change(s.owner, b.id, { departureId: two.id })).status, 409);
    assert.equal((await change(s.owner, b.id, { departureId: two.id, adultsCount: 2 })).status, 200);
    assert.deepEqual([await seats(one.id), await seats(two.id)], [[0, "OPEN"], [2, "FULL"]]);
    assert.equal((await row(b.id)).startDate!.toISOString().slice(0, 10), inDays(30), "the dates follow the departure");
    assert.equal((await change(s.owner, b.id, { status: "CANCELLED", cancellationReason: "Asked by phone" })).status, 200);
    assert.deepEqual(await seats(two.id), [0, "OPEN"]);
    await book(s, pkg.id, { departureId: two.id, adultsCount: 1 });
    assert.equal((await change(s.owner, b.id, { status: "CONFIRMED" })).status, 409, "no room to restore it");
    assert.deepEqual(await seats(two.id), [1, "OPEN"]);
  });
  await check("C4 seats of an unpaid online booking are released, and late money gets them back or raises an alarm", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const dep = await addDeparture(s, pkg.id, { totalCapacity: 2 });
    const start = async () => (await book(s, pkg.id, { departureId: dep.id, paymentMethod: "MPESA", paymentOption: "FULL" })).json.data;
    const lapse = async (bookingId: string) => {
      await prisma.booking.update({ where: { id: bookingId }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
      await expireTravelHolds();
    };
    const first = await start();
    assert.equal((await book(s, pkg.id, { departureId: dep.id })).status, 409);
    await lapse(first.booking.id);
    assert.deepEqual([(await row(first.booking.id)).status, ...(await seats(dep.id))], ["CANCELLED", 0, "OPEN"]);
    await answer(first.payment.reference, true);
    assert.deepEqual([(await row(first.booking.id)).status, ...(await seats(dep.id))], ["CONFIRMED", 2, "FULL"]);

    await change(s.owner, first.booking.id, { status: "CANCELLED" });
    const second = await start();
    await lapse(second.booking.id);
    await book(s, pkg.id, { departureId: dep.id });
    await answer(second.payment.reference, true);
    const stuck = await row(second.booking.id);
    assert.deepEqual([stuck.status, stuck.amountPaid], ["CANCELLED", 20_000], "the money is on record");
    assert.ok(notices.find((n) => n.severity === "CRITICAL" && n.resourceId === stuck.id && /could not be restored/.test(n.message)));
    assert.deepEqual(await seats(dep.id), [2, "FULL"]);
  });

  // ================================================================ D. money
  await check("D1 returning from the card page proves nothing; the gateway's word counts once", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const { booking, payment } = (await book(s, pkg.id, { startDate: inDays(9), paymentMethod: "PAYSTACK", paymentOption: "FULL" })).json.data;
    assert.match(payment.authorizationUrl, /checkout.paystack.com/);
    const back = () => call(verifyApi.POST, "POST", { params: { slug: s.slug }, body: { token: booking.token, reference: payment.reference } });
    assert.equal((await back()).json.data.status, "PENDING");
    assert.equal(await gateway("charge.success", { id: 1, reference: payment.reference, amount: 2_000_000, currency: "KES" }, "sk_wrong"), 400);
    assert.equal((await row(booking.id)).amountPaid, 0);
    await paidByCard(payment.reference, 20_000);
    await Promise.all([paidByCard(payment.reference, 20_000), back(), back(), paidByCard(payment.reference, 20_000)]);
    const b = await row(booking.id);
    assert.deepEqual([b.status, b.amountPaid, b.paymentStatus], ["CONFIRMED", 20_000, "PAID"]);
    assert.equal(await balance(s), 19_000);
    assert.equal(await prisma.transactionLedger.count({ where: { companyId: s.id, entryType: "COLLECTION_CUSTOMER" } }), 1);
  });
  await check("D2 a declined payment can be tried again; another currency is not accepted as shillings", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const { booking, payment } = (await book(s, pkg.id, { startDate: inDays(9), paymentMethod: "MPESA", paymentOption: "FULL" })).json.data;
    await answer(payment.reference, false);
    assert.deepEqual([(await row(booking.id)).status, (await row(booking.id)).amountPaid], ["PENDING", 0]);
    const card = (await manage(s, { action: "PAY", token: booking.token, method: "PAYSTACK" })).json.payment;
    await paidByCard(card.reference, 20_000, { currency: "NGN" });
    assert.equal((await row(booking.id)).amountPaid, 0);
    assert.equal(await prisma.paymentException.count({ where: { reference: card.reference } }), 1);
    await paidByCard(card.reference, 20_000);
    assert.equal((await row(booking.id)).paymentStatus, "PAID");
    assert.equal((await manage(s, { action: "PAY", token: booking.token, method: "MPESA" })).status, 409, "nothing left to pay");
  });
  await check("D3 a store's own key settles only what that store collected", async () => {
    const own = async (key: string) => {
      const s = await store();
      const settings = await prisma.paymentSettings.create({ data: { company: { connect: { id: s.id } }, isGhubaEnabled: false, isPaystackEnabled: true, paystackSecretKey: key, paystackPublicKey: "pk" } as any });
      await prisma.company.update({ where: { id: s.id }, data: { PaymentSettings: { connect: { id: settings.id } } } as any }).catch(() => {});
      return s;
    };
    const [a, b] = [await own("sk_a"), await own("sk_b")];
    const pkg = await addPackage(a);
    const { booking, payment } = (await book(a, pkg.id, { startDate: inDays(9), paymentMethod: "PAYSTACK", paymentOption: "FULL" })).json.data;
    assert.equal(cards.get(payment.reference).sentWith, "Bearer sk_a", "collected with the store's own key");
    await paidByCard(payment.reference, 20_000, { metadata: { purpose: "TRAVEL_BOOKING", companyId: b.id } }, "sk_b");
    assert.equal((await row(booking.id)).amountPaid, 0, "another store cannot confirm it");
    await paidByCard(payment.reference, 20_000, { metadata: { purpose: "TRAVEL_BOOKING", companyId: a.id } }, "sk_a");
    assert.equal((await row(booking.id)).amountPaid, 20_000);
    assert.equal(await balance(a), 0, "the platform holds none of it");
  });
  await check("D4 cash is recorded once, by people allowed to, and never beyond the balance", async () => {
    const s = await store();
    const clerk = await staff(s.id, "Desk", ["services.view", "services.manage"]);
    const cashier = await staff(s.id, "Cashier", ["finance.transactions"]);
    const pkg = await addPackage(s);
    const b = (await book(s, pkg.id, { startDate: inDays(9) })).json.data.booking;
    const pay = (who: Person, amount: number, ref = "QWE1") => change(who, b.id, { recordPaymentAmount: amount, paymentMethod: "MPESA", paymentReference: ref });
    assert.equal((await pay(clerk, 5_000)).status, 403);
    assert.equal((await pay(cashier, 25_000)).status, 400);
    assert.equal((await pay(cashier, 5_000)).status, 200);
    assert.deepEqual([(await row(b.id)).status, (await row(b.id)).balanceDue], ["CONFIRMED", 15_000]);
    assert.equal((await pay(cashier, 5_000, "qwe1")).status, 409, "the same code twice");
    assert.equal((await change(cashier, b.id, { status: "CANCELLED" })).status, 403, "finance does not run bookings");
    assert.equal(await balance(s), 0, "the platform did not receive it");
  });
  await check("D5 refunds: partial keeps the trip, the gateway's own notice is not counted twice, credit goes back", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const { booking, payment } = (await book(s, pkg.id, { startDate: inDays(9), paymentMethod: "PAYSTACK", paymentOption: "FULL" })).json.data;
    await paidByCard(payment.reference, 20_000);
    assert.equal((await change(s.owner, booking.id, { refundAmount: 30_000 })).status, 400);
    assert.equal((await change(s.owner, booking.id, { refundAmount: 5_000, refundReference: "R1" })).status, 200);
    let b = await row(booking.id);
    assert.deepEqual([b.status, b.paymentStatus, b.refundAmount, b.balanceDue], ["CONFIRMED", "PARTIALLY_REFUNDED", 5_000, 0]);
    const report = (amount: number, refund: string) => gateway("refund.processed", { id: refund, transaction_reference: payment.reference, amount: amount * 100, currency: "KES" });
    await report(5_000, "rf1");
    await report(5_000, "rf1");
    assert.equal((await row(booking.id)).refundAmount, 5_000);
    assert.equal(await balance(s), 14_250);
    await manage(s, { action: "CANCEL", token: booking.token, reason: "Ill" });
    b = await row(booking.id);
    assert.equal(b.status, "CANCELLED");
    const alert = (await getTravelDashboardData(s.id, "30d")).alerts.find((a) => a.id === "refunds-to-settle");
    assert.equal(alert?.count, 1, "the store is reminded of the money it holds");
    await report(15_000, "rf2");
    b = await row(booking.id);
    assert.deepEqual([b.paymentStatus, b.refundAmount], ["REFUNDED", 20_000]);
    assert.equal(await balance(s), 0);
    const totals = (await getTravelDashboardData(s.id, "30d")).stats;
    assert.deepEqual([totals.amountCollected, totals.totalRefunds], [0, 20_000]);
  });
  await check("D6 a request is confirmed before any money moves", async () => {
    const s = await store();
    const pkg = await addPackage(s, { bookingMode: "REQUEST_TO_BOOK" });
    const made = (await book(s, pkg.id, { startDate: inDays(9), paymentMethod: "MPESA", paymentOption: "FULL" })).json.data;
    assert.equal(made.payment, null);
    assert.equal((await manage(s, { action: "PAY", token: made.booking.token, method: "MPESA" })).status, 409);
    await change(s.owner, made.booking.id, { status: "CONFIRMED" });
    const pay = await manage(s, { action: "PAY", token: made.booking.token, method: "MPESA", phone: "0722000111" });
    assert.equal(pay.json.payment.amount, 20_000);
    await answer(pay.json.payment.reference, true);
    assert.equal((await row(made.booking.id)).paymentStatus, "PAID");
  });
  await check("D7 when the card page will not open, the booking is kept and the customer is told", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    cardPagesOpen = false;
    const made = await book(s, pkg.id, { startDate: inDays(9), paymentMethod: "PAYSTACK", paymentOption: "FULL" });
    cardPagesOpen = true;
    assert.equal(made.status, 201);
    assert.match(made.json.data.paymentProblem, /could not be opened/);
    assert.equal((await manage(s, { action: "PAY", token: made.json.data.booking.token, method: "PAYSTACK" })).status, 200);
  });
  await check("D8 bookings from before this change still settle once", async () => {
    const s = await store();
    const old = async (extra: any) => prisma.booking.create({ data: { companyId: s.id, bookingRef: `TRV-20260101-${id().slice(-6).toUpperCase()}`, title: "Old", bookingType: "TOUR_PACKAGE_BOOKING", totalPrice: 1000, balanceDue: 1000, currency: "KES", status: "PENDING", ...ANN, startDate: new Date(Date.now() + 9 * DAY), ...extra } as any });
    const open = await old({});
    await paidByCard(open.bookingRef!, 1000);
    await paidByCard(open.bookingRef!, 1000);
    assert.deepEqual([(await row(open.id)).status, (await row(open.id)).amountPaid], ["CONFIRMED", 1000]);
    const paid = await old({ amountPaid: 1000, status: "CONFIRMED" });
    await prisma.booking.update({ where: { id: paid.id }, data: { auditLog: [{ action: "PAYMENT_VERIFIED", reference: paid.bookingRef }] } });
    await paidByCard(paid.bookingRef!, 1000);
    assert.equal((await row(paid.id)).amountPaid, 1000);
  });

  // ================================================================ E. staff and stores
  await check("E1 staff see and do what their role allows, and nothing in another store", async () => {
    const [s, other] = [await store(), await store()];
    const [mine, viewer, desk] = [
      await staff(s.id, "Guide", ["services.view", "services.manage"], "OWN_RECORDS"),
      await staff(s.id, "Support", ["services.view"]),
      await staff(s.id, "Desk", ["services.view", "services.manage"]),
    ];
    const pkg = await addPackage(s);
    const b = (await book(s, pkg.id, { startDate: inDays(9) })).json.data.booking;
    const list = async (who: Person) => (await call(bookingsApi.GET, "GET", { who })).json.data?.bookings?.length;
    assert.deepEqual([await list(mine), await list(viewer), await list(desk), await list(other.owner)], [0, 1, 1, 0]);
    assert.equal((await change(mine, b.id, { notes: "x" })).status, 404);
    assert.equal((await change(viewer, b.id, { status: "CONFIRMED" })).status, 403);
    assert.equal((await change(other.owner, b.id, { status: "CONFIRMED" })).status, 404);
    assert.equal((await change(desk, b.id, { status: "CONFIRMED", assignedToId: mine.user })).status, 200);
    await until("the assignment notice", () => notices.find((n) => n.resourceId === b.id && n.eventType === "TASK_ASSIGNED" && n.recipientPolicy.userIds[0] === mine.user));
    assert.equal((await change(desk, b.id, { assignedToId: other.owner.user })).status, 404, "only people who work here");
    assert.equal(await list(mine), 1);
    assert.equal((await change(mine, b.id, { notes: "Called them" })).status, 200);
    for (const body of [{ totalPrice: 1 }, { status: "CANCELLED" }, { assignedToId: desk.user }, { recordPaymentAmount: 10 }, { refundAmount: 10 }]) assert.equal((await change(mine, b.id, body)).status, 403, JSON.stringify(body));
    assert.equal((await call(bookingApi.DELETE, "DELETE", { who: mine, params: { bookingId: b.id } })).status, 403);
    assert.equal((await change(mine, b.id, { problem: { text: "No answer on the phone" } })).status, 200);
    assert.ok(notices.find((n) => /No answer/.test(n.message)));
    assert.equal((await call(dashboardApi.GET, "GET", { who: mine, params: { slug: s.id } })).status, 403);
    assert.equal((await call(dashboardApi.GET, "GET", { who: s.owner, params: { slug: s.id } })).status, 200);
    const dep = await addDeparture(s, pkg.id);
    assert.equal((await call(manifestApi.GET, "GET", { who: mine, params: { departureId: dep.id } })).status, 404);
    assert.equal((await call(manifestApi.GET, "GET", { who: other.owner, params: { departureId: dep.id } })).status, 404);
    assert.equal((await moveDeparture(mine, dep.id, { totalCapacity: 50 })).status, 403);
    assert.equal((await call(bookingsApi.POST, "POST", { who: other.owner, body: { title: "x", bookingType: "TOUR_PACKAGE_BOOKING", startDate: inDays(9), endDate: inDays(10), totalPrice: 1, contactName: "x", tourPackageId: pkg.id } })).status, 404);
  });
  await check("E2 a booking moves only the way a trip does", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const b = (await book(s, pkg.id, { startDate: inDays(9) })).json.data.booking;
    assert.equal((await change(s.owner, b.id, { status: "COMPLETED" })).status, 409);
    await change(s.owner, b.id, { status: "CONFIRMED" });
    assert.equal((await change(s.owner, b.id, { status: "COMPLETED" })).status, 409, "it has not started");
    assert.equal((await change(s.owner, b.id, { startDate: inDays(12), endDate: inDays(11) })).status, 400);
    assert.equal((await change(s.owner, b.id, { startDate: "never" })).status, 400);
    await prisma.booking.update({ where: { id: b.id }, data: { startDate: new Date(Date.now() - 2 * DAY) } });
    assert.equal((await change(s.owner, b.id, { status: "COMPLETED" })).status, 200);
    assert.equal((await change(s.owner, b.id, { status: "CANCELLED" })).status, 409);
  });
  await check("E3 the desk books for a caller, takes a deposit, and a booking with money is never deleted", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const dep = await addDeparture(s, pkg.id);
    const traveller = await call(travellersApi.POST, "POST", { who: s.owner, body: { name: "Dee", email: `${id()}@example.com`, password: "longenough", phone: "0733" } });
    assert.equal(traveller.status, 201, JSON.stringify(traveller.json));
    const base = { title: "Mara", bookingType: "TOUR_PACKAGE_BOOKING", startDate: inDays(20), endDate: inDays(22), totalPrice: 20_000, tourPackageId: pkg.id, departureId: dep.id, adultsCount: 2 };
    assert.equal((await call(bookingsApi.POST, "POST", { who: s.owner, body: base })).status, 400, "someone must be travelling");
    const made = await call(bookingsApi.POST, "POST", { who: s.owner, body: { ...base, clientId: traveller.json.data.id, amountPaid: 6_000, paymentMethod: "CASH" } });
    assert.equal(made.status, 201, JSON.stringify(made.json));
    assert.deepEqual([made.json.data.status, made.json.data.balanceDue, made.json.data.customerName], ["CONFIRMED", 14_000, "Dee"]);
    const drop = (bookingId: string) => call(bookingApi.DELETE, "DELETE", { who: s.owner, params: { bookingId } });
    assert.equal((await drop(made.json.data.id)).status, 409);
    const wrong = await call(bookingsApi.POST, "POST", { who: s.owner, body: { ...base, contactName: "Typo" } });
    assert.deepEqual(await seats(dep.id), [4, "OPEN"]);
    assert.equal((await drop(wrong.json.data.id)).status, 200);
    assert.deepEqual(await seats(dep.id), [2, "OPEN"]);
    const userId = traveller.json.data.userId;
    assert.equal((await call(travellerApi.PUT, "PUT", { who: s.owner, params: { userId }, body: { name: "Dee K" } })).status, 200);
    assert.equal((await call(travellersApi.GET, "GET", { who: s.owner })).json.data[0].name, "Dee K");
    assert.equal((await call(travellerApi.DELETE, "DELETE", { who: s.owner, params: { userId } })).status, 409);
    assert.equal((await call(packageApi.DELETE, "DELETE", { who: s.owner, params: { id: pkg.id } })).status, 409, "a booked package is archived, not deleted");
  });
  await check("E5 one deleted customer account does not hide the store's bookings", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const dep = await addDeparture(s, pkg.id);
    const made = (await book(s, pkg.id, { departureId: dep.id })).json.data.booking;
    const gone = await prisma.consumer.create({ data: { userId: id(), companyId: s.id } });
    await prisma.booking.update({ where: { id: made.id }, data: { consumerId: gone.id, contactName: null } });
    const list = await call(bookingsApi.GET, "GET", { who: s.owner });
    assert.deepEqual([list.status, list.json.data?.bookings?.length, list.json.data?.bookings?.[0]?.customerName], [200, 1, "Guest"]);
    assert.equal((await change(s.owner, made.id, { status: "CONFIRMED" })).status, 200);
    assert.equal((await call(manifestApi.GET, "GET", { who: s.owner, params: { departureId: dep.id } })).status, 200);
    const dashboard = await call(dashboardApi.GET, "GET", { who: s.owner, params: { slug: s.id } });
    assert.equal(dashboard.json.data.recentBookings.length, 1);
  });
  await check("E4 moving or cancelling a departure reaches everyone booked on it", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const dep = await addDeparture(s, pkg.id);
    const people = ["one@example.com", "two@example.com"];
    const ids: string[] = [];
    for (const contactEmail of people) ids.push((await book(s, pkg.id, { departureId: dep.id, contactEmail })).json.data.booking.id);
    assert.equal((await moveDeparture(s.owner, dep.id, { totalCapacity: 3 })).status, 409);
    assert.equal((await moveDeparture(s.owner, dep.id, { departureDate: inDays(40), returnDate: inDays(42) })).status, 200);
    for (const bookingId of ids) assert.equal((await row(bookingId)).startDate!.toISOString().slice(0, 10), inDays(40));
    for (const p of people) await until(`the new date to ${p}`, () => mail.find((m) => m.recipient === p && /has been changed/.test(m.data.message)));
    assert.equal((await moveDeparture(s.owner, dep.id, { messageToTravellers: "Bring a warm jacket" })).status, 200);
    for (const p of people) await until(`the news to ${p}`, () => mail.find((m) => m.recipient === p && /warm jacket/.test(m.data.message)));
    assert.equal((await moveDeparture(s.owner, dep.id, { status: "CANCELLED", reason: "Road closed" })).status, 200);
    for (const bookingId of ids) assert.equal((await row(bookingId)).status, "CANCELLED");
    for (const p of people) await until(`the cancellation to ${p}`, () => mail.find((m) => m.recipient === p && /Road closed/.test(m.data.message)));
    assert.deepEqual(await seats(dep.id), [0, "CANCELLED"]);
    assert.equal((await moveDeparture(s.owner, dep.id, { status: "OPEN" })).status, 409);
    assert.equal((await call(departureApi.DELETE, "DELETE", { who: s.owner, params: { departureId: dep.id } })).status, 409);
  });

  // ================================================================ F. customers and messages
  await check("F1 a booking opens for its customer only", async () => {
    const [s, other] = [await store(), await store()];
    const pkg = await addPackage(s);
    const [ann, thief] = [await person("CUSTOMER", null, "Ann"), await person("CUSTOMER", null, "Thief", false)];
    browse(ann);
    const b = (await book(s, pkg.id, { startDate: inDays(9), contactEmail: "work@example.com" })).json.data.booking;
    const trips = async (at = s) => (await call(mineApi.GET, "GET", { params: { slug: at.slug } })).json.items.map((t: any) => t.id);
    assert.deepEqual([await trips(), await trips(other)], [[b.id], []]);
    assert.equal((await prisma.consumer.findUniqueOrThrow({ where: { userId: ann.user } })).id, (await row(b.id)).consumerId, "linked to the customer record");
    // Someone who types the customer's address at sign-up has not proved it is theirs.
    await prisma.booking.update({ where: { id: b.id }, data: { contactEmail: thief.email } });
    browse(thief);
    assert.deepEqual(await trips(), []);
    assert.equal((await call(cancelApi.POST, "POST", { params: { slug: s.slug, bookingId: b.id }, body: {} })).status, 404);
    browse(null);
    assert.equal((await call(mineApi.GET, "GET", { params: { slug: s.slug } })).status, 401);
    const find = (contact: string, at = s) => manage(at, { action: "FIND", reference: b.bookingRef.toLowerCase(), contact });
    assert.equal((await find("+254 712 345 678")).json.data.id, b.id);
    assert.equal((await find("0799999999")).status, 404);
    assert.equal((await find(thief.email, other)).status, 404);
    const open = (token: string, at = s) => call(manageApi.GET, "GET", { params: { slug: at.slug }, query: { token } });
    assert.equal((await open(b.token)).status, 200);
    assert.equal((await open(b.token, other)).status, 404);
    assert.equal((await open(`${b.token.slice(0, -2)}aa`)).status, 404);
    assert.doesNotMatch(JSON.stringify((await open(b.token)).json), /supplierCost|auditLog|"notes"/);
    browse(ann);
    assert.equal((await call(cancelApi.POST, "POST", { params: { slug: s.slug, bookingId: b.id }, body: { reason: "Ill" } })).status, 200);
    assert.equal((await manage(s, { action: "CANCEL", token: b.token })).status, 409);
    browse(null);
  });
  await check("F2 a message that fails is retried, and recorded as sent only when it was", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    mailWorks = false;
    const b = (await book(s, pkg.id, { startDate: inDays(9), contactEmail: "retry@example.com" })).json.data.booking;
    const update = async () => ((await row(b.id)).customerUpdates as any[])[0];
    await until("the failure", async () => (await update()).status === "FAILED");
    mailWorks = true;
    await prisma.booking.update({ where: { id: b.id }, data: { customerUpdateDueAt: new Date(Date.now() - 1000) } });
    await retryTravelUpdates();
    assert.deepEqual([(await update()).status, (await update()).attempts, (await update()).channel], ["SENT", 2, "EMAIL"]);
    await retryTravelUpdates();
    assert.equal(mail.filter((m) => m.recipient === "retry@example.com").length, 1);
  });
  await check("F3 balance and departure reminders go out once", async () => {
    const s = await store();
    const pkg = await addPackage(s, { departureLocation: "Uhuru Gardens" });
    const b = (await book(s, pkg.id, { startDate: inDays(9), contactEmail: "soon@example.com" })).json.data.booking;
    await change(s.owner, b.id, { status: "CONFIRMED" });
    await prisma.booking.update({ where: { id: b.id }, data: { startDate: new Date(Date.now() + 1.5 * DAY) } });
    await scanAndSendTravelReminders();
    await scanAndSendTravelReminders();
    const got = mail.filter((m) => m.recipient === "soon@example.com").map((m) => m.data.message);
    assert.equal(got.filter((m) => /still to be paid/.test(m)).length, 1);
    assert.equal(got.filter((m) => /Uhuru Gardens/.test(m)).length, 1);
  });
  await check("F4 only people who travelled may review, once for each trip", async () => {
    const s = await store();
    const pkg = await addPackage(s);
    const ann = await person("CUSTOMER", null, "Ann");
    browse(ann);
    const review = () => call(reviewsApi.POST, "POST", { params: { slug: s.slug }, body: { tourPackageId: pkg.id, rating: 5, body: "Wonderful guide" } });
    const b = (await book(s, pkg.id, { startDate: inDays(9) })).json.data.booking;
    assert.equal((await review()).status, 403);
    await prisma.booking.update({ where: { id: b.id }, data: { status: "COMPLETED" } });
    const made = await review();
    assert.equal(made.status, 201, JSON.stringify(made.json));
    assert.doesNotMatch(JSON.stringify(made.json), /userId|bookingId/);
    assert.equal((await review()).status, 403);
    browse(null);
    assert.deepEqual((await shown(s)).map((p) => [p.rating, p.reviewCount]), [[5, 1]]);
  });

  // ================================================================ G. destinations and the website builder
  await check("G1 a destination is added, published, edited and taken down from the admin", async () => {
    const s = await store();
    const made = await call(destinationsApi.POST, "POST", { who: s.owner, body: { name: "Diani", country: "Kenya", continent: "Africa", description: "White sand", published: false } });
    assert.equal(made.status, 201, JSON.stringify(made.json));
    const place = made.json.data.data;
    const seen = async () => (await shown(s, { home: "1" }) as any).destinations.map((d: any) => d.name);
    const patch = (body: any) => call(destinationApi.PATCH, "PATCH", { who: s.owner, params: { id: place.id }, body });
    assert.deepEqual(await seen(), []);
    assert.equal((await patch({ published: true, name: "Diani Beach" })).status, 200);
    assert.deepEqual(await seen(), ["Diani Beach"]);
    await patch({ published: false });
    assert.deepEqual(await seen(), []);
  });
  await check("G2 every section of the builder's template appears, takes its text, and invents nothing", async () => {
    const template = (LIFESTYLE_TEMPLATES as any)["travel@v1"];
    const home = {
      packages: [{ id: "p1", name: "Mara Safari", description: "x", duration: "3 days", price: 9500, currency: "KES", images: [], destinations: [], departures: [], category: "Safari" }], categories: ["Safari"],
      destinations: [{ id: "d1", name: "Diani", country: "Kenya", slug: "diani", image: "", packages: 1 }], videos: [{ id: "v1", title: "Mara at dawn", location: null, duration: null, category: null, videoUrl: "https://youtu.be/abcdefgh", thumbnail: null }],
    };
    const full = {
      id: "c1", slug: "t1", name: "Test Tours", heroSlides: [], Expert: [{ id: "e1", specialty: "Safaris", user: { name: "Kim Guide" } }], blogs: [{ id: "b1", title: "Packing list", slug: "packing" }],
      testimonials: [{ id: "q1", quote: "Lovely trip", status: "APPROVED" }, { id: "q2", quote: "Not checked yet", status: "PENDING" }], appPromos: [{ headline: "Our app", subheading: "x", buttons: [{ label: "Get it", href: "https://x.test/app" }] }],
    };
    const page = (store: any, data: any, sections?: any[], editing = false) =>
      renderToStaticMarkup(
        createElement(SessionProvider as any, { session: null }, createElement(SWRConfig, { value: { fallback: { "/api/site/t1/travel/packages?home=1": { data } } } } as any,
          createElement(StoreContextProvider as any, { initialData: store },
            createElement(EditableContentProvider as any, { isEditorMode: editing },
              createElement(TravelSite as any, { pageData: { ...store, sections }, companyId: "c1" }))))),
      );
    const own = ["Mara Safari", "KES 9,500", "Diani", "Kim Guide", "Packing list", "Mara at dawn", "Lovely trip", "Our app", "Plan your trip with us"];
    const saved = template.authenticSections.map((x: any, i: number) => ({ id: x.id, component: x.component, type: x.type, name: x.name, visible: true, order: i, content: x.defaultContent }));
    for (const html of [page(full, home), page(full, home, saved)]) {
      for (const text of own) assert.ok(html.includes(text), `missing: ${text}`);
      assert.doesNotMatch(html, /Not checked yet|KES 0\b|Secret Flight/);
    }
    const renamed = page(full, home, saved.map((x: any) => (x.id === "travel-listings" ? { ...x, content: { title: "Our autumn trips" } } : x)));
    assert.ok(renamed.includes("Our autumn trips"), "the builder's title is used");
    const hidden = page(full, home, saved.map((x: any) => (x.id === "travel-listings" ? { ...x, visible: false } : x)));
    assert.ok(!hidden.includes("KES 9,500"), "a hidden section is hidden");
    const bare = page({ id: "c1", slug: "t1", name: "New Tours" }, { packages: [], categories: [], destinations: [], videos: [] });
    assert.doesNotMatch(bare, /Bali|Kyoto|Sophia|Alex Johnson|youtube|App Store|\$|45\+/, "a new store shows no invented trips, people or prices");
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  await prisma.$disconnect();
  process.exit(failures.length ? 1 : 0);
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
