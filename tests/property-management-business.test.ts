/**
 * tests/property-management-business.test.ts
 *
 * Property Management from the website to the office, the staff and back: publishing units, inquiries, viewings,
 * applications, tenancies, rent, repairs and who may see what. Real API routes on a real database with two companies.
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/pm_test?replicaSet=rs0" npm run test:property-management
 *
 * Pass a name pattern to run one group, e.g. "^[A-C]", so groups can run side by side on separate databases.
 * Gateways, storage, email, WhatsApp, SMS and the network are replaced: nothing leaves the machine.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXT_PUBLIC_SITE_URL = process.env.NEXT_PUBLIC_APP_URL = "https://salesmanpro.store";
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


/** The payment gateways. A payment is confirmed only when a test says so. */
const gateway = { source: "PLATFORM_DEFAULT", paid: new Map<string, any>(), prompts: 0 };
Object.assign(require("../lib/payments/resolver"), {
  resolvePaymentConfiguration: async ({ provider }: any) => ({ credentialSource: gateway.source, credentials: provider === "MPESA" ? { consumerKey: "k", shortcode: "600000" } : { secretKey: "sk_test_x" } }),
  getAvailableStorePaymentMethods: async () => ({ availableMethods: [{ provider: "MPESA" }, { provider: "PAYSTACK" }] }),
});
Object.assign(require("../lib/payments/paystack"), {
  initializePaystackTransaction: async (i: any) => ({ authorization_url: "https://pay.test/" + i.reference }),
  verifyPaystackTransaction: async (reference: string) => gateway.paid.get(reference) || { status: "abandoned", reference },
});
Object.assign(require("../lib/payments/mpesa"), {
  initiateStkPush: async () => ({ ResponseCode: "0", CheckoutRequestID: "ws_" + randomBytes(6).toString("hex"), MerchantRequestID: "m" + ++gateway.prompts }),
});

interface World { [key: string]: any }
async function company(name: string) {
  const owner = await person("ADMIN");
  const co = await prisma.company.create({ data: { name, slug: name.toLowerCase() + "-" + tag, category: "Property Management", contactEmail: owner.email, userId: owner.id, currency: "KES" } as any });
  await prisma.user.update({ where: { id: owner.id }, data: { companyId: co.id } });
  owner.companyId = co.id;
  // Someone who sees properties and only their own work, and has no finance permission.
  const agentUser = await person("AGENT", co.id, { jobTitle: "Real Estate Agent", accessScope: "OWN_RECORDS" });
  await prisma.salesAgent.create({ data: { userId: agentUser.id, companyId: co.id, loginCode: "P" + tag + ++seq } });
  return { owner, co, agentUser };
}
async function unit(side: any, extra: any = {}, blockExtra: any = {}) {
  const n = ++seq;
  const block = await prisma.hostelBlock.create({ data: { companyId: side.co.id, name: "Block " + n, type: "MIXED", ...blockExtra } as any });
  const made = await call("admin/property/rooms", "POST", { as: side.owner, body: { blockId: block.id, roomNumber: "U" + n, capacity: 1, type: "TWO_BEDROOM_APARTMENT", floor: 2, rentPerMonth: 40_000, ...extra } });
  assert.equal(made.status, 201, JSON.stringify(made.json));
  return { block, room: await prisma.hostelRoom.findUniqueOrThrow({ where: { id: made.data.id } }) };
}
/** A customer with an account who first signed up with another business. */
async function customer(elsewhere?: string) {
  const user = await person("CONSUMER");
  const consumer = await prisma.consumer.create({ data: { userId: user.id, ...(elsewhere ? { companyId: elsewhere } : {}) } as any });
  return { user, consumer };
}
const { searchProperties, findPublicProperty } = require("../lib/properties/publicSearch");
const listed = async (companyId: string, id: string) => (await searchProperties(companyId, {})).items.some((p: any) => p.id === id);
const room = (id: string) => prisma.hostelRoom.findUniqueOrThrow({ where: { id } });
const portal = async (side: any, user: any) => (await call("site/[slug]/me/properties-dashboard", "GET", { as: user, params: { slug: side.co.slug } })).json;
const act = (side: any, user: any, body: any) => call("site/[slug]/me/tenancy-actions", "POST", { as: user, params: { slug: side.co.slug }, body });
const YEAR = { startDate: nextDay(0), endDate: nextDay(365) };

