/**
 * tests/unset-filters.test.ts
 *
 * MongoDB stores no field at all when an optional value was never set, and Prisma's `{ field: null }` skips
 * those records. Every filter that means "has no value" must also ask for `{ isSet: false }`.
 * Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/unset_test?replicaSet=rs0" npm run test:unset-filters
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
// Outside a running Next.js server this has no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import prisma from "../server/db/prismadb";
import { isUnset } from "../lib/isUnset";
import { enrichListingsWithBenefits } from "../lib/benefits/listingEnrichment";
import { attachReservationToOrder } from "../lib/benefits/reservationService";
import { resolveUserCompanies } from "../lib/auth/appCompanyResolver";
import { CampaignSafetyService } from "../lib/crm/campaignSafetyService";
import { EmailUsageEngine } from "../lib/email/usage/emailUsageEngine";
import { getGhubaFeed } from "../lib/ghuba-feed-service";
import { getStoreMediaLibrary } from "../lib/media/centralMediaService";
import { getCategoriesWithCounts, getTickets } from "../lib/support/supportService";
import * as opportunitiesApi from "../app/api/benefits/opportunities/route";
import * as storeMediaApi from "../app/api/site/[slug]/media/route";
import * as jobCardsApi from "../app/api/services/jobcards/route";

/** Every model and field the code filters on with "has no value". */
const FILTERED: Record<string, string[]> = {
  AIAgent: ["companyId"],
  AIAgentMemory: ["companyId", "expiresAt"],
  AccessCredential: ["revokedAt"],
  AccessPolicyGrant: ["validTo"],
  ActivityAssignment: ["studentId"],
  AdWallet: ["companyId"],
  AssignmentSubmission: ["grade"],
  BenefitProgramme: ["expiresAt"],
  BenefitReservation: ["orderId"],
  Blog: ["coverImage", "expiresAt"],
  Booking: ["educatorId"],
  Company: ["deletedAt", "showOnGhuba"],
  Content: ["publishDate"],
  CourseAssignment: ["classroomId"],
  CourseCertificate: ["revokedAt"],
  CustomerOrder: ["deletedAt", "deliveryId"],
  Delivery: ["riderId", "driverProfileId"],
  EmailCreditPackage: ["targetCompanyId"],
  FeeItem: ["academicYear", "term"],
  FitnessEntitlement: ["validUntil"],
  FitnessMembership: ["gracePeriodEndsAt"],
  Invoice: ["orderId"],
  Lead: ["archivedAt"],
  marketplaceListings: ["fulfillmentStatus", "productId", "make", "duration", "type"],
  MediaAsset: ["deletedAt", "companyId"],
  ProductCategory: ["companyId"],
  ServiceJobCard: ["assignedStaffId"],
  StaffProfile: ["suspendedAt"],
  Student: ["parentId", "currentClass"],
  SupportCategory: ["storeId"],
  SupportTicket: ["slaPausedAt", "slaBreachedAt", "assignedToId"],
  User: ["deletedAt"],
};

const id = () => randomBytes(12).toString("hex");
const oid = (value: string) => ({ $oid: value });
const now = () => ({ $date: new Date().toISOString() });
const insert = async (model: string, doc: Record<string, any>) => {
  const _id = doc._id || id();
  const r: any = await prisma.$runCommandRaw({ insert: model, documents: [{ createdAt: now(), updatedAt: now(), ...doc, _id: oid(_id) }] });
  assert.equal(r.n, 1, JSON.stringify(r));
  return _id as string;
};

