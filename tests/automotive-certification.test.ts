/**
 * tests/automotive-certification.test.ts
 *
 * A dealership's work through the real API routes and a real database: publishing vehicles, enquiries, test drives,
 * reservations, payments, sales, staff access, messages and tenant isolation. Every customer journey runs for both
 * website themes. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/automotive_test?replicaSet=rs0" npm run test:automotive-business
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
Object.assign(process.env, { WHATSAPP_API_URL: "", SMS_API_KEY: "" });

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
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
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
(globalThis as any).React = React;
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { getAutomotiveDashboardData } from "../lib/multi-vertical-dashboard-service";
import { sendViewingReminders } from "../lib/properties/viewingReminders";
import { scanAndSendDueServiceReminders } from "../lib/automotive/serviceRetentionNotifier";
import { isVehicleBusiness } from "../lib/automotive/business";
import { readMileage } from "../lib/automotive/vehicleStatus";
import { getVehicleFacets } from "../lib/automotive/publicVehicles";
import * as postListing from "../app/api/admin/post-market-list/route";
import * as listingsApi from "../app/api/admin/my-market-place/route";
import * as listingApi from "../app/api/admin/my-market-place/[id]/route";
import * as statusApi from "../app/api/admin/automotive/status/route";
import * as reconApi from "../app/api/admin/automotive/recon/route";
import * as marginsApi from "../app/api/admin/automotive/margins/route";
import * as tradeInsApi from "../app/api/admin/automotive/trade-ins/route";
import * as financingApi from "../app/api/admin/automotive/financing/route";
import * as leaderboardApi from "../app/api/admin/automotive/leaderboard/route";
import * as serviceReminderApi from "../app/api/admin/automotive/service-reminder/route";
import * as paymentsApi from "../app/api/admin/automotive/deals/[offerId]/payments/route";
import * as cronApi from "../app/api/cron/automotive/service-reminders/route";
import * as inquiriesApi from "../app/api/admin/inquiries/route";
import * as inquiryApi from "../app/api/admin/inquiries/[inquiryId]/route";
import * as replyApi from "../app/api/admin/inquiries/[inquiryId]/reply/route";
import * as showingsApi from "../app/api/admin/showings/route";
import * as showingApi from "../app/api/admin/showings/[showingId]/route";
import * as offersApi from "../app/api/admin/offers/route";
import * as offerApi from "../app/api/admin/offers/[offerId]/route";
import * as agentsApi from "../app/api/admin/sales-agents/route";
import * as vehiclesApi from "../app/api/site/[slug]/automotive/vehicles/route";
import * as reserveApi from "../app/api/site/[slug]/automotive/reserve/route";
import * as requestsApi from "../app/api/site/[slug]/automotive/requests/route";
import * as rentalApi from "../app/api/site/[slug]/automotive/rental-booking/route";
import * as workshopApi from "../app/api/site/[slug]/automotive/service-booking/route";
import * as mineApi from "../app/api/site/[slug]/me/automotive/route";
import * as flagApi from "../app/api/site/productsByFlag/route";
import * as savedApi from "../app/api/site/[slug]/me/automotive/saved/route";
import * as ghubaListingApi from "../app/api/ghuba/listings/[id]/route";
import { NOT_WEBSITE_ONLY } from "../lib/marketplace/websiteOnly";
import { getCategoryDefaultData } from "../lib/defaultStoreData";
import { AUTOMOTIVE_TEMPLATES } from "../lib/website-builder/registry/automotive";
import { StoreContextProvider } from "../contexts/StoreContext";
import { EditableContentProvider } from "../contexts/EditableContentContext";
import AutomotiveSite from "../components/site/layouts/AutomotiveLayout/body/AutomotiveSite";
import Automotive2Site from "../components/site/layouts/Automotive2Layout/body/Automotive2Site";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
let mailWorks = true;
(EmailService as any).sendEmail = async (m: any) => (mailWorks ? (mail.push(m), { success: true, provider: "SMTP" }) : { success: false, error: "mail server is down" });
globalThis.fetch = (async (input: any) => { throw new Error(`network blocked in tests: ${String(input?.url || input)}`); }) as any;

/** Who is using the website. The admin API reads a bearer token instead. */
let visitor: any = null;
Object.defineProperty(nextAuth, "getServerSession", { value: async () => (visitor ? { user: visitor } : null), configurable: true });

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

const THEMES = ["Car Dealership", "Car Dealership 2"] as const;
async function dealership(variant: string = THEMES[0], extra: Record<string, any> = {}) {
  const companyId = id();
  const owner = await person("ADMIN", companyId, "Owner");
  const categoryId = id();
  await prisma.$runCommandRaw({ insert: "ProductCategory", documents: [{ _id: { $oid: categoryId }, name: `Cars ${companyId}`, slug: `cars-${companyId}`, companyId: { $oid: companyId }, status: "ACTIVE", productCount: 0, subcategories: [], localization: {}, attributes: {},
    ...Object.fromEntries(["description", "longDescription", "seoTitle", "seoDescription", "createdBy", "updatedBy", "imageAlt"].map((f) => [f, "Cars"])) }] as any });
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: companyId }, name: "Test Motors", slug: `m${companyId}`, category: "Automotive", variant, currency: "KES", showOnGhuba: true, contactEmail: "sales@example.com", userId: { $oid: owner.user }, ...extra }] as any,
  });
  return { id: companyId, slug: `m${companyId}`, owner, categoryId };
}
type Dealer = Awaited<ReturnType<typeof dealership>>;
async function staff(companyId: string, name: string, permissions: string[], accessScope = "COMPANY") {
  const p = await person("STAFF", companyId, name);
  const role = await prisma.role.create({ data: { name: `${name}-${id()}`, companyId, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: p.user, companyId, jobTitle: name, department: "Sales", roleId: role.id, accessScope } as any });
  return p;
}