/** Applies on the website, is accepted, and moves in. */
async function tenancy(side: any, elsewhere?: string, extra: any = {}) {
  const { room: r } = await unit(side);
  const published = await call("admin/properties/sync-vacant-unit", "POST", { as: side.owner, body: { roomId: r.id } });
  assert.equal(published.status, 201, JSON.stringify(published.json));
  const { user } = await customer(elsewhere);
  const applied = await call("admin/offers", "POST", { as: user, body: { companyId: side.co.id, propertyId: published.data.id, clientName: user.name, clientEmail: user.email, clientPhone: "0712345678", offerAmount: 40_000 } });
  assert.equal(applied.status, 201, JSON.stringify(applied.json));
  const offerId = applied.data.id;
  assert.equal((await call("admin/offers/[offerId]", "PATCH", { as: side.owner, params: { offerId }, body: { status: "Accepted" } })).status, 200);
  const started = await call("admin/offers/[offerId]/tenancy", "POST", { as: side.owner, params: { offerId }, body: { roomId: r.id, ...YEAR, rentAmount: 40_000, depositAmount: 40_000, ...extra } });
  assert.equal(started.status, 201, JSON.stringify(started.json));
  return { user, room: r, listingId: published.data.id, offerId, lease: started.data.lease, reference: applied.data.reference };
}
async function invoice(side: any, lease: any) {
  const made = await call("admin/property/leases/[id]/generate-invoice", "POST", { as: side.owner, params: { id: lease.id }, body: {} });
  assert.equal(made.status, 201, JSON.stringify(made.json));
  return made.data;
}
const pay = (side: any, user: any, method: string, body: any) => call("site/[slug]/me/property-checkout", method, { as: user, params: { slug: side.co.slug }, body });
const fee = (id: string) => prisma.hostelFee.findUniqueOrThrow({ where: { id } });
const { settlePropertyPayment, recordRentPayment } = require("../lib/properties/payments");

