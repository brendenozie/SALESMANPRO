/**
 * tests/real-estate-certification.test.ts
 *
 * The Real Estate lifecycle, visitor to business to staff and back, through the real API routes and a real
 * database with two companies. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/real_estate_test?replicaSet=rs0" npm run test:real-estate
 *
 * Pass a name pattern to run one group, e.g. "^[A-C]", so groups can run side by side on separate databases.
 * Email, WhatsApp, SMS and the network are replaced: nothing leaves the machine.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";
for (const key of ["WHATSAPP_API_URL", "SMS_API_KEY", "CRON_SECRET", "SENTRY_DSN"]) process.env[key] = "";

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
// Outside a running Next.js server this has no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
let mailWorks = true;
(EmailService as any).sendEmail = async (m: any) => {
  if (!mailWorks) return { success: false, error: "gateway down" };
  mail.push(m);
  return { success: true, provider: "SMTP" };
};
globalThis.fetch = (async () => {
  throw new Error("network blocked in tests");
}) as any;
Object.assign(require("../lib/subscriptions/enforce-limits"), {
  enforceStaffLimit: async () => ({ allowed: true }),
  enforceSalesAgentLimit: async () => ({ allowed: true }),
});
/** Routes that read the session with getServerSession see this person. */
let signedIn: any = null;
for (const name of ["next-auth", "next-auth/next"]) {
  const real = require(name);
  require.cache[require.resolve(name)]!.exports = { ...real, __esModule: true, default: real.default || real, getServerSession: async () => signedIn };
}
const report = console.log;
if (!process.env.VERBOSE) console.log = console.warn = console.error = () => {};

const load = (path: string): any => require(`../app/api/${path}/route`);
const tag = randomBytes(4).toString("hex");
const DAY = 86_400_000;
const nextDay = (days: number, hour = 10) => {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};
let seq = 0;