interface Call { who?: Person; params?: any; query?: Record<string, string>; body?: any }
async function call(handler: any, method: string, { who, params, query, body }: Call = {}) {
  // The website and the admin APIs read the session differently; staff calls must not look like a visitor's.
  const before = visitor;
  if (who) browse(who);
  const target = new URL("http://localhost/api/x");
  for (const [k, v] of Object.entries(query || {})) target.searchParams.set(k, v);
  const req = new NextRequest(target, {
    method,
    headers: { "x-forwarded-for": `10.0.${++ip >> 8}.${ip & 255}`, ...(who ? { authorization: `Bearer ${who.token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  } as any);
  try {
    const res: Response = await handler(req, { params: Promise.resolve(params || {}) });
    return { status: res.status, json: (res.headers.get("content-type") || "").includes("json") ? await res.json() : null };
  } finally {
    visitor = before;
  }
}
const ok = (r: { status: number; json: any }, status = 200) => (assert.equal(r.status, status, JSON.stringify(r.json)), r.json.data);
const refused = (r: { status: number; json: any }, status: number, message?: RegExp) => {
  assert.equal(r.status, status, JSON.stringify(r.json));
  if (message) assert.match(r.json.message || r.json.error || "", message);
};
async function until<T>(what: string, probe: () => T | Promise<T>) {
  for (let i = 0; i < 120; i++) {
    const v = await probe();
    if (v) return v as NonNullable<T>;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`Timed out waiting for ${what}`);
}
const mailed = (to: string, text: RegExp) => until(`mail to ${to} matching ${text}`, () => mail.find((m) => m.recipient === to && text.test(JSON.stringify(m.data) + JSON.stringify(m.subject || ""))));

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0;
const failures: string[] = [];
async function check(name: string, run: () => Promise<void>) {
  if (only && !only.test(name)) return;
  browse(null);
  mailWorks = true;
  try {
    await run();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err: any) {
    failures.push(name);
    console.error(`FAIL  ${name}\n      ${String(err?.stack || err).split("\n").slice(0, 7).join("\n      ")}`);
  }
}
const onBothThemes = async (name: string, run: (d: Dealer, theme: string) => Promise<void>) => {
  for (const theme of THEMES) await check(`${name} [${theme}]`, async () => run(await dealership(theme), theme));
};

/** Making a collection can take seconds on a new database, which would count against the first request. */
async function prepareDatabase() {
  const have = new Set(((await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true, cursor: { batchSize: 1000 } })) as any).cursor.firstBatch.map((c: any) => c.name));
  const need = ["User", "Company", "Role", "StaffProfile", "Consumer", "marketplaceListings", "ProductCategory", "Product", "Inquiry", "Showing", "OfferContract", "TradeInAppraisal", "FinancingApplication", "SalesAgent",
    "ServiceBooking", "ServiceJobCard", "ServiceDayGuard", "Task", "AuditLog", "Communication", "Commission", "SyncChange", "Wishlist", "WishlistItem"];
  for (const name of need) if (!have.has(name)) await prisma.$runCommandRaw({ create: name });
}

const DAY = 86_400_000;
const day = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const at = (n: number, hour = 10) => { const d = new Date(Date.now() + n * DAY); d.setUTCHours(hour, 0, 0, 0); return d.toISOString(); };
const PRADO = {
  name: "Toyota Prado TX 2019", make: "Toyota", model: "Prado", trim: "TX", type: "SUV", year: 2019, mileage: "62,000 km", fuelType: "Diesel", transmission: "Automatic", drivetrain: "4WD", condition: "Used",
  engineSize: 2.8, horsepower: 201, buyingPrice: 4_000_000, sellingPrice: 5_200_000, finalPrice: 5_200_000, quantity: 1, images: ["https://x.test/prado.jpg"], locationName: "Ngong Road", description: "One owner",
  features: ["Sunroof"], financingAvailable: true, tradeIn: true, listingTransactionType: "SALE", category: "Cars",
};
async function addVehicle(d: Dealer, extra: Record<string, any> = {}, who = d.owner) {
  const saved = ok(await call(postListing.POST, "POST", { who, body: { ...PRADO, vin: `V${id()}`.slice(0, 17).toUpperCase(), productCategoryId: d.categoryId, status: "ACTIVE", ...extra } }), 201);
  return saved.id as string;
}
const shown = async (d: Dealer, query: Record<string, string> = {}) => ok(await call(vehiclesApi.GET, "GET", { params: { slug: d.slug }, query }));
const names = async (d: Dealer, query: Record<string, string> = {}) => (await shown(d, query)).items.map((v: any) => v.name);
const vehicle = (vehicleId: string) => prisma.marketplaceListings.findUniqueOrThrow({ where: { id: vehicleId } });
const stage = async (vehicleId: string) => { const v = await vehicle(vehicleId); return [v.status, v.fulfillmentStatus, v.isAvailable]; };
const setStage = (d: Dealer, listingId: string, targetStatus: string, who = d.owner) => call(statusApi.POST, "POST", { who, body: { listingId, targetStatus } });
const ANN = { clientName: "Ann Wanjiru", clientEmail: "ann@example.com", clientPhone: "0712345678" };
const buyer = (n = "ann") => ({ customerName: `${n} Wanjiru`, customerEmail: `${n}-${id()}@example.com`, customerPhone: "0712345678" });
const ask = (d: Dealer, propertyId: string | undefined, extra: Record<string, any> = {}) => call(inquiriesApi.POST, "POST", { body: { companyId: d.id, propertyId, message: `Is it available? ${id()}`, ...ANN, ...extra } });
const drive = (d: Dealer, propertyId: string, extra: Record<string, any> = {}) => call(showingsApi.POST, "POST", { body: { companyId: d.id, propertyId, dateTime: at(3), ...ANN, ...extra } });
const reserve = (d: Dealer, vehicleId: string, extra: Record<string, any> = {}) => call(reserveApi.POST, "POST", { params: { slug: d.slug }, body: { vehicleId, ...buyer(), ...extra } });
const dealOf = async (d: Dealer, reference: string) => prisma.offerContract.findFirstOrThrow({ where: { companyId: d.id, reference } });
const move = (who: Person, offerId: string, body: any) => call(offerApi.PATCH, "PATCH", { who, params: { offerId }, body });
const pay = (who: Person, offerId: string, body: any) => call(paymentsApi.POST, "POST", { who, params: { offerId }, body: { kind: "DEPOSIT", method: "MPESA", ...body } });
const mine = async (d: Dealer, p: Person) => { browse(p); return (await call(mineApi.GET, "GET", { params: { slug: d.slug } })).json; };

async function main() {
  await prepareDatabase();

  await onBothThemes("A1 a vehicle is published, asked about, driven, reserved, paid for and sold, and everyone is told", async (d) => {
    const agent = ok(await call(agentsApi.POST, "POST", { who: d.owner, body: { name: "Sam Seller", email: `sam-${id()}@example.com`, phone: "0700000001", bio: "Sales", password: "x" } }), 201);
    const car = await addVehicle(d, { email: agent.email, contactName: agent.name });
    const listed = (await shown(d)).items;
    assert.equal(listed.length, 1);
    assert.deepEqual([listed[0].name, listed[0].stage, listed[0].finalPrice], [PRADO.name, "AVAILABLE", 5_200_000]);

    // Enquiry
    const customer = await person("CONSUMER", null, "Ann Wanjiru");
    browse(customer);
    const asked = ok(await ask(d, car, { clientEmail: customer.email }), 201);
    assert.deepEqual(Object.keys(asked).sort(), ["id", "propertyName", "status"], "a visitor gets a receipt, not the record");
    const lead = await prisma.inquiry.findUniqueOrThrow({ where: { id: asked.id } });
    assert.deepEqual([lead.companyId, lead.propertyName, lead.status, lead.assignedToAgentName], [d.id, PRADO.name, "New", "Sam Seller"]);
    await until("the team is told", () => notices.find((n) => n.resourceId === lead.id && n.companyId === d.id && n.actionUrl === `/admin/${d.slug}/inquiries`));
    await mailed(customer.email, /Thank you for your inquiry about Toyota Prado/);
    const queue = ok(await call(inquiriesApi.GET, "GET", { who: d.owner })).results;
    assert.ok(queue.some((i: any) => i.id === lead.id), "the administrator sees it");
    ok(await call(replyApi.POST, "POST", { who: d.owner, params: { inquiryId: lead.id }, body: { channel: "EMAIL", replyMessage: "Yes, come and see it" } }));

    // Test drive
    const asks = ok(await drive(d, car, { clientEmail: customer.email }), 201);
    assert.equal(asks.status, "Requested", "a visitor asks; the dealership confirms");
    ok(await call(showingApi.PATCH, "PATCH", { who: d.owner, params: { showingId: asks.id }, body: { status: "Scheduled" } }));
    await mailed(customer.email, /Your test drive of Toyota Prado TX 2019 is confirmed/);
    ok(await call(showingApi.PATCH, "PATCH", { who: d.owner, params: { showingId: asks.id }, body: { status: "Completed", note: "Liked it" } }));

    // Reservation and sale
    const asked2 = ok(await reserve(d, car, { customerEmail: customer.email, paymentMethod: "MPESA" }), 201);
    assert.equal(asked2.status, "Pending");
    assert.deepEqual(await stage(car), ["ACTIVE", null, true], "a request does not take the vehicle off sale");
    const deal = await dealOf(d, asked2.reference);
    assert.deepEqual([deal.clientId, deal.agentName, deal.kind, deal.depositAmount], [customer.user, "Sam Seller", "RESERVATION", 0]);
    const first = ok(await pay(d.owner, deal.id, { amount: 500_000, reference: "QWE123" }), 201);
    assert.deepEqual([first.status, first.paid, first.balance], ["Accepted", 500_000, 4_700_000]);
    assert.deepEqual(await stage(car), ["ACTIVE", "RESERVED", false]);
    assert.equal((await shown(d)).items[0].stage, "RESERVED", "the website says it is reserved");
    await mailed(customer.email, /We have received KES 500,000.*now held for you.*Balance: KES 4,700,000/);
    refused(await move(d.owner, deal.id, { status: "Closed" }), 422, /4,700,000 is still owed/);
    ok(await pay(d.owner, deal.id, { kind: "BALANCE", method: "BANK_TRANSFER", amount: 4_700_000 }), 201);
    ok(await move(d.owner, deal.id, { status: "Closed", handoverChecklist: { logbookVerified: true }, logbookStatus: "COMPLETED" }));
    const sold = await prisma.offerContract.findUniqueOrThrow({ where: { id: deal.id } });
    assert.deepEqual([sold.status, sold.balanceDue, sold.logbookStatus, Boolean(sold.handoverCompletedAt)], ["Closed", 0, "COMPLETED", true]);
    assert.deepEqual(await stage(car), ["SOLD", "SOLD", false]);
    assert.deepEqual(await names(d), [], "a sold vehicle leaves the listings");

    // What the customer sees
    const view = await mine(d, customer);
    assert.equal(view.inquiries[0].status, "ANSWERED");
    assert.ok(view.inquiries[0].messages.some((m: any) => /come and see it/.test(m.text)));
    assert.equal(view.showings[0].status, "Completed");
    assert.doesNotMatch(JSON.stringify(view), /Liked it|Assigned to/, "staff notes stay private");
    assert.deepEqual([view.deals[0].status, view.deals[0].paid, view.deals[0].balance, view.deals[0].payments.length], ["Closed", 5_200_000, 0, 2]);

    // What the owner sees
    const { metrics, charts } = await getAutomotiveDashboardData(d.id, d.owner.user);
    assert.deepEqual([metrics.vehiclesSold, metrics.revenueThisMonth, metrics.soldVehicles, metrics.availableVehicles, metrics.pendingPaymentsAmount], [1, 5_200_000, 1, 0, 0]);
    assert.deepEqual([(charts.salesTrend as any[]).at(-1).units, (charts.salesTrend as any[]).at(-1).revenue], [1, 5_200_000]);
  });

  await onBothThemes("B1 drafts, inspected and archived vehicles stay private, and internal figures never leave", async (d) => {
    const draft = await addVehicle(d, { name: "Draft car", status: "DRAFT" });
    const car = await addVehicle(d, { name: "Open car" });
    ok(await call(reconApi.POST, "POST", { who: d.owner, body: { listingId: car, reconCost: 90_000, inspectionSummary: "Clutch worn" } }));
    assert.deepEqual(await names(d), ["Open car"]);
    const byId = async (vehicleId: string) => ok(await call(vehiclesApi.GET, "GET", { params: { slug: d.slug }, query: { ids: vehicleId } })).items;
    assert.deepEqual(await byId(draft), []);
    const [open] = await byId(car);
    for (const secret of ["buyingPrice", "reconCost", "inspectionSummary", "vin", "profitMargin", "quantity"]) assert.ok(!(secret in open), `${secret} is public`);
    refused(await ask(d, draft), 404, /no longer listed/);
    refused(await drive(d, draft), 404);
    refused(await reserve(d, draft), 404);
    ok(await setStage(d, draft, "AVAILABLE"));
    assert.equal((await names(d)).length, 2, "publishing shows it at once");
    ok(await setStage(d, draft, "UNDER_INSPECTION"));
    ok(await setStage(d, car, "ARCHIVED"));
    assert.deepEqual(await names(d), []);
    ok(await setStage(d, car, "AVAILABLE"));
    ok(await call(listingApi.PATCH, "PATCH", { who: d.owner, params: { id: car }, body: { finalPrice: 4_900_000 } }));
    assert.equal((await shown(d)).items[0].finalPrice, 4_900_000, "a new price shows");
    ok(await call(statusApi.POST, "POST", { who: d.owner, body: { listingId: car, isFeatured: true } }));
    assert.deepEqual(await names(d, { featured: "true" }), ["Open car"]);
  });

  await onBothThemes("B2 filters work alone and together, and sorting reads mileage as a number", async (d) => {
    await addVehicle(d, { name: "Prado" });
    await addVehicle(d, { name: "Axio", model: "Axio", type: "Sedan", year: 2015, mileage: "118000", fuelType: "Petrol", finalPrice: 1_400_000, sellingPrice: 1_400_000, locationName: "Mombasa Road", financingAvailable: false });
    await addVehicle(d, { name: "Demio", make: "Mazda", model: "Demio", type: "Hatchback", year: 2016, mileage: "9,500 km", fuelType: "Petrol", finalPrice: 950_000, sellingPrice: 950_000, condition: "New" });
    await addVehicle(d, { name: "Hilux hire", model: "Hilux", type: "Pickup", mileage: "80k km", finalPrice: 9_000, sellingPrice: 9_000, listingTransactionType: "RENT" });
    await addVehicle(d, { name: "Ask us", make: "BMW", model: "X5", finalPrice: 0, sellingPrice: 0, mileage: "" });
    const sorted = async (q: Record<string, string>) => (await names(d, q)).sort();
    assert.deepEqual(await sorted({ make: "toyota" }), ["Axio", "Hilux hire", "Prado"]);
    assert.deepEqual(await sorted({ make: "Toyota", fuelType: "Petrol" }), ["Axio"]);
    assert.deepEqual(await sorted({ make: "Toyota", fuelType: "Petrol", minYear: "2016" }), []);
    assert.deepEqual(await sorted({ fuelType: "petrol", maxPrice: "1000000" }), ["Demio"]);
    assert.deepEqual(await sorted({ maxPrice: "2000000", transactionType: "SALE" }), ["Axio", "Demio"], "no price is not a low price");
    assert.deepEqual(await sorted({ transactionType: "RENT" }), ["Hilux hire"]);
    assert.deepEqual(await sorted({ vehicleType: "SUV", location: "ngong" }), ["Ask us", "Prado"]);
    assert.deepEqual(await sorted({ location: "mombasa-road" }), ["Axio"]);
    assert.deepEqual(await sorted({ search: "toyota diesel suv" }), ["Prado"]);
    assert.deepEqual(await sorted({ search: "2015" }), ["Axio"]);
    assert.deepEqual(await sorted({ maxMileage: "80000" }), ["Demio", "Hilux hire", "Prado"]);
    assert.deepEqual(await names(d, { sort: "mileage" }), ["Demio", "Prado", "Hilux hire", "Axio", "Ask us"]);
    assert.deepEqual((await names(d, { sort: "priceAsc", transactionType: "SALE" })), ["Demio", "Axio", "Prado", "Ask us"]);
    assert.deepEqual((await names(d, { sort: "yearDesc" })).at(-1), "Axio");
    const two = await shown(d, { limit: "2", page: "2" });
    assert.deepEqual([two.items.length, two.total, two.page, two.pages], [2, 5, 2, 3]);
    const facets = await getVehicleFacets(d.id);
    assert.deepEqual([facets.total, facets.makes[0].name, facets.makes[0].count, facets.hasRentals], [5, "Toyota", 3, true]);
    assert.deepEqual([readMileage("80k km"), readMileage("62,000 km"), readMileage("n/a"), readMileage("5 km")], [80_000, 62_000, null, 5]);
  });

  await check("B3 the shared featured feed shows priced listings again, for shops too", async () => {
    const d = await dealership();
    const car = await addVehicle(d, { isFeatured: true });
    const feed = await call(flagApi.GET, "GET", { query: { companyId: d.id, flag: "isFeatured" } });
    assert.deepEqual(feed.json.data.map((v: any) => v.id), [car]);
    const cheap = await call(flagApi.GET, "GET", { query: { companyId: d.id, flag: "isFeatured", maxPrice: "100" } });
    assert.deepEqual(cheap.json.data, []);
  });

  await onBothThemes("C1 trade-in and financing requests reach staff, and the decision reaches the customer", async (d) => {
    const car = await addVehicle(d);
    const customer = await person("CONSUMER", null, "Ben Otieno");
    browse(customer);
    const send = (body: any) => call(requestsApi.POST, "POST", { params: { slug: d.slug }, body: { name: "Ben Otieno", email: customer.email, phone: "0722000000", vehicleId: car, ...body } });
    ok(await send({ type: "TRADE_IN", make: "Mazda", model: "Demio", year: 2014, mileageKm: 90000, condition: "Good" }), 201);
    ok(await send({ type: "TRADE_IN", make: "Mazda", model: "Demio", year: 2014, mileageKm: 90000, condition: "Good" }), 200);
    ok(await send({ type: "FINANCING", amount: 3_000_000, deposit: 1_000_000, months: 48 }), 201);
    refused(await send({ type: "TRADE_IN", make: "", model: "Demio" }), 400);
    refused(await send({ type: "FINANCING", amount: -5 }), 400);

    const [tradeIn, ...more] = ok(await call(tradeInsApi.GET, "GET", { who: d.owner })).results;
    assert.equal(more.length, 0, "a repeat is not a second request");
    const leads = ok(await call(inquiriesApi.GET, "GET", { who: d.owner })).results;
    assert.deepEqual(leads.map((l: any) => l.kind).sort(), ["FINANCING", "TRADE_IN"], "both are in the enquiry list as well");
    ok(await call(tradeInsApi.PATCH, "PATCH", { who: d.owner, body: { id: tradeIn.id, appraisedValue: 450_000, status: "APPROVED" } }));
    await mailed(customer.email, /We can take your 2014 Mazda Demio in exchange at KES 450,000/);
    const [loan] = ok(await call(financingApi.GET, "GET", { who: d.owner })).results;
    ok(await call(financingApi.PATCH, "PATCH", { who: d.owner, body: { id: loan.id, status: "DECLINED" } }));
    await mailed(customer.email, /was not approved this time/);
    const view = await until("both answers on the customer's page", async () => {
      const v = await mine(d, customer);
      return v.inquiries.every((i: any) => i.status === "ANSWERED" && i.messages.length >= 2) && v;
    });
    assert.equal(view.inquiries.find((i: any) => i.kind === "TRADE_IN").tradeIn.appraisedValue, 450_000);
    assert.equal(view.inquiries.find((i: any) => i.kind === "FINANCING").financing.status, "DECLINED");
  });

  await check("C2 general, quote and Ghuba enquiries are kept, repeats are not, and bots are ignored", async () => {
    const d = await dealership();
    const car = await addVehicle(d);
    ok(await ask(d, undefined), 201);
    const quote = ok(await ask(d, car, { kind: "QUOTE" }), 201);
    assert.equal((await prisma.inquiry.findUniqueOrThrow({ where: { id: quote.id } })).kind, "QUOTE");
    const once = { message: "Same words", clientEmail: "same@example.com" };
    ok(await ask(d, car, once), 201);
    ok(await ask(d, car, once), 200);
    ok(await ask(d, car, { website: "spam" }), 201);
    const ghuba = ok(await ask(d, car, { clientEmail: "254712@ghuba.shop", clientPhone: "" }), 201);
    await until("an honest delivery record", async () => ((await prisma.inquiry.findUniqueOrThrow({ where: { id: ghuba.id } })).activity as any[]).some((a) => a.status === "NO_CHANNEL"));
    assert.ok(!mail.some((m) => /@ghuba\.shop$/.test(m.recipient)), "nothing is sent to a made-up address");
    assert.equal(await prisma.inquiry.count({ where: { companyId: d.id } }), 4);
    refused(await ask(d, (await addVehicle(await dealership()))), 404);
  });

  await onBothThemes("C3 a reserved or sold vehicle tells the visitor so", async (d) => {
    const car = await addVehicle(d);
    ok(await setStage(d, car, "RESERVED"));
    ok(await ask(d, car), 201);
    refused(await drive(d, car), 409, /reserved for another customer/);
    refused(await reserve(d, car), 409, /reserved/);
    ok(await setStage(d, car, "SOLD"));
    for (const attempt of [ask(d, car), drive(d, car), reserve(d, car)]) refused(await attempt, 409, /has been sold/);
    assert.equal(await prisma.offerContract.count({ where: { companyId: d.id } }), 0);
  });

  await onBothThemes("C4 rentals cannot overlap, and wait for staff", async (d) => {
    const car = await addVehicle(d, { listingTransactionType: "RENT", finalPrice: 9_000, sellingPrice: 9_000 });
    const forSale = await addVehicle(d, { name: "For sale" });
    const rent = (from: number, to: number, vehicleId = car) => call(rentalApi.POST, "POST", { params: { slug: d.slug }, body: { vehicleId, ...buyer(), pickupDate: day(from), returnDate: day(to) } });
    const booked = ok(await rent(5, 8), 201);
    assert.deepEqual([booked.days, booked.totalAmount, booked.status], [3, 27_000, "PENDING_APPROVAL"]);
    refused(await rent(7, 9), 409, /already booked/);
    ok(await rent(8, 9), 201);
    refused(await rent(9, 9), 400);
    refused(await rent(1, 2, forSale), 404, /not for rent/);
    const race = await Promise.all([rent(20, 25), rent(21, 24), rent(22, 26)]);
    assert.deepEqual(race.map((r) => r.status).sort(), [201, 409, 409]);
    const workshop = await call(workshopApi.POST, "POST", { params: { slug: d.slug }, body: { ...buyer(), bookingDate: day(2), startTime: "10:00", serviceType: "Brakes", vehicleMake: "Toyota", mileage: "" } });
    assert.ok([201, 409].includes(workshop.status), JSON.stringify(workshop.json));
  });

  await onBothThemes("D1 many buyers, one vehicle: exactly one gets it and the others are told", async (d) => {
    const car = await addVehicle(d);
    const people = [buyer("bo"), buyer("cy"), buyer("di"), buyer("ed")];
    const deals = await Promise.all(people.map(async (p) => dealOf(d, ok(await reserve(d, car, p), 201).reference)));
    const again = ok(await reserve(d, car, people[0]), 200);
    assert.equal(again.reference, deals[0].reference, "asking twice is one request");
    const results = await Promise.all(deals.map((x) => move(d.owner, x.id, { status: "Accepted" })));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409, 409]);
    const winner = deals[results.findIndex((r) => r.status === 200)];
    const loser = deals.find((x) => x.id !== winner.id)!;
    refused(await setStage(d, car, "AVAILABLE"), 409, /is held for/);
    ok(await move(d.owner, winner.id, { status: "Rejected" }));
    assert.deepEqual(await stage(car), ["ACTIVE", null, true], "cancelling puts it back on sale");
    const visit = ok(await drive(d, car, { clientEmail: `zed-${id()}@example.com` }), 201);
    ok(await move(d.owner, loser.id, { status: "Closed", allowOutstanding: true }));
    assert.deepEqual(await stage(car), ["SOLD", "SOLD", false]);
    const left = await prisma.offerContract.findMany({ where: { companyId: d.id, id: { not: loser.id } } });
    assert.ok(left.every((x) => x.status === "Rejected"));
    assert.equal((await prisma.showing.findUniqueOrThrow({ where: { id: visit.id } })).status, "Canceled");
    const third = deals.find((x) => ![winner.id, loser.id].includes(x.id))!;
    await mailed(third.clientEmail!, /has been sold to another buyer/);
    refused(await move(d.owner, loser.id, { status: "Accepted" }), 409);
  });

  await check("D2 a line of identical vehicles is sold one at a time", async () => {
    const d = await dealership();
    const car = await addVehicle(d, { quantity: 2 });
    const [a, b, c] = await Promise.all([1, 2, 3].map(async () => dealOf(d, ok(await reserve(d, car), 201).reference)));
    ok(await move(d.owner, a.id, { status: "Accepted" }));
    assert.deepEqual(await stage(car), ["ACTIVE", null, true], "one is left");
    ok(await move(d.owner, b.id, { status: "Accepted" }));
    assert.deepEqual(await stage(car), ["ACTIVE", "RESERVED", false]);
    refused(await move(d.owner, c.id, { status: "Accepted" }), 409);
    ok(await move(d.owner, a.id, { status: "Closed", allowOutstanding: true }));
    assert.deepEqual([(await vehicle(car)).quantity, ...(await stage(car))], [1, "ACTIVE", "RESERVED", false]);
    ok(await move(d.owner, b.id, { status: "Rejected" }));
    assert.deepEqual(await stage(car), ["ACTIVE", null, true]);
    ok(await move(d.owner, c.id, { status: "Closed", allowOutstanding: true }));
    assert.deepEqual([(await vehicle(car)).quantity, ...(await stage(car))], [0, "SOLD", "SOLD", false]);
  });

  await check("D3 payments add up, repeat clicks count once, and a visitor cannot claim to have paid", async () => {
    const d = await dealership();
    const car = await addVehicle(d);
    const claim = ok(await call(offersApi.POST, "POST", { body: { companyId: d.id, propertyId: car, offerAmount: 5_000_000, depositAmount: 4_999_999, financingStatus: "APPROVED", tradeInValue: 9, status: "Closed", clientName: "Eve", clientEmail: `eve-${id()}@example.com` } }), 201);
    const deal = await prisma.offerContract.findUniqueOrThrow({ where: { id: claim.id } });
    assert.deepEqual([deal.status, deal.depositAmount, deal.financingStatus, deal.tradeInValue, deal.balanceDue], ["Pending", 0, "CASH", 0, 5_000_000]);
    refused(await call(offersApi.POST, "POST", { body: { companyId: d.id, propertyId: car, offerAmount: 1, clientName: "Nobody" } }), 400, /email/i);
    const clicks = await Promise.all([1, 2, 3].map(() => pay(d.owner, deal.id, { amount: 100_000, requestId: "click-1" })));
    assert.ok(clicks.every((r) => r.status === 201), JSON.stringify(clicks.map((c) => c.json)));
    assert.equal((await prisma.offerContract.findUniqueOrThrow({ where: { id: deal.id } })).payments.length, 1);
    refused(await pay(d.owner, deal.id, { kind: "BALANCE", amount: 4_900_001 }), 400, /still owed/);
    refused(await pay(d.owner, deal.id, { kind: "REFUND", amount: 100_001 }), 400, /more than/);
    refused(await pay(d.owner, deal.id, { amount: 0 }), 400);
    ok(await move(d.owner, deal.id, { tradeInValue: 400_000, depositAmount: 9_999_999 }));
    const now = await prisma.offerContract.findUniqueOrThrow({ where: { id: deal.id } });
    assert.deepEqual([now.depositAmount, now.balanceDue], [100_000, 4_500_000], "money is recorded, never typed over");
    refused(await call(offerApi.DELETE, "DELETE", { who: d.owner, params: { offerId: deal.id } }), 409);
    ok(await move(d.owner, deal.id, { status: "Rejected" }));
    refused(await pay(d.owner, deal.id, { amount: 5 }), 409);
    assert.equal(ok(await pay(d.owner, deal.id, { kind: "REFUND", amount: 100_000 }), 201).paid, 0);
    assert.equal((await getAutomotiveDashboardData(d.id)).metrics.revenueThisMonth, 0, "money given back is not income");
  });

  await check("D4 staff record a deal in one step, or not at all", async () => {
    const d = await dealership();
    const car = await addVehicle(d);
    const create = (body: any) => call(offersApi.POST, "POST", { who: d.owner, body: { companyId: d.id, propertyId: car, offerAmount: 5_000_000, clientName: "Walk In", clientEmail: `walk-${id()}@example.com`, ...body } });
    const made = ok(await create({ status: "Accepted", depositAmount: 200_000 }), 201);
    assert.deepEqual([made.status, made.depositAmount], ["Accepted", 200_000]);
    assert.deepEqual(await stage(car), ["ACTIVE", "RESERVED", false]);
    refused(await create({ status: "Accepted" }), 409);
    assert.equal(await prisma.offerContract.count({ where: { companyId: d.id } }), 1, "the refused deal leaves nothing behind");
  });

  await check("D5 saving the vehicle form never changes where the vehicle stands", async () => {
    const d = await dealership();
    const car = await addVehicle(d, { vin: "KDA 123A" });
    const added = (await vehicle(car)).createdAt!;
    const deal = await dealOf(d, ok(await reserve(d, car), 201).reference);
    ok(await move(d.owner, deal.id, { status: "Accepted" }));
    ok(await call(postListing.POST, "POST", { who: d.owner, body: { ...PRADO, id: car, name: "Prado, new photos", vin: "KDA 123A", serviceHistory: "Full", logbookStatus: "Available", productCategoryId: d.categoryId, status: "ACTIVE", isAvailable: true } }));
    const after = await vehicle(car);
    assert.deepEqual([after.name, after.fulfillmentStatus, after.isAvailable, after.logbookStatus, after.serviceHistory, +after.createdAt!], ["Prado, new photos", "RESERVED", false, "Available", "Full", +added]);
    ok(await call(listingApi.PATCH, "PATCH", { who: d.owner, params: { id: car }, body: { isAvailable: true, status: "ACTIVE", description: "x" } }));
    assert.deepEqual(await stage(car), ["ACTIVE", "RESERVED", false]);
    refused(await call(postListing.POST, "POST", { who: d.owner, body: { ...PRADO, vin: "kda 123a", productCategoryId: d.categoryId } }), 409, /already has this VIN/);
    refused(await call(listingApi.DELETE, "DELETE", { who: d.owner, params: { id: car } }), 409, /open deal/);
    ok(await move(d.owner, deal.id, { status: "Rejected" }));
    ok(await call(listingApi.DELETE, "DELETE", { who: d.owner, params: { id: car } }));
    assert.equal((await vehicle(car)).status, "INACTIVE", "archived, because customers dealt with it");
  });

  await onBothThemes("E1 staff see and do what their role allows, and nothing else", async (d) => {
    const { ROLE_TEMPLATE_MAP } = await import("../lib/rbac/roleTemplates");
    const hire = (key: string) => { const t = ROLE_TEMPLATE_MAP.get(key)!; return staff(d.id, t.name, t.permissions, t.defaultScope); };
    const [seller, other, coordinator, stock, manager] = await Promise.all(["vehicle_sales_representative", "vehicle_sales_representative", "test_drive_coordinator", "vehicle_stock_officer", "vehicle_sales_manager"].map(hire));
    const car = await addVehicle(d, {}, stock);
    const lead = ok(await ask(d, car), 201);
    const visit = ok(await drive(d, car), 201);
    const deal = await dealOf(d, ok(await reserve(d, car), 201).reference);
    const leads = async (who: Person) => { const r = await call(inquiriesApi.GET, "GET", { who }); return r.status === 200 ? r.json.data.results.length : r.status; };

    assert.deepEqual([await leads(manager), await leads(seller), await leads(stock)], [1, 0, 403]);
    refused(await call(inquiryApi.PATCH, "PATCH", { who: seller, params: { inquiryId: lead.id }, body: { status: "Read" } }), 404);
    ok(await call(inquiryApi.PATCH, "PATCH", { who: manager, params: { inquiryId: lead.id }, body: { assignedToAgentId: seller.user } }));
    await until("the seller is told", () => notices.find((n) => n.recipientPolicy?.userIds?.includes(seller.user)));
    assert.deepEqual([await leads(seller), await leads(other)], [1, 0]);
    ok(await call(inquiryApi.PATCH, "PATCH", { who: seller, params: { inquiryId: lead.id }, body: { status: "Read", note: "Called, will visit" } }));
    refused(await call(inquiryApi.PATCH, "PATCH", { who: seller, params: { inquiryId: lead.id }, body: { assignedToAgentId: other.user } }), 403);
    assert.ok((ok(await call(inquiryApi.GET, "GET", { who: manager, params: { inquiryId: lead.id } })).activity as any[]).some((a) => a.text === "Called, will visit" && a.by), "the manager sees the note");

    ok(await call(showingApi.PATCH, "PATCH", { who: coordinator, params: { showingId: visit.id }, body: { status: "Scheduled", agentId: seller.user } }));
    ok(await call(showingApi.PATCH, "PATCH", { who: seller, params: { showingId: visit.id }, body: { status: "Completed" } }));
    refused(await call(showingApi.PATCH, "PATCH", { who: seller, params: { showingId: visit.id }, body: { status: "Requested" } }), 409);

    refused(await move(seller, deal.id, { status: "Accepted" }), 404);
    refused(await pay(coordinator, deal.id, { amount: 10 }), 403);
    refused(await pay(stock, deal.id, { amount: 10 }), 403);
    ok(await move(manager, deal.id, { agentId: seller.user }));
    ok(await pay(seller, deal.id, { amount: 10_000 }), 201);

    for (const who of [seller, coordinator]) refused(await call(statusApi.POST, "POST", { who, body: { listingId: car, targetStatus: "ARCHIVED" } }), 403);
    for (const who of [seller, coordinator, stock]) refused(await call(marginsApi.GET, "GET", { who }), 403);
    const board = ok(await call(leaderboardApi.GET, "GET", { who: manager })).results.find((r: any) => r.id === seller.user);
    assert.deepEqual([board.testDrives, board.completedTestDrives, board.closedDeals], [1, 1, 0], "a reservation is not a sale");
  });

  await check("E2 one dealership cannot read or change another's records", async () => {
    const [a, b] = [await dealership(), await dealership()];
    const car = await addVehicle(a);
    const lead = ok(await ask(a, car), 201);
    const visit = ok(await drive(a, car), 201);
    const deal = await dealOf(a, ok(await reserve(a, car), 201).reference);
    const who = b.owner;
    const attempts = [
      call(inquiryApi.GET, "GET", { who, params: { inquiryId: lead.id } }), call(inquiryApi.PATCH, "PATCH", { who, params: { inquiryId: lead.id }, body: { status: "Read" } }),
      call(showingApi.PATCH, "PATCH", { who, params: { showingId: visit.id }, body: { status: "Scheduled" } }), move(who, deal.id, { status: "Accepted" }), pay(who, deal.id, { amount: 5 }),
      setStage(b, car, "SOLD"), call(reconApi.POST, "POST", { who, body: { listingId: car, publishNow: true } }), call(listingApi.DELETE, "DELETE", { who, params: { id: car } }),
      call(postListing.POST, "POST", { who, body: { ...PRADO, id: car, productCategoryId: b.categoryId } }), call(serviceReminderApi.POST, "POST", { who, body: { listingId: car } }),
    ];
    for (const r of await Promise.all(attempts)) assert.ok([400, 403, 404].includes(r.status), `${r.status} ${JSON.stringify(r.json)}`);
    assert.deepEqual(await stage(car), ["ACTIVE", null, true]);
    refused(await call(reserveApi.POST, "POST", { params: { slug: b.slug }, body: { vehicleId: car, ...buyer() } }), 404);
    assert.deepEqual(ok(await call(vehiclesApi.GET, "GET", { params: { slug: b.slug }, query: { ids: car } })).items, []);
    const listed = ok(await call(listingsApi.GET, "GET", { who })).results;
    assert.equal(listed.length, 0);
  });

  await check("E3 a customer sees their own dealings only, and an unproved email proves nothing", async () => {
    const d = await dealership();
    const car = await addVehicle(d);
    const [ann, bob] = [await person("CONSUMER", null, "Ann"), await person("CONSUMER", null, "Bob", false)];
    ok(await ask(d, car, { clientEmail: ann.email }), 201);
    ok(await ask(d, car, { clientEmail: bob.email }), 201);
    ok(await reserve(d, car, { customerEmail: ann.email }), 201);
    const [a, b] = [await mine(d, ann), await mine(d, bob)];
    assert.deepEqual([a.inquiries.length, a.deals.length], [1, 1]);
    assert.deepEqual([b.inquiries.length, b.deals.length], [0, 0]);
    browse(null);
    assert.equal((await call(mineApi.GET, "GET", { params: { slug: d.slug } })).status, 401);
  });

  await check("F1 reminders: the day before a test drive, and when a service is due", async () => {
    const d = await dealership();
    const car = await addVehicle(d);
    const guest = `kim-${id()}@example.com`;
    const visit = ok(await drive(d, car, { clientEmail: guest, dateTime: new Date(Date.now() + 5 * 3_600_000).toISOString() }), 201);
    ok(await call(showingApi.PATCH, "PATCH", { who: d.owner, params: { showingId: visit.id }, body: { status: "Scheduled" } }));
    await sendViewingReminders();
    await sendViewingReminders();
    await mailed(guest, /A reminder of your test drive of/);
    assert.equal(mail.filter((m) => m.recipient === guest && /A reminder/.test(JSON.stringify(m.data))).length, 1);

    refused(await call(serviceReminderApi.POST, "POST", { who: d.owner, body: { listingId: car } }), 409, /Complete the sale/);
    const p = buyer("lee");
    const deal = await dealOf(d, ok(await reserve(d, car, p), 201).reference);
    ok(await move(d.owner, deal.id, { status: "Closed", allowOutstanding: true }));
    const plan = ok(await call(serviceReminderApi.POST, "POST", { who: d.owner, body: { listingId: car, dueDays: 90 } }), 201);
    assert.ok(!mail.some((m) => m.recipient === p.customerEmail && /due for a service/.test(JSON.stringify(m.data))), "not before the day");
    await prisma.task.update({ where: { id: plan.task.id }, data: { dueDate: new Date(Date.now() - 1000) } });
    mailWorks = false;
    await scanAndSendDueServiceReminders();
    const open = await prisma.task.findUniqueOrThrow({ where: { id: plan.task.id } });
    assert.equal(open.status, "PENDING");
    assert.match(open.description || "", /Please call the customer/);
    mailWorks = true;
    const next = ok(await call(serviceReminderApi.POST, "POST", { who: d.owner, body: { listingId: car, dueDays: 1 } }), 201);
    await prisma.task.update({ where: { id: next.task.id }, data: { dueDate: new Date(Date.now() - 1000) } });
    await scanAndSendDueServiceReminders();
    await mailed(p.customerEmail, /due for a service/);
    assert.equal((await prisma.task.findUniqueOrThrow({ where: { id: next.task.id } })).status, "COMPLETED");
    assert.equal((await call(cronApi.GET, "GET", { query: { secret: "salesmanpro-cron-secret-key-2026" } })).status, 401, "there is no built-in secret");
  });

  await check("F2 a follow-up becomes a task, moves with the lead, and saved vehicles stay on the account", async () => {
    const d = await dealership();
    const car = await addVehicle(d);
    const seller = await staff(d.id, "Seller", ["customers.view", "customers.edit"], "OWN_RECORDS");
    const lead = ok(await ask(d, car), 201);
    const change = (body: any) => call(inquiryApi.PATCH, "PATCH", { who: d.owner, params: { inquiryId: lead.id }, body });
    const tasks = () => prisma.task.findMany({ where: { companyId: d.id, kind: "LEAD_FOLLOW_UP" } });
    ok(await change({ followUpAt: day(2) }));
    ok(await change({ followUpAt: day(4) }));
    ok(await change({ assignedToAgentId: seller.user }));
    const [task, ...others] = await tasks();
    assert.equal(others.length, 0, "one follow-up is one task");
    assert.deepEqual([task.assignedToId, task.status, task.dueDate!.toISOString().slice(0, 10)], [seller.user, "PENDING", day(4)]);
    ok(await change({ followUpAt: null }));
    assert.equal((await tasks())[0].status, "CANCELED");

    const save = (method: "GET" | "POST" | "DELETE", vehicleId?: string) => call((savedApi as any)[method], method, { params: { slug: d.slug }, ...(vehicleId ? { body: { vehicleId } } : {}) });
    refused(await save("POST", car), 401);
    browse(await person("CONSUMER", null));
    ok(await save("POST", car));
    assert.deepEqual(ok(await save("POST", car)).ids, [car], "saving twice keeps one");
    refused(await save("POST", await addVehicle(d, { status: "DRAFT" })), 404);
    assert.deepEqual(ok(await save("DELETE", car)).ids, []);
  });

  await check("G1 a parts shop is a shop, and a dealership is not", async () => {
    assert.ok(isVehicleBusiness({ category: "Automotive", variant: "Car Dealership" }));
    assert.ok(isVehicleBusiness({ category: "Automotive", variant: "Car Dealership 2" }));
    assert.ok(isVehicleBusiness({ category: "Automotive", variant: null }));
    for (const [category, variant] of [["Automotive", "Automotive Store"], ["E-commerce", "Automotive & Motor Accessories"], ["Healthcare & Clinics", null], ["E-commerce", null], ["Real Estate", null]]) {
      assert.ok(!isVehicleBusiness({ category, variant }), `${category} / ${variant}`);
    }
    const shop = await dealership("Automotive Store");
    refused(await reserve(shop, id()), 404);
    const part = ok(await call(postListing.POST, "POST", { who: shop.owner, body: { name: "Brake pads", productCategoryId: shop.categoryId, sellingPrice: 3000, finalPrice: 3000, quantity: 40, isAvailable: true, status: "ACTIVE", fulfillmentStatus: "IN_STOCK", vin: "abc" } }), 201);
    const saved = await vehicle(part.id);
    assert.deepEqual([saved.quantity, saved.isAvailable, saved.fulfillmentStatus, saved.vin], [40, true, "IN_STOCK", "abc"], "shop listings are saved as before");
    ok(await call(listingApi.PATCH, "PATCH", { who: shop.owner, params: { id: part.id }, body: { isAvailable: false } }));
    assert.equal((await vehicle(part.id)).isAvailable, false);
  });

  await check("G2 Ghuba shows the dealership's own record, follows its stage and switch, and never its costs", async () => {
    const d = await dealership();
    const car = await addVehicle(d);
    ok(await call(reconApi.POST, "POST", { who: d.owner, body: { listingId: car, reconCost: 90_000, inspectionSummary: "Clutch worn" } }));
    const onGhuba = async () => (await prisma.marketplaceListings.count({ where: { companyId: d.id, status: "ACTIVE", isAvailable: true, AND: [NOT_WEBSITE_ONLY] } })) === 1;
    const page = () => call(ghubaListingApi.GET, "GET", { params: { id: car } });
    assert.ok(await onGhuba());
    const { listing } = (await page()).json;
    assert.equal(listing.id, car, "one record, not a copy");
    for (const secret of ["buyingPrice", "reconCost", "inspectionSummary", "vin", "profitMargin"]) assert.ok(!(secret in listing), `${secret} is public`);
    ok(await call(statusApi.POST, "POST", { who: d.owner, body: { listingId: car, showOnGhuba: false } }));
    assert.ok(!(await onGhuba()));
    assert.equal((await page()).status, 404);
    assert.equal((await names(d)).length, 1, "it stays on the dealership's own website");
    ok(await call(statusApi.POST, "POST", { who: d.owner, body: { listingId: car, showOnGhuba: true } }));
    ok(await setStage(d, car, "SOLD"));
    assert.ok(!(await onGhuba()));
    assert.equal((await page()).json.listing.status, "SOLD");
    ok(await setStage(d, car, "DRAFT"));
    assert.equal((await page()).status, 404);
    // Other sellers' products are unaffected by the switch.
    const shop = await dealership("Automotive Store");
    await call(postListing.POST, "POST", { who: shop.owner, body: { name: "Oil", productCategoryId: shop.categoryId, sellingPrice: 900, finalPrice: 900, quantity: 5, isAvailable: true, status: "ACTIVE", showOnGhuba: false } });
    assert.equal(await prisma.marketplaceListings.count({ where: { companyId: shop.id, AND: [NOT_WEBSITE_ONLY] } }), 1);
  });

  for (const [theme, Site, templateId] of [[THEMES[0], AutomotiveSite, "automotive@v1"], [THEMES[1], Automotive2Site, "automotive-2@v1"]] as const) {
    await check(`H1 the landing page shows the dealership's own records, takes the builder's text, and invents nothing [${theme}]`, async () => {
      const d = await dealership(theme);
      await addVehicle(d, { isFeatured: true });
      for (const make of ["Mazda", "Nissan", "Honda"]) await addVehicle(d, { name: `${make} saloon`, make, type: "Sedan", finalPrice: 1_000_000, sellingPrice: 1_000_000 });
      const key = (q: Record<string, string>) => `/api/site/${d.slug}/automotive/vehicles?${new URLSearchParams(q)}`;
      const queries: Record<string, string>[] = [{ facets: "1", limit: "6", available: "true" }, { transactionType: "SALE", limit: "6", featured: "true" }, { limit: "6", sort: "newest", available: "true" }];
      const fallback: Record<string, any> = Object.fromEntries(await Promise.all(queries.map(async (q) => [key(q), JSON.parse(JSON.stringify(await shown(d, q)))])));
      const own = {
        ...fallback,
        [`/api/site/blogs?id=${d.id}`]: { data: [{ id: "b1", title: "Choosing a first car", slug: "first", videoAlbumId: "abc12345678" }] },
        [`/api/site/testimonials?id=${d.id}`]: { data: [{ id: "t1", quote: "Honest people", authorName: "Joy", status: "APPROVED" }, { id: "t2", quote: "Not checked yet", status: "PENDING" }] },
      };
      const store = { id: d.id, slug: d.slug, name: "Test Motors", currency: "KES", heroSlides: [], CompanyLocation: [{ id: "l1", name: "Ngong Road", city: "Nairobi" }] };
      const router: any = { push() {}, replace() {}, prefetch() {}, back() {}, forward() {}, refresh() {} };
      const render = (data: any, records: any, sections?: any[]) => renderToStaticMarkup(
        createElement(AppRouterContext.Provider, { value: router }, createElement(SessionProvider as any, { session: null }, createElement(SWRConfig, { value: { fallback: records } } as any,
          createElement(StoreContextProvider as any, { initialStore: data }, createElement(EditableContentProvider as any, { isEditorMode: false }, createElement(Site as any, { pageData: { ...data, sections }, companyId: d.id }))))))
      );
      const saved = (AUTOMOTIVE_TEMPLATES as any)[templateId].authenticSections.map((x: any, i: number) => ({ id: x.id, component: x.component, type: x.type, name: x.name, visible: true, order: i, content: x.defaultContent }));
      for (const html of [render(store, own), render(store, own, saved)]) {
        for (const text of ["Toyota Prado TX 2019", "KES 5,200,000", "62,000 km", "Mazda saloon", "Sedan", "Ngong Road", "Honest people", "Choosing a first car", "Monthly payment", "/automotive/trade-in"]) assert.ok(html.includes(text), `missing: ${text}`);
        assert.doesNotMatch(html, /Not checked yet|Add to Cart|NaN|undefined/);
      }
      const renamed = render(store, own, saved.map((x: any) => (x.id === "automotive-featured" ? { ...x, content: { title: "This month's picks" } } : x)));
      assert.ok(renamed.includes("This month&#x27;s picks"), "the builder's title is used");
      assert.ok(!render(store, own, saved.map((x: any) => (x.id === "automotive-testimonials" ? { ...x, visible: false } : x))).includes("Honest people"), "a hidden section is hidden");
      const bare = render({ id: d.id, slug: d.slug, name: "New Motors" }, {});
      assert.doesNotMatch(bare, /New York|Mombasa|TruckHub|Commercial Fleets|254732771353|AA Kenya|thousands|youtube|#1 /i, "a new dealership shows no invented places, claims or numbers");
    });
  }
  await check("H2 a new dealership is not given invented promises", async () => {
    assert.doesNotMatch(JSON.stringify(getCategoryDefaultData("Automotive")), /0% APR|500|Guaranteed|Best Dealership|return policy|premier|Brand A/i);
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  await prisma.$disconnect();
  process.exit(failures.length ? 1 : 0);
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