const tests: Record<string, (w: World) => Promise<void>> = {
  // --- A. Publication and availability ---
  "A1 a vacant unit is published with its rent and found by a customer": async (w) => {
    const { room: r, block } = await unit(w.a);
    const res = await call("admin/properties/sync-vacant-unit", "POST", { as: w.a.owner, body: { roomId: r.id } });
    assert.equal(res.status, 201);
    assert.equal(await listed(w.a.co.id, res.data.id), true);
    const shown = await findPublicProperty(w.a.co.id, res.data.id);
    assert.equal(shown.finalPrice, 40_000);
    assert.equal(shown.listingTransactionType, "RENT");
    assert.equal((await searchProperties(w.a.co.id, { transaction: "RENT", bedrooms: "2", q: block.name })).total, 1);
    assert.equal((await call("admin/properties/sync-vacant-unit", "POST", { as: w.a.owner, body: { roomId: r.id } })).status, 200, "publishing again updates the same listing");
    assert.equal(await prisma.marketplaceListings.count({ where: { companyId: w.a.co.id, name: res.data.name } }), 1);
  },
  "A2 a change of rent reaches the website, and a unit without rent is not published": async (w) => {
    const { room: r } = await unit(w.a);
    const { data } = await call("admin/properties/sync-vacant-unit", "POST", { as: w.a.owner, body: { roomId: r.id } });
    assert.equal((await call("admin/property/rooms/[id]", "PATCH", { as: w.a.owner, params: { id: r.id }, body: { rentPerMonth: 45_000 } })).status, 200);
    assert.equal((await findPublicProperty(w.a.co.id, data.id)).finalPrice, 45_000);
    const { room: free } = await unit(w.a, { rentPerMonth: 0 });
    assert.equal((await call("admin/properties/sync-vacant-unit", "POST", { as: w.a.owner, body: { roomId: free.id } })).status, 400);
  },
  "A3 a building stays listed until its last unit is let, and shows which are free": async (w) => {
    const { publicUnits } = require("../lib/properties/units");
    const building = await prisma.marketplaceListings.create({ data: { companyId: w.a.co.id, name: "Tower " + ++seq, category: "Property", subCategory: {}, finalPrice: 30_000, sellingPrice: 30_000, buyingPrice: 0, status: "ACTIVE", type: "For Rent", listingTransactionType: "RENT" } as any });
    const block = await prisma.hostelBlock.create({ data: { companyId: w.a.co.id, name: "T" + seq, type: "MIXED", propertyId: building.id } as any });
    const ids: string[] = [];
    for (const n of ["1", "2"]) ids.push((await call("admin/property/rooms", "POST", { as: w.a.owner, body: { blockId: block.id, roomNumber: n, capacity: 1, type: "SINGLE", rentPerMonth: 30_000 } })).data.id);
    const leases: any[] = [];
    for (const [i, id] of ids.entries()) {
      const { consumer } = await customer(w.a.co.id);
      const moved = await call("admin/property/allocate", "POST", { as: w.a.owner, body: { roomId: id, consumerId: consumer.id } });
      assert.equal(moved.status, 201, JSON.stringify(moved.json));
      leases.push(moved.data);
      const u = await publicUnits(w.a.co.id, building.id);
      assert.deepEqual([u.total, u.vacant], [2, 1 - i]);
      assert.equal(JSON.stringify(u).includes(consumer.id), false, "never who lives there");
      assert.equal(await listed(w.a.co.id, building.id), i === 0);
    }
    assert.equal((await call("admin/property/residents/checkout", "PATCH", { as: w.a.owner, body: { allocationId: leases[0].id } })).status, 200);
    assert.equal(await listed(w.a.co.id, building.id), true, "back on the website");
  },

  // --- B. Inquiries ---
  "B1 an inquiry reaches the office, is assigned, answered, and the customer writes back": async (w) => {
    const { room: r } = await unit(w.a);
    const { data: p } = await call("admin/properties/sync-vacant-unit", "POST", { as: w.a.owner, body: { roomId: r.id } });
    const { user } = await customer(w.b.co.id);
    const asked = await call("admin/inquiries", "POST", { as: user, body: { companyId: w.a.co.id, propertyId: p.id, clientName: user.name, clientEmail: user.email, message: "Is it furnished?" } });
    assert.equal(asked.status, 201, JSON.stringify(asked.json));
    const inq = await prisma.inquiry.findFirstOrThrow({ where: { companyId: w.a.co.id, propertyId: p.id } });
    await until(() => notices.find((n) => n.resourceId === inq.id), "a notice to the office");
    assert.equal((await call("admin/inquiries/[inquiryId]", "PATCH", { as: w.a.owner, params: { inquiryId: inq.id }, body: { assignedToAgentId: w.a.agentUser.id } })).status, 200);
    const replied = await call("admin/inquiries/[inquiryId]/reply", "POST", { as: w.a.agentUser, params: { inquiryId: inq.id }, body: { message: "Yes, fully", replyMessage: "Yes, fully" } });
    assert.ok(replied.status < 300, JSON.stringify(replied.json));
    let mine = (await portal(w.a, user)).inquiries.find((i: any) => i.id === inq.id);
    assert.deepEqual(mine.messages.map((m: any) => [m.from, m.text]), [["BUSINESS", "Yes, fully"]]);
    assert.equal(JSON.stringify(mine).includes("Assigned to"), false, "staff history stays private");
    assert.equal((await act(w.a, user, { action: "SEND_MESSAGE", kind: "inquiry", id: inq.id, text: "Great, when can I see it?" })).status, 201);
    await until(() => notices.find((n) => /wrote back/.test(n.title) && n.resourceId === inq.id), "the office is told of the answer");
    const other = (await customer()).user;
    assert.equal((await act(w.a, other, { action: "SEND_MESSAGE", kind: "inquiry", id: inq.id, text: "hi" })).status, 404, "someone else's conversation");
  },

  // --- C. Viewings ---
  "C1 a viewing is requested, confirmed with an agent, and its outcome recorded": async (w) => {
    const { room: r } = await unit(w.a);
    const { data: p } = await call("admin/properties/sync-vacant-unit", "POST", { as: w.a.owner, body: { roomId: r.id } });
    const { user } = await customer();
    const asked = await call("admin/showings", "POST", { as: user, body: { companyId: w.a.co.id, propertyId: p.id, clientName: user.name, clientEmail: user.email, clientPhone: "0712345678", dateTime: nextDay(3) } });
    assert.equal(asked.status, 201, JSON.stringify(asked.json));
    const show = await prisma.showing.findFirstOrThrow({ where: { companyId: w.a.co.id, propertyId: p.id } });
    assert.equal(show.status, "Requested");
    const before = mail.length;
    assert.equal((await call("admin/showings/[showingId]", "PATCH", { as: w.a.owner, params: { showingId: show.id }, body: { status: "Scheduled", agentId: w.a.agentUser.id } })).status, 200);
    await until(() => mail.length > before, "a confirmation to the customer");
    assert.equal((await portal(w.a, user)).showings[0].status, "Scheduled");
    assert.equal((await call("admin/showings/[showingId]", "PATCH", { as: w.a.agentUser, params: { showingId: show.id }, body: { status: "Completed" } })).status, 200);
    assert.equal((await prisma.showing.findUniqueOrThrow({ where: { id: show.id } })).status, "Completed");
  },

  // --- D. Applications and tenancies ---
  "D1 an application: more information, a document, acceptance and move-in": async (w) => {
    const { room: r } = await unit(w.a);
    const { data: p } = await call("admin/properties/sync-vacant-unit", "POST", { as: w.a.owner, body: { roomId: r.id } });
    const { user } = await customer(w.b.co.id);
    const apply = () => call("admin/offers", "POST", { as: user, body: { companyId: w.a.co.id, propertyId: p.id, clientName: user.name, clientEmail: user.email, offerAmount: 40_000 } });
    const applied = await apply();
    assert.match(applied.data.reference, /^APP-/);
    assert.equal((await apply()).status, 409, "one open application each");
    const offerId = applied.data.id;
    const params = { slug: w.a.co.slug, offerId };
    const before = mail.length;
    const asked = await call("admin/offers/[offerId]/request-info", "POST", { as: w.a.owner, params: { offerId }, body: { message: "Please send your ID" } });
    assert.equal(asked.status, 200, JSON.stringify(asked.json));
    assert.equal(asked.data.delivery, "SENT");
    assert.ok(mail.length > before);
    assert.equal((await portal(w.a, user)).offers[0].messages[0].request, true);

    const { documentStorage } = require("../lib/properties/applicationDocuments");
    documentStorage.createUploadSession = async (s: any) => ({ mediaId: (await prisma.mediaAsset.create({ data: { ownerId: s.userId, companyId: s.companyId, type: "IMAGE", source: "UPLOAD", status: "PENDING", originalName: s.filename, storageKey: "private/key", url: "https://cdn.test/private/key", visibility: "PRIVATE", entityType: s.metadata.entityType, entityId: s.metadata.entityId } as any })).id, uploadUrl: "https://upload.test", contentType: s.contentType });
    documentStorage.verifyAndProcessUpload = async () => ({ success: true });
    const docs = (as: any, body: any) => call("site/[slug]/me/applications/[offerId]/documents", "POST", { as, params, body });
    assert.equal((await docs(user, { name: "id.exe", type: "application/x-msdownload", size: 10 })).status, 400);
    const up = await docs(user, { name: "id.pdf", type: "application/pdf", size: 1000 });
    assert.equal(up.status, 200, JSON.stringify(up.json));
    assert.equal((await docs((await customer()).user, { mediaId: up.data.mediaId })).status, 404, "someone else's application");
    assert.equal((await docs(user, { mediaId: up.data.mediaId })).status, 201);
    const mine = JSON.stringify(await portal(w.a, user));
    assert.ok(mine.includes("id.pdf"));
    assert.equal(mine.includes("private/key"), false, "a file's address is never shown");

    const start = (body: any = {}) => call("admin/offers/[offerId]/tenancy", "POST", { as: w.a.owner, params: { offerId }, body: { roomId: r.id, ...YEAR, rentAmount: 40_000, depositAmount: 40_000, ...body } });
    assert.equal((await start()).status, 409, "accept it first");
    await call("admin/offers/[offerId]", "PATCH", { as: w.a.owner, params: { offerId }, body: { status: "Accepted" } });
    const [one, two] = await Promise.all([start(), start()]);
    assert.deepEqual([one.status, two.status].sort(), [200, 201], "pressed twice");
    assert.equal(await prisma.propertyLease.count({ where: { roomId: r.id } }), 1);
    assert.equal((await room(r.id)).isAvailable, false);
    assert.equal(await listed(w.a.co.id, p.id), false, "off the website");
    assert.equal(await prisma.propertyDeposit.count({ where: { leaseId: one.data.lease.id } }), 0, "a deposit agreed is not a deposit received");
    const me = await portal(w.a, user);
    assert.equal(me.tenancies.length, 1);
    assert.equal(me.tenancies[0].lease.leaseNumber, one.data.lease.leaseNumber);
    assert.equal(await prisma.consumer.count({ where: { userId: user.id } }), 1, "the same customer, not a second one");
  },
  "D2 a unit has one tenant at a time": async (w) => {
    const { room: r } = await unit(w.a);
    const make = async () => {
      const { consumer } = await customer(w.a.co.id);
      const member = await prisma.hostelMember.create({ data: { companyId: w.a.co.id, consumerId: consumer.id, memberId: "M" + tag + ++seq } });
      return () => call("admin/property/leases", "POST", { as: w.a.owner, body: { roomId: r.id, hostelMemberId: member.id, ...YEAR, rentAmount: 40_000 } });
    };
    const [first, second] = [await make(), await make()];
    const both = await Promise.all([first(), second()]);
    assert.deepEqual(both.map((b) => b.status).sort(), [201, 409]);
    assert.equal(await prisma.hostelAllocation.count({ where: { roomId: r.id, status: "ACTIVE" } }), 1);
  },
  "D3 deposits, renewal and the end of a lease": async (w) => {
    const t = await tenancy(w.a);
    const deposit = (amount: number) => call("admin/property/deposits", "POST", { as: w.a.owner, body: { leaseId: t.lease.id, amount } });
    assert.equal((await deposit(40_000)).status, 201);
    assert.equal((await deposit(1)).status, 409, "no more than was agreed");
    const renewed = await call("admin/property/leases/[id]", "POST", { as: w.a.owner, params: { id: t.lease.id }, body: {} });
    assert.equal(renewed.status, 201, JSON.stringify(renewed.json));
    assert.equal((await prisma.propertyDeposit.findFirstOrThrow({ where: { hostelMemberId: t.lease.hostelMemberId } })).leaseId, renewed.data.id, "the deposit follows the tenant");
    const allocation = await prisma.hostelAllocation.findFirstOrThrow({ where: { roomId: t.room.id, status: "ACTIVE" } });
    assert.equal((await call("admin/property/checkout", "PATCH", { as: w.a.owner, body: { allocationId: allocation.id } })).status, 409, "rent would go on being billed");
    assert.equal((await act(w.a, t.user, { action: "SUBMIT_NOTICE_TO_VACATE", leaseId: renewed.data.id, moveOutDate: nextDay(40) })).status, 200);
    assert.equal((await call("admin/property/leases/[id]", "PATCH", { as: w.a.owner, params: { id: renewed.data.id }, body: { status: "TERMINATED" } })).status, 200);
    assert.equal((await room(t.room.id)).isAvailable, true);
    assert.equal(await listed(w.a.co.id, t.listingId), true, "advertised again");
    assert.equal(await prisma.hostelAllocation.count({ where: { roomId: t.room.id, status: "ACTIVE" } }), 0);
  },
  "D4 a transfer moves the lease and both units": async (w) => {
    const t = await tenancy(w.a);
    const { room: target } = await unit(w.a);
    const allocation = await prisma.hostelAllocation.findFirstOrThrow({ where: { roomId: t.room.id, status: "ACTIVE" } });
    assert.equal((await call("admin/property/transfer", "PATCH", { as: w.a.owner, body: { allocationId: allocation.id, targetRoomId: target.id } })).status, 200);
    assert.deepEqual([(await room(t.room.id)).isAvailable, (await room(target.id)).isAvailable], [true, false]);
    assert.equal((await prisma.propertyLease.findUniqueOrThrow({ where: { id: t.lease.id } })).roomId, target.id);
  },

  "D5 the unit assignments screen and the resident search show real people": async (w) => {
    const t = await tenancy(w.a);
    const { room: free } = await unit(w.a);
    const { user, consumer } = await customer(w.a.co.id);
    const screen = async () => (await call("admin/property/room-assignments", "GET", { as: w.a.owner })).data;
    const find = (rooms: any[], id: string) => rooms.find((r) => r.id === id);
    let seen = await screen();
    assert.equal(find(seen.rooms, t.room.id).residents[0].name, t.user.name);
    assert.ok(seen.unassigned.some((p: any) => p.id === consumer.id && p.name === user.name), "a customer without a unit is waiting");
    assert.equal(seen.unassigned.some((p: any) => p.name === t.user.name), false, "a housed tenant is not");
    assert.equal((await call("admin/property/allocate", "POST", { as: w.a.owner, body: { roomId: free.id, consumerId: consumer.id } })).status, 201);
    seen = await screen();
    assert.deepEqual([find(seen.rooms, free.id).occupancy, seen.unassigned.some((p: any) => p.id === consumer.id)], [1, false], "the screen follows at once");
    const search = await call("admin/property/residents/search-profiles", "GET", { as: w.a.owner, query: { type: "CONSUMER", q: user.email } });
    assert.equal(search.status, 200, JSON.stringify(search.json));
    assert.equal(search.data[0]?.name, user.name);
  },
  "D6 links in messages open on the store's own address": async (w) => {
    const { propertyPageUrl } = require("../lib/properties/links");
    assert.equal(propertyPageUrl(w.a.co, "checkout?feeId=1"), `https://${w.a.co.slug}.salesmanpro.store/propertymanagement/checkout?feeId=1`);
    assert.equal(propertyPageUrl({ ...w.a.co, domain: "homes.example.com" }, "profile"), "https://homes.example.com/propertymanagement/profile");
  },

  // --- E. Rent ---
  "E1 rent is paid only when the gateway confirms, once, for its own invoice": async (w) => {
    const t = await tenancy(w.a, w.b.co.id);
    const bill = await invoice(w.a, t.lease);
    const other = await tenancy(w.a);
    const otherBill = await invoice(w.a, other.lease);
    assert.equal((await call("site/[slug]/me/property-checkout", "GET", { as: other.user, params: { slug: w.a.co.slug }, query: { feeId: bill.id } })).status, 404, "another tenant's invoice");
    const started = await pay(w.a, t.user, "POST", { kind: "RENT_INVOICE", targetId: bill.id, provider: "PAYSTACK" });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    const { reference } = started.data;
    assert.equal((await fee(bill.id)).amountPaid, 0, "starting is not paying");
    assert.equal((await pay(w.a, t.user, "PATCH", { kind: "RENT_INVOICE", targetId: bill.id, reference })).status, 402);
    gateway.paid.set(reference, { status: "success", reference, amount: 4_000_000, currency: "KES", id: 77 });
    const checks = await Promise.all([1, 2, 3].map(() => pay(w.a, t.user, "PATCH", { kind: "RENT_INVOICE", targetId: bill.id, reference })));
    assert.deepEqual(checks.map((c) => c.status), [200, 200, 200]);
    assert.equal((await settlePropertyPayment({ reference, paid: true, amount: 40_000, currency: "KES" })).repeated, true);
    const paid = await fee(bill.id);
    assert.deepEqual([paid.status, paid.amountPaid], ["PAID", 40_000]);
    assert.equal((await prisma.hostelMember.findUniqueOrThrow({ where: { id: paid.hostelMemberId } })).accountBalance, 0);
    assert.equal((await pay(w.a, other.user, "PATCH", { kind: "RENT_INVOICE", targetId: otherBill.id, reference })).status, 404, "one payment cannot pay another invoice");
    assert.equal((await fee(otherBill.id)).amountPaid, 0);
    const balance = await prisma.storeSettlementBalance.findUniqueOrThrow({ where: { companyId: w.a.co.id } });
    assert.ok(balance.lifetimeEarnings >= 38_000, "money the platform collected is owed to the business");
    await until(() => notices.find((n) => n.resourceId === bill.id && n.eventType === "PAYMENT_COMPLETED"), "the office is told");
    const seen = (await portal(w.a, t.user)).invoices[0];
    assert.equal(seen.status, "PAID");
    assert.equal(seen.payments[0].amount, 40_000);
  },
  "E2 an M-Pesa callback settles rent when nobody is watching": async (w) => {
    const t = await tenancy(w.a);
    const bill = await invoice(w.a, t.lease);
    const started = await pay(w.a, t.user, "POST", { kind: "RENT_INVOICE", targetId: bill.id, provider: "MPESA", phoneNumber: "0712345678" });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    const again = await pay(w.a, t.user, "POST", { kind: "RENT_INVOICE", targetId: bill.id, provider: "MPESA", phoneNumber: "0712345678" });
    assert.equal(again.data.checkoutRequestId, started.data.checkoutRequestId, "no second prompt while one is on the phone");
    await prisma.mpesaPrompt.create({ data: { checkoutRequestId: started.data.checkoutRequestId, shortcode: "600000", amount: 40_000, settledAt: null } as any });
    Object.assign(require("../lib/payments/mpesa"), { queryMpesaStkStatus: async () => ({ status: "PAID", resultCode: "0" }) });
    Object.assign(require("../lib/payments/resolver"), { getPlatformMpesaCredentials: () => ({ shortcode: "600000", consumerKey: "k", consumerSecret: "s", passkey: "p", baseUrl: "x" }) });
    const { processMpesaCallback } = require("../lib/whatsapp/payments/mpesaCallbackHandler");
    const done = await processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: started.data.checkoutRequestId, CallbackMetadata: { Item: [{ Name: "MpesaReceiptNumber", Value: "QX1" }] } } } }, { attempts: 1 });
    assert.equal(done.success, true, JSON.stringify(done));
    assert.equal((await fee(bill.id)).status, "PAID");
  },
  "E3 staff record what they received, and paid is never just typed": async (w) => {
    const t = await tenancy(w.a);
    const bill = await invoice(w.a, t.lease);
    const cash = (amount: number, reference?: string) => call("admin/property/fees/[id]/pay", "POST", { as: w.a.owner, params: { id: bill.id }, body: { amount, reference } });
    assert.equal((await cash(10_000, "RCT-1")).status, 200);
    assert.equal((await cash(10_000, "RCT-1")).status, 409, "the same receipt twice");
    await call("admin/property/fees/[id]", "PATCH", { as: w.a.owner, params: { id: bill.id }, body: { status: "PAID" } });
    assert.notEqual((await fee(bill.id)).status, "PAID");
    const both = await Promise.all([cash(20_000), cash(20_000)]);
    assert.deepEqual(both.map((b) => b.status), [200, 200]);
    const after = await fee(bill.id);
    assert.deepEqual([after.status, after.amountPaid], ["PAID", 40_000]);
    assert.equal((await prisma.hostelMember.findUniqueOrThrow({ where: { id: after.hostelMemberId } })).accountBalance, 10_000, "the rest is kept as credit");
    assert.equal((await call("admin/property/fees/[id]", "DELETE", { as: w.a.owner, params: { id: bill.id } })).status, 409);
    const { getPropertyManagementDashboardData } = require("../lib/multi-vertical-dashboard-service");
    const board = await getPropertyManagementDashboardData(w.a.co.id);
    assert.ok(board.metrics.rentCollectedThisMonth >= 40_000);
    assert.ok(board.recentTenants.length > 0, "tenants load");
  },
  "E4 billing runs once a period, through a renewal, and reminds without nagging": async (w) => {
    const { runPropertyRentAutomationSweep, billsOn } = require("../lib/properties/rentAutomationWorker");
    const t = await tenancy(w.b);
    await prisma.propertyLease.update({ where: { id: t.lease.id }, data: { startDate: new Date(2030, 0, 1), endDate: new Date(2030, 11, 31), dueDay: 5, gracePeriodDays: 5 } });
    const invoices = () => prisma.hostelFee.findMany({ where: { companyId: w.b.co.id, roomId: t.room.id } });
    await runPropertyRentAutomationSweep(new Date(2030, 2, 4, 9));
    await runPropertyRentAutomationSweep(new Date(2030, 2, 4, 10));
    assert.equal((await invoices()).length, 1);
    const id = (await invoices())[0].id;
    await runPropertyRentAutomationSweep(new Date(2030, 2, 8, 9));
    assert.equal((await fee(id)).status, "PENDING", "still within the days of grace");
    const count = () => mail.filter((m) => JSON.stringify(m).includes((t.lease as any).leaseNumber) && /overdue/i.test(JSON.stringify(m))).length;
    await runPropertyRentAutomationSweep(new Date(2030, 2, 12, 9));
    assert.equal((await fee(id)).status, "OVERDUE");
    const first = count();
    await runPropertyRentAutomationSweep(new Date(2030, 2, 13, 9));
    assert.equal(count(), first, "not again the next day");
    await runPropertyRentAutomationSweep(new Date(2030, 2, 20, 9));
    assert.equal(count(), first + 1, "again a week later");
    const end = new Date(2030, 5, 15);
    assert.equal(billsOn({ status: "RENEWED", startDate: new Date(2029, 5, 15), endDate: end }, new Date(2030, 5, 5)), true);
    assert.equal(billsOn({ status: "ACTIVE", startDate: end, endDate: new Date(2031, 5, 15), previousLeaseId: "x" }, new Date(2030, 5, 5)), false);
  },
  "E5 a short stay: nightly only, confirmed by payment, dates never sold twice": async (w) => {
    const home = (extra: any) => prisma.marketplaceListings.create({ data: { companyId: w.a.co.id, name: "Stay " + ++seq, category: "Property", subCategory: {}, finalPrice: 5_000, sellingPrice: 5_000, buyingPrice: 0, status: "ACTIVE", type: "For Rent", listingTransactionType: "RENT", ...extra } as any });
    const dates = { checkIn: nextDay(30).slice(0, 10), checkOut: nextDay(32).slice(0, 10) };
    const book = (id: string, as?: any) => call("properties/[id]/book", "POST", { as, params: { id }, body: { ...dates, guestName: "Guest", guestEmail: "g" + ++seq + "-" + tag + "@example.test", guestPhone: "0712345678" } });
    assert.equal((await book((await home({ duration: "month" })).id)).status, 409, "a monthly rent is never multiplied by nights");
    const p = await home({ duration: "night" });
    const { user } = await customer(w.b.co.id);
    const held = await book(p.id, user);
    assert.equal(held.status, 201, JSON.stringify(held.json));
    assert.equal(held.json.pricing.currency, "KES");
    assert.equal((await book(p.id)).status, 409);
    const id = held.json.booking.id;
    const started = await pay(w.a, null, "POST", { kind: "BOOKING", targetId: id, provider: "PAYSTACK", email: "g@example.test" });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    // The half hour runs out, someone else takes the dates and pays, and only then does the first payment arrive.
    await prisma.booking.update({ where: { id }, data: { createdAt: new Date(Date.now() - 3_600_000) } });
    const second = await book(p.id);
    assert.equal(second.status, 201);
    const total = held.json.booking.totalPrice;
    const next = await pay(w.a, null, "POST", { kind: "BOOKING", targetId: second.json.booking.id, provider: "PAYSTACK", email: "h@example.test" });
    await settlePropertyPayment({ reference: next.data.reference, paid: true, amount: total, currency: "KES" });
    await settlePropertyPayment({ reference: started.data.reference, paid: true, amount: total, currency: "KES" });
    const rows = await Promise.all([id, second.json.booking.id].map((x) => prisma.booking.findUniqueOrThrow({ where: { id: x } })));
    assert.deepEqual(rows.map((b) => b.status), ["PENDING", "CONFIRMED"]);
    assert.equal(rows[0].amountPaid, total, "the late money is kept on record");
    await until(() => notices.find((n) => n.resourceId === id && n.severity === "CRITICAL"), "the office is asked to step in");
    assert.equal((await portal(w.a, user)).bookings.length, 1);
  },

  // --- F. Repairs ---
  "F1 a repair goes from the tenant to the worker and back": async (w) => {
    const t = await tenancy(w.a, w.b.co.id);
    const report = () => act(w.a, t.user, { action: "SUBMIT_MAINTENANCE_REQUEST", category: "PLUMBING", priority: "NORMAL", description: "Leaking tap" });
    const filed = await report();
    assert.equal(filed.status, 201, JSON.stringify(filed.json));
    assert.equal((await report()).data.id, filed.data.id, "pressed twice");
    const id = filed.data.id;
    await until(() => notices.find((n) => n.resourceId === id), "the office is told");
    const list = async (as: any) => (await call("admin/property/maintenance", "GET", { as })).data;
    assert.ok((await list(w.a.owner)).some((x: any) => x.dbId === id && x.issue === "Leaking tap" && x.reportedBy.name === t.user.name));
    assert.equal((await list(w.a.agentUser)).some((x: any) => x.dbId === id), false, "not theirs yet");
    const change = (as: any, body: any) => call("admin/property/maintenance/[id]", "PATCH", { as, params: { id }, body });
    assert.equal((await change(w.a.agentUser, { status: "COMPLETED" })).status, 404);
    assert.equal((await change(w.a.owner, { assignedToId: w.b.agentUser.id })).status, 404, "another company's staff");
    assert.equal((await change(w.a.owner, { assignedToId: w.a.agentUser.id })).status, 200);
    await until(() => notices.find((n) => n.resourceId === id && n.recipientPolicy.userIds?.includes(w.a.agentUser.id)), "the worker is told");
    assert.equal((await list(w.a.agentUser)).length >= 1, true);
    assert.equal((await change(w.a.agentUser, { priority: "LOW" })).status, 403);
    const before = mail.length;
    assert.equal((await change(w.a.agentUser, { status: "IN_PROGRESS" })).status, 200);
    assert.equal((await change(w.a.agentUser, { status: "COMPLETED", notes: "New washer" })).status, 200);
    await until(() => mail.slice(before).some((m) => JSON.stringify(m).includes("completed")), "the tenant is told");
    const mine = (await portal(w.a, t.user)).maintenanceRequests[0];
    assert.equal(mine.status, "COMPLETED");
    assert.ok(mine.resolvedDate);
  },

  // --- G. Access ---
  "G1 nobody reaches another company's property records": async (w) => {
    const t = await tenancy(w.a);
    const bill = await invoice(w.a, t.lease);
    const as = w.b.owner;
    const attempts: [string, string, any][] = [
      ["admin/property/rooms/[id]", "PATCH", { params: { id: t.room.id }, body: { rentPerMonth: 1 } }],
      ["admin/property/leases/[id]", "GET", { params: { id: t.lease.id } }],
      ["admin/property/leases/[id]", "PATCH", { params: { id: t.lease.id }, body: { status: "TERMINATED" } }],
      ["admin/property/fees/[id]/pay", "POST", { params: { id: bill.id }, body: { amount: 1 } }],
      ["admin/property/fees/[id]", "DELETE", { params: { id: bill.id } }],
      ["admin/property/deposits", "POST", { body: { leaseId: t.lease.id, amount: 1 } }],
      ["admin/offers/[offerId]/tenancy", "GET", { params: { offerId: t.offerId } }],
      ["admin/offers/[offerId]/request-info", "POST", { params: { offerId: t.offerId }, body: { message: "send it" } }],
      ["admin/properties/sync-vacant-unit", "POST", { body: { roomId: t.room.id } }],
    ];
    for (const [route, method, opts] of attempts) {
      const res = await call(route, method, { as, ...opts });
      assert.ok([403, 404].includes(res.status), route + " " + method + " gave " + res.status);
    }
    const { consumer } = await customer();
    assert.equal((await call("admin/property/allocate", "POST", { as, body: { roomId: (await unit(w.b)).room.id, consumerId: consumer.id } })).status, 404, "a stranger to this business");
    const found = await call("admin/property/allocate", "GET", { as: w.a.owner, query: { q: "CONSUMER" } });
    assert.equal(found.status, 200, JSON.stringify(found.json));
    assert.equal(found.data.some((c: any) => c.id === consumer.id), false);
    assert.equal((await call("admin/property/room-assignments", "GET", { as: w.a.owner })).status, 200);
    assert.equal((await portal(w.b, t.user)).tenancies.length, 0, "a tenancy shows only on its own business's site");
  },
  "F2 site staff are linked to a team member by email, and to nobody else": async (w) => {
    const add = (email: string, extra: any = {}) => call("admin/property/staff/onboard", "POST", { as: w.a.owner, body: { name: "Gate", role: "SECURITY", phoneNumber: "0712000222", staffId: "G-" + tag + ++seq, shiftLabel: "Day", email, ...extra } });
    const linked = await add(w.a.agentUser.email);
    assert.equal(linked.status, 201, JSON.stringify(linked.json));
    assert.equal(linked.data.userId, w.a.agentUser.id);
    assert.equal((await add(w.b.agentUser.email)).status, 404, "someone from another business");
    assert.equal((await add("")).status, 201, "an email is optional");
    assert.equal((await add("", { role: "KING" })).status, 400);
  },
  "G2 staff without finance access see operations, not money": async (w) => {
    const t = await tenancy(w.a);
    const bill = await invoice(w.a, t.lease);
    const as = w.a.agentUser;
    for (const route of ["admin/property/fees", "admin/property/leases", "admin/property/deposits", "admin/property/expenses", "admin/property/owners", "admin/property/analytics"]) {
      assert.equal((await call(route, "GET", { as })).status, 403, route);
    }
    assert.equal((await call("admin/property/fees/[id]/pay", "POST", { as, params: { id: bill.id }, body: { amount: 1 } })).status, 403);
    assert.equal((await call("admin/properties", "GET", { as })).status, 200);
    const { getPropertyManagementDashboardData } = require("../lib/multi-vertical-dashboard-service");
    const { resolveAuthorizationContext } = require("../lib/rbac");
    const board = await getPropertyManagementDashboardData(w.a.co.id, await resolveAuthorizationContext(as, w.a.co.id));
    assert.equal(board.hideMoney, true);
    assert.equal(JSON.stringify(board).includes(bill.invoiceNumber), false);
    for (const route of ["admin/property/fees", "admin/property/leases"]) assert.equal((await call(route, "GET")).status, 401, "signed out: " + route);
    assert.equal((await call("admin/property/fees", "GET", { as: t.user })).status, 403, "a tenant");
  },
};