async function makeStore(extra: Record<string, any> = {}) {
  const store = id();
  const user = await insert("User", { name: "Owner", email: `${id()}@example.com`, role: "ADMIN", isActive: true, authVersion: 1, companyId: oid(store) });
  await insert("Company", { _id: store, name: "Store", slug: `s${store}`, category: "services", contactEmail: "s@example.com", userId: oid(user), ...extra });
  return { store, user, slug: `s${store}` };
}
const tokenFor = (user: string, role: string, companyId: string) =>
  encode({ token: { id: user, sub: user, name: role, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
async function call(handler: any, method: string, opts: { token?: string; body?: any; query?: Record<string, string>; params?: any } = {}) {
  const req = new NextRequest(`http://localhost/api/test${opts.query ? `?${new URLSearchParams(opts.query)}` : ""}`, {
    method,
    ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
    headers: { "Content-Type": "application/json", "x-forwarded-for": id(), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
  });
  const res = await handler(req as any, { params: Promise.resolve(opts.params || {}) } as any);
  return { status: res.status, json: await res.json() };
}

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

test("every filtered field: null alone misses a record that never had the value, isUnset finds it", async () => {
  await Promise.all(Object.entries(FILTERED).map(async ([modelName, fields]) => {
    const model = Prisma.dmmf.datamodel.models.find((m) => m.name === modelName);
    assert.ok(model, modelName);
    const collection = model.dbName || modelName;
    const delegate = (prisma as any)[modelName[0].toLowerCase() + modelName.slice(1)];
    for (const name of fields) {
      const field = model.fields.find((f) => f.name === name)!;
      assert.ok(field && !field.isRequired && !field.isList, `${modelName}.${name} must be an optional single value`);
      const isId = field.type === "String" && ((field as any).nativeType?.[0] === "ObjectId" || /Id$/.test(name));
      const value = isId ? oid(id()) : field.type === "DateTime" ? now() : field.type === "String" ? "x" : field.type === "Boolean" ? true : 1;
      // Unique keys on other fields need a value, or the second record collides.
      const keys = () => Object.fromEntries(model.fields.filter((f) => f.isUnique && !f.isId && f.name !== name).map((f) => [f.name, f.type === "String" ? id() : Math.random()]));
      const [unset, nulled, set] = [await insert(collection, keys()), await insert(collection, { ...keys(), [name]: null }), await insert(collection, { ...keys(), [name]: value })];
      const found = async (where: any) =>
        (await delegate.findMany({ where: { id: { in: [unset, nulled, set] }, AND: where }, select: { id: true }, orderBy: { id: "asc" } })).map((r: any) => r.id).sort();
      assert.deepEqual(await found({ [name]: null }), [nulled], `${modelName}.${name}: null alone`);
      assert.deepEqual(await found(isUnset(name)), [unset, nulled].sort(), `${modelName}.${name}: isUnset`);
      await prisma.$runCommandRaw({ delete: collection, deletes: [unset, nulled, set].map((_id) => ({ q: { _id: oid(_id) }, limit: 1 })) });
    }
  }));
});

test("benefits: a programme with no end date is listed and badged, an expired one is not", async () => {
  const { store } = await makeStore();
  const base = { companyId: oid(store), description: "d", isPublicDirectory: true, status: "ACTIVE", category: "GENERAL", benefitType: "PROMOTION", mechanism: "PERCENTAGE_DISCOUNT", fundingMode: "SELLER_DISCOUNT", resourceScope: "ALL", discountPercentage: 10, priority: 1, eligibleStoreIds: [], eligibleListingIds: [], eligibleCategoryIds: [] };
  const live = await insert("BenefitProgramme", { ...base, slug: id(), name: "Open ended" });
  await insert("BenefitProgramme", { ...base, slug: id(), name: "Expired", expiresAt: { $date: "2020-01-01T00:00:00Z" } });
  const r = await call(opportunitiesApi.GET, "GET", { query: { companyId: store } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.match(JSON.stringify(r.json), /Open ended/);
  assert.doesNotMatch(JSON.stringify(r.json), /"Expired"/);
  const [listing]: any[] = await enrichListingsWithBenefits([{ id: id(), companyId: store, itemType: "PRODUCT" }]);
  assert.equal(listing.activeProgrammeId, live);
});

test("benefits: a reservation is linked to its order", async () => {
  const [reservation, order] = [await insert("BenefitReservation", { idempotencyKey: id() }), id()];
  await attachReservationToOrder(reservation, order);
  const raw: any = await prisma.$runCommandRaw({ find: "BenefitReservation", filter: { _id: oid(reservation) } });
  assert.equal(raw.cursor.firstBatch[0].orderId?.$oid ?? raw.cursor.firstBatch[0].orderId, order);
});

test("media: published content with no publish date is on the website, future content is not", async () => {
  const { store, slug } = await makeStore();
  const base = { companyId: oid(store), type: "ARTICLE", status: "Published", published: true };
  await insert("Content", { ...base, title: "No date" });
  await insert("Content", { ...base, title: "Next year", publishDate: { $date: "2099-01-01T00:00:00Z" } });
  const r = await call(storeMediaApi.GET, "GET", { query: { type: "CONTENT" }, params: { slug } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.match(JSON.stringify(r.json), /No date/);
  assert.doesNotMatch(JSON.stringify(r.json), /Next year/);
});

test("media library: files show, deleted ones do not", async () => {
  const { store } = await makeStore();
  const base = { companyId: oid(store), type: "IMAGE", status: "READY", url: "https://example.com/a.jpg", originalName: "a.jpg", mimeType: "image/jpeg", size: 1 };
  const live = await insert("MediaAsset", { ...base, storageKey: id() });
  await insert("MediaAsset", { ...base, storageKey: id(), deletedAt: now() });
  assert.deepEqual((await getStoreMediaLibrary({ companyId: store })).items.map((x: any) => x.id), [live]);
});

test("an owner sees their companies, but not a deleted one", async () => {
  const live = await makeStore();
  await insert("Company", { name: "Gone", slug: id(), category: "services", contactEmail: "s@example.com", userId: oid(live.user), deletedAt: now() });
  const second = await insert("Company", { name: "Second", slug: id(), category: "services", contactEmail: "s@example.com", userId: oid(live.user) });
  assert.deepEqual((await resolveUserCompanies(live.user)).companies.map((c) => c.id).sort(), [live.store, second].sort());
});

test("job cards: unassigned cards are listed, and own-records staff still see only their own", async () => {
  const { store, user } = await makeStore();
  const customer = await insert("Consumer", { name: "Customer", companyId: oid(store) });
  const card = await insert("ServiceJobCard", { companyId: oid(store), consumerId: oid(customer), jobNumber: id(), customerName: "Customer", customerPhone: "0712345678", stage: "INTAKE", vertical: "GENERAL_SERVICE" });
  const query = { companyId: store, unassignedOnly: "true" };
  const owner = await call(jobCardsApi.GET, "GET", { token: await tokenFor(user, "ADMIN", store), query });
  assert.equal(owner.status, 200, JSON.stringify(owner.json));
  assert.match(JSON.stringify(owner.json), new RegExp(card));

  const techUser = await insert("User", { name: "Tech", email: `${id()}@example.com`, role: "STAFF", isActive: true, authVersion: 1, companyId: oid(store) });
  const role = await prisma.role.create({ data: { name: id(), companyId: store, permissions: ["services.view", "services.manage"] } as any });
  await prisma.staffProfile.create({ data: { userId: techUser, companyId: store, jobTitle: "Tech", department: "Service", roleId: role.id, accessScope: "OWN_RECORDS" } as any });
  const tech = await call(jobCardsApi.GET, "GET", { token: await tokenFor(techUser, "STAFF", store), query });
  assert.equal(tech.status, 200, JSON.stringify(tech.json));
  assert.doesNotMatch(JSON.stringify(tech.json), new RegExp(card));
});

test("email credits: the default packages are on sale", async () => {
  assert.ok((await EmailUsageEngine.getAvailablePackages(id())).length > 0);
});

test("support: the default help categories show, and unassigned tickets can be searched", async () => {
  assert.ok((await getCategoriesWithCounts()).length > 0);
  await insert("SupportTicket", { ticketNumber: id(), subject: "Printer offline", description: "d", customerName: "A", customerEmail: "a@example.com", status: "OPEN", priority: "MEDIUM" });
  const r: any = await getTickets({ assignedToId: "UNASSIGNED", search: "Printer" } as any);
  assert.match(JSON.stringify(r), /Printer offline/);
});

test("Ghuba feed: the product and property tabs each return their own listings", async () => {
  const { store } = await makeStore({ showOnGhuba: true });
  await prisma.marketplaceListings.create({
    data: { companyId: store, name: "Kettle", itemType: "PRODUCT", subCategory: {}, sellingPrice: 10, finalPrice: 10, quantity: 5, status: "ACTIVE", isAvailable: true, showOnGhuba: true } as any,
  });
  await prisma.marketplaceListings.create({
    data: { companyId: store, name: "Two bedroom flat", itemType: "PRODUCT", subCategory: {}, sellingPrice: 10, finalPrice: 10, quantity: 1, status: "ACTIVE", isAvailable: true, showOnGhuba: true, bedrooms: [{ beds: 2 }] } as any,
  });
  const [shop, property] = [JSON.stringify(await getGhubaFeed({ type: "ECOMMERCE", limit: 25 })), JSON.stringify(await getGhubaFeed({ type: "PROPERTY", limit: 25 }))];
  assert.match(shop, /Kettle/);
  assert.doesNotMatch(shop, /Two bedroom flat/);
  assert.match(property, /Two bedroom flat/);
});

test("campaigns: the safety check runs", async () => {
  const { store } = await makeStore();
  const campaign = await insert("OutreachCampaign", { companyId: oid(store), name: "C", contentBody: "Hello", channel: "EMAIL", status: "DRAFT", crmScope: "STORE" });
  assert.ok(await CampaignSafetyService.runPreflightCheck(campaign, store));
});

(async () => {
  await prisma.$runCommandRaw({ dropDatabase: 1 });
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`PASS  ${name}`);
    } catch (error: any) {
      failed++;
      console.log(`FAIL  ${name}\n      ${String(error?.message || error).trim().slice(0, 600)}`);
    }
  }
  console.log(`\n${tests.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