async function person(role: string, companyId?: string, staff?: any) {
  const n = ++seq;
  return prisma.user.create({
    data: {
      name: `${role} ${n}`, email: `re-${tag}-${n}@example.test`, role: role as any, companyId, emailVerified: true,
      ...(staff ? { staffProfile: { create: { companyId, jobTitle: "Staff", department: "Sales", ...staff } } } : {}),
    } as any,
  });
}
async function call(route: string, method: string, opts: { as?: any; body?: any; params?: any; query?: any } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", "x-forwarded-for": `10.0.${++seq % 250}.${seq % 199}` };
  signedIn = opts.as ? { user: { id: opts.as.id, email: opts.as.email, name: opts.as.name, role: opts.as.role, companyId: opts.as.companyId } } : null;
  if (opts.as) {
    const token = await encode({
      token: { id: opts.as.id, sub: opts.as.id, email: opts.as.email, name: opts.as.name, role: opts.as.role, companyId: opts.as.companyId } as any,
      secret: process.env.NEXTAUTH_SECRET!,
    });
    headers.authorization = `Bearer ${token}`;
  }
  const path = route.replace(/\[(\w+)\]/g, (_, k) => String(opts.params?.[k]));
  const qs = opts.query ? `?${new URLSearchParams(opts.query)}` : "";
  const req = new NextRequest(`http://shop.test/api/${path}${qs}`, { method, headers, body: opts.body ? JSON.stringify(opts.body) : undefined } as any);
  const res: Response = await load(route)[method](req, { params: Promise.resolve(opts.params || {}) });
  const json: any = await res.json().catch(() => null);
  return { status: res.status, json, data: json?.data ?? json };
}
async function until<T>(read: () => Promise<T | null | undefined | false> | T | null | undefined | false, what: string): Promise<T> {
  for (let i = 0; i < 40; i++) {
    const value = await read();
    if (value) return value as T;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Never happened: ${what}`);
}

interface World { [key: string]: any }
async function company(name: string) {
  const owner = await person("ADMIN");
  const co = await prisma.company.create({
    data: { name, slug: `${name.toLowerCase()}-${tag}`, category: "Real Estate", variant: "Property Listings", contactEmail: owner.email, userId: owner.id, currency: "KES" } as any,
  });
  await prisma.user.update({ where: { id: owner.id }, data: { companyId: co.id } });
  owner.companyId = co.id;
  const agentUser = await person("AGENT", co.id, { jobTitle: "Real Estate Agent", accessScope: "OWN_RECORDS" });
  const agent = await prisma.salesAgent.create({ data: { userId: agentUser.id, companyId: co.id, loginCode: `C${tag}${++seq}` } });
  return { owner, co, agentUser, agent };
}
const listing = (companyId: string, extra: any = {}) =>
  prisma.marketplaceListings.create({
    data: {
      companyId, name: `Villa ${++seq}`, category: "Property", subCategory: { name: "Apartments" }, subCategoryName: "Apartments",
      finalPrice: 9_000_000, sellingPrice: 9_000_000, buyingPrice: 4_000_000, status: "ACTIVE", locationName: "Kilimani",
      bedrooms: [{ type: "3 Bedroom" }], bathrooms: "2", ...extra,
    } as any,
  });

const tests: Record<string, (w: World) => Promise<void>> = {
  // --- A. Publishing and availability ---
  "A1 a draft stays off the website and appears once published": async (w) => {
    const made = await call("admin/properties", "POST", { as: w.a.owner, body: { name: "Draft house", price: 5_000_000, status: "DRAFT", locationName: "Karen" } });
    assert.equal(made.status, 201);
    const { searchProperties, findPublicProperty } = require("../lib/properties/publicSearch");
    const id = made.data.id;
    assert.equal((await searchProperties(w.a.co.id, {})).items.some((p: any) => p.id === id), false);
    assert.equal(await findPublicProperty(w.a.co.id, id), null);
    assert.equal((await call("admin/properties/[id]", "PUT", { as: w.a.owner, params: { id }, body: { status: "AVAILABLE" } })).status, 200);
    const shown = (await searchProperties(w.a.co.id, {})).items.find((p: any) => p.id === id);
    assert.equal(shown.name, "Draft house");
    assert.equal(shown.finalPrice, 5_000_000);
    assert.equal("buyingPrice" in shown, false, "what the business paid is private");
  },
  "A2 marking a property sold or rented closes it everywhere": async (w) => {
    const { searchProperties } = require("../lib/properties/publicSearch");
    for (const status of ["SOLD", "RENTED"]) {
      const p = await listing(w.a.co.id);
      assert.equal((await call("admin/properties/[id]", "PUT", { as: w.a.owner, params: { id: p.id }, body: { status } })).status, 200);
      const row: any = await prisma.marketplaceListings.findUnique({ where: { id: p.id } });
      assert.deepEqual([row.status, row.listingMarketStatus, row.isAvailable], [status, status, false]);
      assert.equal((await searchProperties(w.a.co.id, {})).items.some((x: any) => x.id === p.id), false);
      const lead = { companyId: w.a.co.id, propertyId: p.id, propertyName: p.name, clientName: "V", clientEmail: "v@example.test", message: "Hi" };
      assert.equal((await call("admin/inquiries", "POST", { body: lead })).status, 409);
      assert.equal((await call("admin/showings", "POST", { body: { ...lead, dateTime: nextDay(2) } })).status, 409);
      assert.equal((await call("admin/offers", "POST", { body: { ...lead, offerAmount: 100 } })).status, 409);
    }
  },
  "A3 search filters return only matching properties": async (w) => {
    const { searchProperties } = require("../lib/properties/publicSearch");
    const c = w.b.co.id;
    const [rent, big, cheap] = await Promise.all([
      listing(c, { name: "Rent flat", listingTransactionType: "RENT", finalPrice: 60_000, locationName: "Westlands", bedrooms: [{ type: "1 Bedroom" }], amenities: ["gym"] }),
      listing(c, { name: "Big home", finalPrice: 90_000_000, bedrooms: [{ type: "5 Bedroom" }], bathrooms: "4", area: "4000" }),
      listing(c, { name: "Cheap home", finalPrice: 2_000_000, bedrooms: [{ type: "2 Bedroom" }], bathrooms: "1", area: "700" }),
    ]);
    const ids = async (q: any) => (await searchProperties(c, q)).items.map((p: any) => p.id).sort();
    assert.deepEqual(await ids({ transaction: "RENT" }), [rent.id]);
    assert.deepEqual(await ids({ transaction: "SALE" }), [big.id, cheap.id].sort());
    assert.deepEqual(await ids({ bedrooms: "5" }), [big.id]);
    assert.deepEqual(await ids({ bathrooms: "2" }), [big.id, rent.id].sort());
    assert.deepEqual(await ids({ minArea: "1000" }), [big.id]);
    assert.deepEqual(await ids({ maxPrice: "3000000" }), [cheap.id, rent.id].sort());
    assert.deepEqual(await ids({ location: "westlands" }), [rent.id]);
    assert.deepEqual(await ids({ q: "big" }), [big.id]);
    assert.deepEqual(await ids({ amenity: "gym" }), [rent.id]);
    assert.equal((await searchProperties(c, { sort: "price-asc" })).items[0].id, rent.id);
    assert.deepEqual(await ids({ page: "0", minPrice: "abc" }), [rent.id, big.id, cheap.id].sort(), "nonsense input is ignored");
  },
  "A4 a property with offers or viewings is archived, not deleted": async (w) => {
    const p = await listing(w.a.co.id);
    await call("admin/offers", "POST", { body: { companyId: w.a.co.id, propertyId: p.id, clientName: "Buyer", clientEmail: `buyer-${tag}@example.test`, offerAmount: 5 } });
    assert.equal((await call("admin/properties/[id]", "DELETE", { as: w.a.owner, params: { id: p.id } })).status, 200);
    assert.equal((await prisma.marketplaceListings.findUnique({ where: { id: p.id } }))?.status, "INACTIVE");
    const unused = await listing(w.a.co.id);
    await call("admin/properties/[id]", "DELETE", { as: w.a.owner, params: { id: unused.id } });
    assert.equal(await prisma.marketplaceListings.findUnique({ where: { id: unused.id } }), null);
  },

  // --- B. Inquiries ---
  "B1 an inquiry reaches the owner and the listing's agent, and the visitor hears back": async (w) => {
    const p = await listing(w.a.co.id, { email: w.a.agentUser.email });
    const res = await call("admin/inquiries", "POST", { body: { companyId: w.a.co.id, propertyId: p.id, clientName: "Asha", clientEmail: "asha@example.test", message: "Is it still available?" } });
    assert.equal(res.status, 201);
    const row: any = await prisma.inquiry.findUnique({ where: { id: res.data.id } });
    assert.deepEqual([row.companyId, row.propertyId, row.propertyName, row.assignedToAgentId], [w.a.co.id, p.id, p.name, w.a.agentUser.id]);
    const notice = await until(() => notices.find((n) => n.resourceId === row.id), "a notice to the business");
    assert.equal(notice.recipientPolicy.type, "COMPANY_ADMINS");
    assert.ok(notice.recipientPolicy.userIds.includes(w.a.agentUser.id), "the agent is told too");
    await until(() => mail.find((m) => m.recipient === "asha@example.test"), "an acknowledgement to the visitor");
    const saved: any = await until(async () => {
      const r: any = await prisma.inquiry.findUnique({ where: { id: row.id } });
      return r.activity?.some((a: any) => a.type === "CUSTOMER_UPDATE" && a.status === "SENT") && r;
    }, "the acknowledgement in the history");
    assert.ok(saved);
  },
  "B2 a visitor cannot pin an inquiry on someone else, or on another company's property": async (w) => {
    const victim = await person("USER");
    const mine = await listing(w.a.co.id);
    const res = await call("admin/inquiries", "POST", { body: { companyId: w.a.co.id, propertyId: mine.id, consumerId: victim.id, clientName: "X", clientEmail: "x@example.test", message: "hello", status: "Archived", assignedToAgentId: w.b.agentUser.id } });
    const row: any = await prisma.inquiry.findUnique({ where: { id: res.data.id } });
    assert.notEqual(row.consumerId, victim.id);
    assert.equal(row.status, "New");
    assert.notEqual(row.assignedToAgentId, w.b.agentUser.id);
    const theirs = await listing(w.b.co.id);
    assert.equal((await call("admin/inquiries", "POST", { body: { companyId: w.a.co.id, propertyId: theirs.id, clientName: "X", clientEmail: "x@example.test", message: "hello" } })).status, 404);
  },
  "B3 sending the same inquiry twice keeps one, and bots are dropped": async (w) => {
    const p = await listing(w.a.co.id);
    const body = { companyId: w.a.co.id, propertyId: p.id, clientName: "Twice", clientEmail: `twice-${tag}@example.test`, message: "Same words" };
    await call("admin/inquiries", "POST", { body });
    assert.ok((await call("admin/inquiries", "POST", { body })).status < 300);
    assert.equal(await prisma.inquiry.count({ where: { propertyId: p.id } }), 1);
    await call("admin/inquiries", "POST", { body: { ...body, message: "spam", website: "http://spam.test" } });
    assert.equal(await prisma.inquiry.count({ where: { propertyId: p.id } }), 1);
  },
  "B4 assigning, noting and replying are recorded, and a failed reply is not called sent": async (w) => {
    const p = await listing(w.a.co.id);
    const made = await call("admin/inquiries", "POST", { body: { companyId: w.a.co.id, propertyId: p.id, clientName: "Ben", clientEmail: "ben@example.test", message: "Price?" } });
    const params = { inquiryId: made.data.id };
    assert.equal((await call("admin/inquiries/[inquiryId]", "PATCH", { as: w.a.owner, params, body: { assignedToAgentId: w.b.agentUser.id } })).status, 404, "another company's agent");
    assert.equal((await call("admin/inquiries/[inquiryId]", "PATCH", { as: w.a.owner, params, body: { assignedToAgentId: w.a.agentUser.id, note: "Call after 5pm" } })).status, 200);
    await until(() => notices.find((n) => n.resourceId === made.data.id && n.recipientPolicy.type === "SPECIFIC_USERS" && n.recipientPolicy.userIds[0] === w.a.agentUser.id), "a notice to the assigned agent");
    mailWorks = false;
    const failed = await call("admin/inquiries/[inquiryId]/reply", "POST", { as: w.a.agentUser, params, body: { channel: "EMAIL", replyMessage: "It is 9M" } });
    mailWorks = true;
    assert.equal(failed.status, 502);
    assert.notEqual((await prisma.inquiry.findUnique({ where: { id: made.data.id } }))?.status, "Responded");
    assert.equal((await call("admin/inquiries/[inquiryId]/reply", "POST", { as: w.a.agentUser, params, body: { channel: "EMAIL", replyMessage: "It is 9M" } })).status, 200);
    const row: any = await prisma.inquiry.findUnique({ where: { id: made.data.id } });
    assert.equal(row.status, "Responded");
    const types = row.activity.map((a: any) => a.type);
    for (const type of ["ASSIGNED", "NOTE", "REPLY"]) assert.ok(types.includes(type), `${type} is in the history`);
  },
  "B5 the landing page contact form is accepted": async (w) => {
    const { contactPayload } = require("../components/site/layouts/RealEstateLayout/contactPayload");
    const res = await call("admin/inquiries", "POST", { body: contactPayload(w.a.co, { name: "Home visitor", email: "home@example.test", phone: "", message: "Selling my house" }) });
    assert.equal(res.status, 201);
  },

  // --- C. Viewings ---
  "C1 a guest requests a viewing, it is confirmed, and the guest (not the owner) is told": async (w) => {
    const p = await listing(w.a.co.id, { email: w.a.agentUser.email });
    const res = await call("admin/showings", "POST", { body: { companyId: w.a.co.id, propertyId: p.id, clientName: "Caro", clientEmail: "caro@example.test", dateTime: nextDay(3) } });
    assert.equal(res.status, 201);
    assert.equal(res.data.status, "Requested");
    const id = res.data.id;
    const row: any = await prisma.showing.findUnique({ where: { id } });
    assert.notEqual(row.clientId, w.a.owner.id, "a guest's viewing is not the owner's");
    assert.deepEqual([row.clientEmail, row.agentId], ["caro@example.test", w.a.agentUser.id]);
    await until(() => notices.find((n) => n.resourceId === id), "a notice to the business");
    await until(() => mail.find((m) => m.recipient === "caro@example.test" && /received|request/i.test(m.data.message)), "an acknowledgement");
    assert.equal((await call("admin/showings/[showingId]", "PATCH", { as: w.a.agentUser, params: { showingId: id }, body: { status: "Scheduled" } })).status, 200);
    await until(() => mail.find((m) => m.recipient === "caro@example.test" && /confirmed/i.test(m.data.message)), "the confirmation");
    assert.equal(mail.some((m) => m.recipient === w.a.owner.email), false);
  },
  "C2 past dates, double-booked agents and impossible steps are refused": async (w) => {
    const p = await listing(w.a.co.id, { email: w.a.agentUser.email });
    const body = { companyId: w.a.co.id, propertyId: p.id, clientName: "D", clientEmail: "d@example.test" };
    assert.equal((await call("admin/showings", "POST", { body: { ...body, dateTime: nextDay(-2) } })).status, 400);
    const first = await call("admin/showings", "POST", { body: { ...body, dateTime: nextDay(9) } });
    const second = await call("admin/showings", "POST", { body: { ...body, clientEmail: "e@example.test", dateTime: nextDay(9) } });
    assert.equal(second.status, 201, "a request is not a booking");
    const patch = (id: string, b: any) => call("admin/showings/[showingId]", "PATCH", { as: w.a.owner, params: { showingId: id }, body: b });
    assert.equal((await patch(first.data.id, { status: "Scheduled" })).status, 200);
    assert.equal((await patch(second.data.id, { status: "Scheduled" })).status, 409);
    assert.equal((await patch(second.data.id, { status: "Scheduled", dateTime: nextDay(10) })).status, 200);
    assert.equal((await patch(first.data.id, { status: "Canceled" })).status, 200);
    assert.equal((await patch(first.data.id, { status: "Completed" })).status, 409);
    assert.equal((await patch(first.data.id, { status: "Nonsense" })).status, 400);
  },
  "C3 a customer moves or cancels their own viewing, and nobody else's": async (w) => {
    const [me, other] = await Promise.all([person("USER"), person("USER")]);
    const p = await listing(w.a.co.id);
    const made = await call("admin/showings", "POST", { as: me, body: { companyId: w.a.co.id, propertyId: p.id, clientName: "Me", clientEmail: me.email, dateTime: nextDay(12) } });
    assert.equal((await prisma.showing.findUnique({ where: { id: made.data.id } }))?.clientId, me.id);
    const act = (as: any, body: any) => call("site/[slug]/me/tenancy-actions", "POST", { as, params: { slug: w.a.co.slug }, body: { showingId: made.data.id, ...body } });
    assert.equal((await act(other, { action: "CANCEL_VIEWING" })).status, 404);
    assert.equal((await act(me, { action: "RESCHEDULE_VIEWING", dateTime: nextDay(13) })).status, 200);
    assert.equal((await prisma.showing.findUnique({ where: { id: made.data.id } }))?.status, "Requested");
    assert.equal((await act(me, { action: "CANCEL_VIEWING" })).status, 200);
    assert.equal((await prisma.showing.findUnique({ where: { id: made.data.id } }))?.status, "Canceled");
  },
  "C4 a reminder goes out once, only for confirmed viewings": async (w) => {
    const { sendViewingReminders } = require("../lib/properties/viewingReminders");
    const p = await listing(w.a.co.id);
    const soon = new Date(Date.now() + 5 * 3_600_000);
    const make = (status: any, email: string) => prisma.showing.create({ data: { companyId: w.a.co.id, propertyId: p.id, propertyName: p.name, clientName: "R", clientEmail: email, dateTime: soon, status } as any });
    await Promise.all([make("Scheduled", `yes-${tag}@example.test`), make("Requested", `no-${tag}@example.test`)]);
    await sendViewingReminders();
    await sendViewingReminders();
    assert.equal(mail.filter((m) => m.recipient === `yes-${tag}@example.test`).length, 1);
    assert.equal(mail.filter((m) => m.recipient === `no-${tag}@example.test`).length, 0);
  },

  // --- D. Offers and rental applications ---
  "D1 an application is reviewed, the applicant hears, and the property follows the deal": async (w) => {
    const p = await listing(w.a.co.id, { listingTransactionType: "RENT", email: w.a.agentUser.email });
    const email = `applicant-${tag}@example.test`;
    const made = await call("admin/offers", "POST", { body: { companyId: w.a.co.id, propertyId: p.id, clientName: "App", clientEmail: email, clientPhone: "0712000000", offerAmount: 60_000, closureDate: nextDay(20), notes: "Two people" } });
    assert.equal(made.status, 201);
    await until(() => notices.find((n) => n.resourceId === made.data.id), "a notice to the business");
    await until(() => mail.find((m) => m.recipient === email), "an acknowledgement");
    const row: any = await prisma.offerContract.findUnique({ where: { id: made.data.id } });
    assert.equal(row.agentId, w.a.agentUser.id);
    assert.equal(row.closureDate?.toISOString(), nextDay(20), "the move-in date is kept");
    const move = (status: string) => call("admin/offers/[offerId]", "PATCH", { as: w.a.owner, params: { offerId: row.id }, body: { status } });
    const market = async () => (await prisma.marketplaceListings.findUnique({ where: { id: p.id } }))?.listingMarketStatus;
    assert.equal((await move("Accepted")).status, 200);
    assert.equal(await market(), "UNDER_OFFER");
    await until(() => mail.find((m) => m.recipient === email && /accepted|approved/i.test(m.data.message)), "the decision");
    assert.equal((await move("Closed")).status, 200);
    assert.equal(await market(), "RENTED");
  },
  "D2 an offer cannot be made in another person's name": async (w) => {
    const victim = await person("USER");
    const p = await listing(w.a.co.id);
    const made = await call("admin/offers", "POST", { body: { companyId: w.a.co.id, propertyId: p.id, clientId: victim.id, clientName: "Fake", clientEmail: `fake-${tag}@example.test`, offerAmount: 10 } });
    assert.notEqual((await prisma.offerContract.findUnique({ where: { id: made.data.id } }))?.clientId, victim.id);
  },
  "D3 rejecting the only accepted offer puts the property back on the market": async (w) => {
    const p = await listing(w.a.co.id);
    const made = await call("admin/offers", "POST", { body: { companyId: w.a.co.id, propertyId: p.id, clientName: "Z", clientEmail: `z-${tag}@example.test`, offerAmount: 10 } });
    for (const [status, expected] of [["Accepted", "UNDER_OFFER"], ["Rejected", "AVAILABLE"]]) {
      await call("admin/offers/[offerId]", "PATCH", { as: w.a.owner, params: { offerId: made.data.id }, body: { status } });
      assert.equal((await prisma.marketplaceListings.findUnique({ where: { id: p.id } }))?.listingMarketStatus, expected);
    }
  },

  // --- E. Staff ---
  "E1 an agent sees and changes only their own leads": async (w) => {
    const p = await listing(w.a.co.id);
    const [own, others] = await Promise.all([w.a.agentUser.id, w.a.owner.id].map((assignedToAgentId) =>
      prisma.inquiry.create({ data: { companyId: w.a.co.id, propertyId: p.id, clientName: "L", clientEmail: "l@example.test", message: "m", assignedToAgentId } })));
    const list = await call("admin/inquiries", "GET", { as: w.a.agentUser });
    const ids = list.data.results.map((i: any) => i.id);
    assert.ok(ids.includes(own.id));
    assert.equal(ids.includes(others.id), false);
    assert.equal((await call("admin/inquiries/[inquiryId]/status", "PATCH", { as: w.a.agentUser, params: { inquiryId: others.id }, body: { status: "Read" } })).status, 404);
    assert.equal((await call("admin/inquiries/[inquiryId]/status", "PATCH", { as: w.a.agentUser, params: { inquiryId: own.id }, body: { status: "Read" } })).status, 200);
    const seen = await call("admin/inquiries", "GET", { as: w.a.owner });
    assert.equal(seen.data.results.find((i: any) => i.id === own.id).status, "Read", "the owner sees the agent's change");
  },
  "E2 an agent created on the Agents page can open the Real Estate pages, not the finances": async (w) => {
    const made = await call("admin/properties-agents", "POST", { as: w.a.owner, body: { name: "New Agent", email: `new-${tag}@example.test`, phone: "0711", bio: "b" } });
    assert.equal(made.status, 201);
    const user = await prisma.user.findUnique({ where: { email: `new-${tag}@example.test` } });
    const { resolveAuthorizationContext, canAccessRoute } = require("../lib/rbac");
    const ctx = await resolveAuthorizationContext({ id: user!.id, role: "AGENT" }, w.a.co.id);
    for (const page of ["properties", "properties-inquiries", "properties-showings"]) {
      assert.equal(canAccessRoute(ctx, `/admin/${w.a.co.slug}/${page}`).allowed, true, page);
    }
    for (const p of ["property.manage", "finance.view", "staff.view"]) assert.equal(ctx.permissionSet.has(p), false, p);
    const { getRealEstateDashboardData } = require("../lib/multi-vertical-dashboard-service");
    const board = await getRealEstateDashboardData(w.a.co.id, user!.id, ctx);
    assert.equal(board.metrics.revenueThisMonth, 0);
    assert.equal(board.financeHidden, true);
  },

  // --- F. Tenants and money ---
  "F1 a rent payment settles the invoice once, updates the books and sends a receipt": async (w) => {
    const { fee } = await tenancy(w.a);
    const pay = (amount: number) => call("admin/property/fees/[id]/pay", "POST", { as: w.a.owner, params: { id: fee.id }, body: { amount } });
    assert.equal((await pay(4_000)).status, 200);
    let row: any = await prisma.hostelFee.findUnique({ where: { id: fee.id } });
    assert.deepEqual([row.amountPaid, row.status], [4_000, "PARTIAL"]);
    const both = await Promise.all([pay(6_000), pay(6_000)]);
    row = await prisma.hostelFee.findUnique({ where: { id: fee.id }, include: { hostelMember: true } });
    assert.equal(row.amountPaid, 10_000);
    assert.equal(row.status, "PAID");
    const accepted = both.filter((r) => r.status === 200).length;
    assert.equal(row.hostelMember.accountBalance, (accepted - 1) * 6_000, "no money is lost or invented");
    await until(() => mail.find((m) => /10,000|6,000|4,000/.test(m.data.message || "") && /INV/.test(m.data.message || "")), "a receipt");
  },
  "F2 the rent, visitor and allocation screens load for a tenant who is a customer": async (w) => {
    const { user } = await tenancy(w.a);
    for (const route of ["admin/property/fees", "admin/property/room-assignments", "admin/property/visitors", "admin/property/allocate"]) {
      const res = await call(route, "GET", { as: w.a.owner });
      assert.equal(res.status, 200, route);
      if (route === "admin/property/fees") assert.ok(JSON.stringify(res.json).includes(user.name!), "the tenant's name is shown");
    }
  },
  "F3 a tenant reports a fault and the business is told": async (w) => {
    const { user } = await tenancy(w.a);
    const res = await call("site/[slug]/me/tenancy-actions", "POST", { as: user, params: { slug: w.a.co.slug }, body: { action: "SUBMIT_MAINTENANCE_REQUEST", category: "PLUMBING", priority: "NORMAL", description: "Leaking tap" } });
    assert.equal(res.status, 201);
    await until(() => notices.find((n) => n.resourceId === res.data.id), "a notice to the business");
    const mine = await call("site/[slug]/me/properties-dashboard", "GET", { as: user, params: { slug: w.a.co.slug } });
    assert.equal(mine.json.maintenanceRequests.length, 1);
  },
  "F4 a guest can reserve a short stay": async (w) => {
    const p = await listing(w.a.co.id, { listingTransactionType: "RENT", finalPrice: 5_000, duration: "night" });
    const body = { checkIn: nextDay(30).slice(0, 10), checkOut: nextDay(32).slice(0, 10), guestName: "Guest", guestEmail: `guest-${tag}@example.test`, guestPhone: "0712" };
    const book = (guest: string) => call("properties/[id]/book", "POST", { params: { id: p.id }, body: { ...body, guestEmail: `${guest}-${tag}@example.test` } });
    const both = await Promise.all([book("guest1"), book("guest2")]);
    assert.deepEqual(both.map((r) => r.status).sort(), [201, 409], "one of two guests asking at once");
    assert.equal((await book("guest3")).status, 409);
  },

  // --- G. Isolation and privacy ---
  "G1 neither company can read or change the other's records": async (w) => {
    const p = await listing(w.a.co.id);
    const inq = await prisma.inquiry.create({ data: { companyId: w.a.co.id, clientName: "S", clientEmail: "s@example.test", message: "secret" } });
    const show = await prisma.showing.create({ data: { companyId: w.a.co.id, propertyId: p.id, propertyName: p.name, clientName: "S", clientId: w.a.owner.id, dateTime: new Date() } });
    const { fee } = await tenancy(w.a);
    const as = w.b.owner;
    const refused = async (route: string, method: string, params: any, body?: any) => {
      const r = await call(route, method, { as, params, body });
      assert.ok([403, 404].includes(r.status), `${method} ${route} gave ${r.status}`);
      const named = await call(route, method, { as, params, body, query: { companyId: w.a.co.id } });
      assert.ok([403, 404].includes(named.status), `${method} ${route} naming the company gave ${named.status}`);
    };
    await refused("admin/properties/[id]", "GET", { id: p.id });
    await refused("admin/properties/[id]", "PUT", { id: p.id }, { status: "SOLD" });
    await refused("admin/properties/[id]", "DELETE", { id: p.id });
    await refused("admin/inquiries/[inquiryId]", "GET", { inquiryId: inq.id });
    await refused("admin/inquiries/[inquiryId]", "PATCH", { inquiryId: inq.id }, { status: "Read" });
    await refused("admin/inquiries/[inquiryId]/reply", "POST", { inquiryId: inq.id }, { replyMessage: "x" });
    await refused("admin/showings/[showingId]", "PATCH", { showingId: show.id }, { status: "Completed" });
    await refused("admin/property/fees/[id]/pay", "POST", { id: fee.id }, { amount: 1 });
    for (const route of ["admin/inquiries", "admin/showings", "admin/offers", "admin/properties", "admin/property/fees", "admin/properties-agents"]) {
      const r = await call(route, "GET", { as });
      assert.equal(r.status, 200, route);
      assert.equal(JSON.stringify(r.json).includes(w.a.co.id), false, `${route} leaks`);
      assert.equal((await call(route, "GET", {})).status, 401, `${route} needs a session`);
    }
  },
  "G2 a customer's account shows their own records only": async (w) => {
    const [me, stranger] = await Promise.all([person("USER"), person("USER")]);
    await prisma.user.update({ where: { id: stranger.id }, data: { emailVerified: false } });
    await prisma.inquiry.create({ data: { companyId: w.a.co.id, consumerId: me.id, clientName: "Me", clientEmail: stranger.email!, message: "mine" } });
    const read = async (as: any) => (await call("site/[slug]/me/properties-dashboard", "GET", { as, params: { slug: w.a.co.slug } })).json;
    assert.equal((await read(me)).inquiries.length, 1);
    assert.equal((await read(stranger)).inquiries.length, 0, "an unverified email proves nothing");
  },
  "G3 the public page carries no sign-in codes": async () => {
    const { pageDataInclude } = require("../lib/company-fetcher");
    const include: any = pageDataInclude();
    // The others are mapped field by field in transformPrismaToStoreForm.
    assert.ok(include.salesAgents.select && !include.salesAgents.select.loginCode, "salesAgents sends every column");
  },

  // --- H. Dashboard and landing page ---
  "H1 dashboard counts match the records": async (w) => {
    const { getRealEstateDashboardData } = require("../lib/multi-vertical-dashboard-service");
    const c = await company(`Counts${++seq}`);
    await Promise.all([listing(c.co.id), listing(c.co.id, { listingTransactionType: "RENT" }), listing(c.co.id, { status: "SOLD", listingMarketStatus: "SOLD", isAvailable: false }), listing(c.co.id, { status: "DRAFT", isAvailable: false })]);
    const { metrics } = await getRealEstateDashboardData(c.co.id, c.owner.id);
    assert.deepEqual([metrics.totalProperties, metrics.activeListings, metrics.draftListings, metrics.rentalListingsCount], [4, 2, 1, 1]);
  },
  "H2 landing page figures come from real listings": async (w) => {
    const { getPropertyInsights } = require("../lib/properties/publicSearch");
    const c = await company(`Insight${++seq}`);
    await Promise.all([listing(c.co.id, { finalPrice: 100, email: c.agentUser.email }), listing(c.co.id, { finalPrice: 300 }), listing(c.co.id, { status: "SOLD", isAvailable: false }), listing(c.co.id, { finalPrice: 5, listingTransactionType: "RENT" }), listing(c.co.id, { finalPrice: 7, listingTransactionType: "RENT", locationName: "Ruaka" })]);
    const out = await getPropertyInsights(c.co.id);
    assert.deepEqual(out.locations.kilimani, { listings: 3, avgPrice: 200, perMonth: false }, "rents do not pull down sale prices");
    assert.deepEqual(out.locations.ruaka, { listings: 1, avgPrice: 7, perMonth: true });
    assert.equal(out.agents[c.agent.id].listings, 1);
  },
  "H3 text edited in the website builder reaches every section": async () => {
    const { createElement } = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { ThemeSectionContainer } = require("../lib/website-builder/createThemeSectionAdapter");
    const { AppRouterContext } = require("next/dist/shared/lib/app-router-context.shared-runtime");
    const { REAL_ESTATE_SECTIONS } = require("../lib/website-builder/registry/property");
    const base = "../components/site/layouts/RealEstateLayout/body/components/";
    const props: Record<string, any> = {
      "property-categories": ["CategoriesSection", { store: { slug: "s", StoreCategory: [] } }],
      "all-listings": ["ListingsSection", { products: [{ id: "a".repeat(24), name: "P" }], slug: "s" }],
      "trending-locations": ["TrendingLocations", { locations: [{ id: "1", name: "Karen", slug: "karen" }], slug: "s" }],
      "why-choose-us": ["WhyChooseUs", { CoreValues: [{ id: "1", title: "T", description: "D" }], metrics: [], awards: [] }],
      "realestate-agents": ["AgentsSection", { agents: [{ id: "1", user: { name: "Ann" } }], slug: "s" }],
      "realestate-testimonials": ["TestimonialsSection", { testimonials: [{ id: "1", author: "A", quote: "Q" }] }],
      "realestate-faqs": ["FAQSection", { faqs: [{ id: "1", question: "Q", answer: "A" }] }],
      "realestate-newsletter": ["NewsletterSection", {}],
    };
    for (const [id, [file, p]] of Object.entries(props)) {
      const section = REAL_ESTATE_SECTIONS.find((s: any) => s.id === id);
      assert.ok(section, id);
      const Component = require(`${base}${file}`).default;
      const html = renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: {} }, createElement(ThemeSectionContainer, {
        sections: [{ id, type: section.type, component: section.component, visible: true, content: { ...section.defaultContent, title: `Edited ${id}` } }],
        sectionMap: { [id]: createElement(Component, p) },
      })));
      assert.ok(html.includes(`Edited ${id}`), `${id} ignores the builder`);
      assert.equal(/12 Listings|DreamNest/.test(html), false, `${id} shows made-up content`);
    }
  },
};

async function tenancy(side: any) {
  const user = await person("USER");
  const consumer = await prisma.consumer.create({ data: { userId: user.id, companyId: side.co.id } });
  const n = ++seq;
  const block = await prisma.hostelBlock.create({ data: { companyId: side.co.id, name: `Block ${n}`, type: "MIXED" } as any });
  const room = await prisma.hostelRoom.create({ data: { blockId: block.id, roomNumber: `R${n}`, floor: 1, capacity: 1, type: "SINGLE", rentPerMonth: 10_000 } as any });
  const member = await prisma.hostelMember.create({ data: { companyId: side.co.id, consumerId: consumer.id, memberId: `M-${tag}-${n}` } });
  await prisma.hostelAllocation.create({ data: { roomId: room.id, hostelMemberId: member.id, status: "ACTIVE", startDate: new Date() } as any });
  await prisma.propertyLease.create({ data: { companyId: side.co.id, leaseNumber: `L-${tag}-${n}`, roomId: room.id, hostelMemberId: member.id, status: "ACTIVE", startDate: new Date(), endDate: new Date(Date.now() + 200 * DAY), rentAmount: 10_000 } });
  const fee = await prisma.hostelFee.create({ data: { companyId: side.co.id, invoiceNumber: `INV-${tag}-${n}`, hostelMemberId: member.id, roomId: room.id, rentAmount: 10_000, messAmount: 0, totalAmount: 10_000, dueDate: new Date(Date.now() + 5 * DAY) } });
  return { user, fee, room, member };
}

async function main() {
  const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
  // A new database creates collections on first use, which is too slow inside a transaction.
  await Promise.all(["Booking", "Client", "Consumer", "User", "HostelFee", "HostelMember", "marketplaceListings"].map((name) => (prisma as any).$runCommandRaw({ create: name }).catch(() => {})));
  // Compile what the handlers load on demand now, so it does not count against their time limit.
  for (const path of ["admin/properties", "admin/properties/[id]", "admin/inquiries", "admin/inquiries/[inquiryId]", "admin/inquiries/[inquiryId]/reply", "admin/showings", "admin/showings/[showingId]", "admin/offers", "admin/offers/[offerId]"]) load(path);
  for (const path of ["services/bookingNotifier", "whatsapp/outbound", "whatsapp/normalizePhone", "auth/authorization"]) require(`../lib/${path}`);
  await call("admin/properties", "GET");
  for (const path of ["admin/inquiries", "admin/showings", "admin/offers"]) await call(path, "POST", { body: { companyId: "none", propertyId: "x", clientName: "x", clientEmail: "x@example.test", message: "x", dateTime: nextDay(1), offerAmount: 1 } });
  const [a, b] = await Promise.all([company("Alpha"), company("Beta")]);
  let failed = 0;
  let ran = 0;
  for (const [name, test] of Object.entries(tests)) {
    if (only && !only.test(name)) continue;
    ran++;
    mailWorks = true;
    try {
      await test({ a, b });
      report(`PASS  ${name}`);
    } catch (error: any) {
      failed++;
      report(`FAIL  ${name}\n      ${String(error?.message || error).replace(/\x1b\[\d+m/g, "").split("\n").filter((l) => l.trim()).slice(-3).join(" ").slice(0, 300)}`);
    }
  }
  report(`${ran - failed} of ${ran} passed`);
  await (prisma as any).$disconnect();
  process.exit(failed ? 1 : 0);
}
main();