async function main() {
  const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
  const report2 = report;
  // A new database creates collections on first use, which is too slow inside a transaction.
  await Promise.all(["Booking", "Client", "Consumer", "User", "HostelFee", "HostelMember", "HostelAllocation", "HostelRoom", "PropertyLease", "PropertyDeposit", "OfferContract", "marketplaceListings", "StoreSettlementBalance", "TransactionLedger", "MpesaPrompt", "MediaAsset"].map((name) => (prisma as any).$runCommandRaw({ create: name }).catch(() => {})));
  // Compile what the handlers load on demand now, so it does not count against their time limit.
  for (const path of ["admin/properties", "admin/properties/sync-vacant-unit", "admin/property/rooms", "admin/property/rooms/[id]", "admin/property/allocate", "admin/property/leases", "admin/property/leases/[id]", "admin/property/maintenance", "admin/property/maintenance/[id]", "admin/offers", "admin/offers/[offerId]", "admin/offers/[offerId]/tenancy", "admin/inquiries", "admin/showings", "site/[slug]/me/property-checkout", "site/[slug]/me/properties-dashboard", "site/[slug]/me/tenancy-actions"]) load(path);
  for (const path of ["services/bookingNotifier", "whatsapp/outbound", "whatsapp/normalizePhone", "auth/authorization", "multi-vertical-dashboard-service", "whatsapp/payments/mpesaCallbackHandler"]) require("../lib/" + path);
  await call("admin/properties", "GET");
  for (const path of ["admin/inquiries", "admin/showings", "admin/offers"]) await call(path, "POST", { body: { companyId: "none", propertyId: "x", clientName: "x", clientEmail: "x@example.test", message: "x", dateTime: nextDay(1), offerAmount: 1 } });
  const [a, b] = await Promise.all([company("Alpha"), company("Beta")]);
  let failed = 0;
  let ran = 0;
  for (const [name, test] of Object.entries(tests)) {
    if (only && !only.test(name)) continue;
    ran++;
    try {
      await test({ a, b });
      report2("PASS  " + name);
    } catch (error: any) {
      failed++;
      report2("FAIL  " + name + "\n      " + String((process.env.STACK && error?.stack) || error?.message || error).replace(/\x1b\[\d+m/g, "").split("\n").filter((l) => l.trim()).slice(0, process.env.STACK ? 14 : 5).join(" | ").slice(0, 1400));
    }
  }
  report2(ran - failed + " of " + ran + " passed");
  await (prisma as any).$disconnect();
  process.exit(failed ? 1 : 0);
}
main();
