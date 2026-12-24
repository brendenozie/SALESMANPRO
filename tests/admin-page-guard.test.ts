/**
 * tests/admin-page-guard.test.ts
 *
 * Who may open an admin page, and that a page checks before it loads. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27099/guard_test?replicaSet=rs0" npm run test:admin-pages
 *
 * `npm run check:admin-pages` checks the code of every page and needs no database.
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
import path from "node:path";
import { randomBytes } from "crypto";
import * as nextAuth from "next-auth/next";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";

/** Replaces a module that only works inside a running Next.js server. */
function pretend(name: string, exports: any) {
  const file = require.resolve(name);
  require.cache[file] = { id: file, filename: file, loaded: true, exports, children: [], paths: [] } as any;
}
let address = "";
pretend("next/cache", { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} });
pretend("next/headers", { headers: async () => new Headers(address ? { "x-route-pathname": address } : {}), cookies: async () => ({ toString: () => "", get: () => undefined }) });
pretend("server-only", {});

import React from "react";
(globalThis as any).React = React;
import prisma from "../server/db/prismadb";
import { requireAdminPage } from "../lib/rbac/adminPageGuard";
import DonorsPage from "../app/admin/[slug]/donors/page";
import CompaniesPage from "../app/admin/[slug]/companies-full-site/page";
import MarketplacePaymentsPage from "../app/admin/[slug]/marketplace-gh/payments/page";
import CapacityPage from "../app/admin/[slug]/marketplace-gh/capacity/page";
import PaymentsPage from "../app/admin/[slug]/companyPaymentsDashboard/page";
import * as companyListApi from "../app/api/admin/companies-full-list/route";
import * as companyRecordApi from "../app/api/admin/companies-full-list/[id]/route";
import * as marketplacePaymentsApi from "../app/api/admin/marketplace-gh/payments/route";
import * as storePaymentsApi from "../app/api/admin/checkout-store-payments/route";
import * as storeSubscriptionApi from "../app/api/admin/checkout-store-payments/[id]/route";
import * as messagesApi from "../app/api/ghuba/orders/messages/route";
const { problemsOf } = require("../scripts/architecture/admin-page-guard.js");

let visitor: any = null;
Object.defineProperty(nextAuth, "getServerSession", { value: async () => (visitor ? { user: visitor } : null), configurable: true });

const id = () => randomBytes(12).toString("hex");
const oid = (v: string) => ({ $oid: v });
const now = { $date: new Date().toISOString() };
const dates = { createdAt: now, updatedAt: now, startedAt: now };
const insert = (collection: string, doc: any) => prisma.$runCommandRaw({ insert: collection, documents: [doc] });

async function person(role: string, companyId: string | null) {
  const user = id();
  const email = `${user}@example.com`;
  await insert("User", { _id: oid(user), name: role, email, role, status: "ACTIVE", isActive: true, authVersion: 1, emailVerified: true, ...(companyId ? { companyId: oid(companyId) } : {}) });
  return { id: user, email, role, companyId, name: role, isActive: true, emailVerified: true };
}
type Person = Awaited<ReturnType<typeof person>>;

async function business(category: string, slug?: string) {
  const companyId = id();
  // An owner whose only tie to the business is owning it.
  const owner = await person("ADMIN", null);
  slug ||= `b${companyId}`;
  await insert("Company", { _id: oid(companyId), name: "Hope House", slug, category, currency: "KES", contactEmail: "hello@example.com", userId: oid(owner.id) });
  return { id: companyId, slug, userId: owner.id, owner };
}
type Business = Awaited<ReturnType<typeof business>>;

async function staff(b: Business, permissions: string[], account = "STAFF") {
  const p = await person(account, b.id);
  const role = await prisma.role.create({ data: { name: id(), companyId: b.id, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: p.id, companyId: b.id, jobTitle: "Clerk", department: "Office", roleId: role.id, accessScope: "COMPANY" } as any });
  return p;
}

/** Calls an API as someone, by session and by token, as different routes read one or the other. */
let calls = 0;
async function call(handler: any, method: string, who: Person | null, { query = {}, body, params = {} }: { query?: Record<string, string>; body?: any; params?: any } = {}) {
  visitor = who;
  const token = who && (await encode({ token: { ...who, sub: who.id } as any, secret: process.env.NEXTAUTH_SECRET! }));
  const headers: Record<string, string> = { "x-forwarded-for": `10.1.${++calls >> 8}.${calls & 255}`, ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) };
  const request = new NextRequest(`http://localhost/api/admin/x?${new URLSearchParams(query)}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) } as any);
  const res: Response = await handler(request, { params });
  return { status: res.status, text: await res.text() };
}

/** Whether a real page opens. Anything but a redirect to /unauthorized is a failure. */
async function shows(Page: any, p: Person | null, b: Business) {
  visitor = p;
  try {
    return { open: true, sent: JSON.stringify((await Page({ params: Promise.resolve({ slug: b.slug }), searchParams: Promise.resolve({}) })).props) };
  } catch (e: any) {
    assert.match(String(e?.digest), /NEXT_REDIRECT.*unauthorized/, String(e?.stack || e));
    return { open: false, sent: "" };
  }
}

/** Whether the guard lets someone open a page. Anything but a redirect to /unauthorized is a failure. */
async function opens(p: Person | null, b: Business, page: string, shownAt?: string[]) {
  visitor = p;
  try {
    await requireAdminPage(b, page, shownAt);
    return true;
  } catch (e: any) {
    assert.match(String(e?.digest), /NEXT_REDIRECT.*unauthorized/, String(e?.stack || e));
    return false;
  }
}
async function expect(who: string, p: Person | null, b: Business, pages: Record<string, boolean>) {
  for (const [page, allowed] of Object.entries(pages)) assert.equal(await opens(p, b, page), allowed, `${who}: ${page || "dashboard"}`);
}

let passed = 0;
let failed = 0;
async function check(name: string, run: () => Promise<void> | void) {
  visitor = null;
  address = "";
  try {
    await run();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`FAIL  ${name}\n      ${String(err?.stack || err).split("\n").slice(0, 8).join("\n      ")}`);
  }
}

async function main() {
  const have = new Set(((await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true, cursor: { batchSize: 1000 } })) as any).cursor.firstBatch.map((c: any) => c.name));
  for (const name of ["User", "Company", "Role", "StaffProfile", "Educator", "HeadTeacher", "students", "Parent", "Donor", "AuditLog", "CustomerOrder", "Payment", "SubscriptionCompany", "GhubaOrderMessage", "Notification"]) if (!have.has(name)) await prisma.$runCommandRaw({ create: name });
  const [ours, theirs] = [await business("Nonprofit & Community"), await business("Nonprofit & Community")];
  const [school, otherSchool] = [await business("Education"), await business("Education")];
  const pages = ["", "inquiries", "orders/[orderId]", "payments", "staff-payroll", "donors", "students", "messages"];
  const all = (allowed: boolean) => Object.fromEntries(pages.map((p) => [p, allowed]));

  await check("the owner opens every page", () => expect("owner", ours.owner, ours, all(true)));
  await check("another business's owner opens none", async () => {
    await expect("another owner", theirs.owner, ours, all(false));
    await expect("another business's administrator", await person("ADMIN", theirs.id), ours, all(false));
  });
  await check("customers and visitors open none", async () => {
    await expect("a customer", await person("USER", null), ours, all(false));
    await expect("a visitor", null, ours, all(false));
  });
  await check("staff open what their role allows, and nothing at another business", async () => {
    const clerk = await staff(ours, ["customers.view"]);
    // No permission opens "messages", so it stays closed to staff.
    await expect("clerk", clerk, ours, { "": true, inquiries: true, donors: true, payments: false, "staff-payroll": false, "orders/[orderId]": false, messages: false });
    await expect("clerk elsewhere", clerk, theirs, all(false));
    const cashier = await staff(ours, ["orders.view", "finance.view"]);
    await expect("cashier", cashier, ours, { "orders/[orderId]": true, payments: true, inquiries: false, "staff-payroll": false });
  });
  await check("a teacher opens teaching pages but not the school's money", async () => {
    const teacher = await person("EDUCATOR", school.id);
    const teaching = { "": true, students: true, teachersubjectlist: true, "assignments/[assignmentId]/grades": true, "report-card/class/[className]": true };
    await expect("teacher", teacher, school, { ...teaching, fee: false, "fee-invoices": false, payments: false, "staff-payroll": false });
    const money = ["pay-links", "payouts", "finance", "finance-invoices", "revenuereport", "commissions", "commisions", "sales", "orders", "orders/[orderId]", "saas-billing",
      "customerorders", "clientorders", "agentorders", "credit-accounts", "donations", "saas-plans", "pos", "company-pos", "storepos", "service-pos", "servicepos", "health-pos", "pos/kds"];
    const each = (allowed: boolean) => Object.fromEntries(money.map((p) => [p, allowed]));
    await expect("teacher", teacher, school, each(false));
    await expect("head teacher", await person("HEADTEACHER", school.id), school, each(true));
    await expect("the school's owner", school.owner, school, each(true));
    await expect("teacher elsewhere", teacher, otherSchool, all(false));
    // Known to the school only through the teacher's record.
    const visiting = await person("EDUCATOR", null);
    await insert("Educator", { _id: oid(id()), loginCode: id(), userId: oid(visiting.id), companyId: oid(school.id) });
    await expect("visiting teacher", visiting, school, teaching);
    await expect("visiting teacher elsewhere", visiting, otherSchool, all(false));
  });
  await check("a student opens the student pages only", async () => {
    const student = await person("STUDENT", school.id);
    await expect("student", student, school, { "": true, "student-portal": true, studentgrades: true, "learn/[courseId]": true, "report-card/[studentId]": true, "play/activity/[activityId]": true, students: false, fee: false, payments: false, "parent-portal": false, teachersubjectlist: false });
    await expect("student elsewhere", student, otherSchool, { "": false, "student-portal": false, studentgrades: false });
  });
  await check("a parent opens the parent pages only", async () => {
    const parent = await person("PARENT", school.id);
    await expect("parent", parent, school, { "": true, "parent-portal": true, parentchildren: true, "parentchildren/[studentId]/attendance": true, "report-card/[studentId]": true, parents: false, students: false, fee: false, "student-portal": false });
    await expect("parent elsewhere", parent, otherSchool, { "": false, "parent-portal": false, parentchildren: false });
  });
  await check("a page shown at several addresses follows the permissions of the one that is open", async () => {
    const nurse = await staff(ours, ["healthcare.manage"]);
    const at = async (page: string) => ((address = `/admin/${ours.slug}/${page}`), opens(nurse, ours, "service-pos", ["fitness-pos", "health-pos", "servicepos"]));
    assert.equal(await at("health-pos"), true);
    assert.equal(await at("service-pos"), false);
    assert.equal(await at("fitness-pos"), false);
    assert.equal(await at("inquiries"), false, "an address that does not show the page changes nothing");
  });

  await check("a real page is refused before it reads anything, and still works for its own people", async () => {
    await insert("Donor", { _id: oid(id()), userId: oid((await person("USER", null)).id), companyId: oid(ours.id), name: "Private Donor", email: "donor@example.com", createdAt: { $date: new Date().toISOString() }, updatedAt: { $date: new Date().toISOString() } });
    const real = prisma.donor.findMany;
    let reads = 0;
    (prisma.donor as any).findMany = (...a: any[]) => (reads++, (real as any).apply(prisma.donor, a));
    const open = (p: Person | null) => ((visitor = p), DonorsPage({ params: Promise.resolve({ slug: ours.slug }) } as any));
    try {
      for (const p of [theirs.owner, await person("USER", null), await staff(ours, ["orders.view"]), await staff(theirs, ["customers.view"]), null]) {
        await assert.rejects(open(p) as Promise<any>, (e: any) => /NEXT_REDIRECT.*unauthorized/.test(String(e?.digest)));
      }
      assert.equal(reads, 0, "nothing was read for people who were refused");
      for (const p of [ours.owner, await staff(ours, ["customers.view"])]) assert.match(JSON.stringify(((await open(p)) as any).props), /Private Donor/);
      assert.equal(reads, 2);
    } finally {
      (prisma.donor as any).findMany = real;
    }
  });

  // The marketplace's own company, its owner, and the platform's administrator
  await prisma.$runCommandRaw({ delete: "Company", deletes: [{ q: { slug: "ghuba" }, limit: 0 }] });
  const ghuba = await business("Marketplace", "ghuba");
  const boss = await person("SUPER_ADMIN", null);
  const marketer = await staff(ghuba, ["settings.company", "settings.store"], "GHUBA_ADMIN");
  const helper = await staff(ghuba, ["settings.company", "settings.store"]);
  const manager = await staff(ours, ["settings.company", "orders.view", "orders.process", "products.view", "settings.store"]);
  const administrator = await person("ADMIN", ours.id);
  const teacher = await person("EDUCATOR", school.id);

  await check("screens for the whole platform open for its team only", async () => {
    for (const Page of [CompaniesPage, MarketplacePaymentsPage]) {
      for (const p of [ours.owner, administrator, manager, theirs.owner, await person("USER", null)]) assert.equal((await shows(Page, p, ours)).open, false, `${Page.name}: ${p.role}`);
      for (const b of [ours, ghuba]) assert.equal((await shows(Page, boss, b)).open, true, Page.name);
      assert.equal((await shows(Page, ghuba.owner, ghuba)).open, true, `${Page.name}: the marketplace's owner`);
      assert.equal((await shows(Page, ghuba.owner, ours)).open, false, "only from their own business");
      assert.equal((await shows(Page, marketer, ghuba)).open, true, `${Page.name}: marketplace team`);
      assert.equal((await shows(Page, helper, ghuba)).open, false, "the marketplace's ordinary staff");
    }
    assert.match((await shows(CompaniesPage, boss, ghuba)).sent, new RegExp(theirs.id));
    assert.equal((await shows(CapacityPage, ours.owner, ours)).open, false);
    assert.equal((await shows(CapacityPage, boss, ghuba)).open, true);
  });
  await check("the APIs behind them answer the platform's team only", async () => {
    const location = id();
    for (const [handler, method, params] of [[companyListApi.GET, "GET", {}], [marketplacePaymentsApi.GET, "GET", {}], [companyRecordApi.GET, "GET", { id: location }], [companyRecordApi.PATCH, "PATCH", { id: location }], [companyRecordApi.DELETE, "DELETE", { id: location }]] as any[]) {
      const body = method === "PATCH" ? { displayName: "X" } : undefined;
      for (const p of [ours.owner, administrator, manager, teacher]) assert.equal((await call(handler, method, p, { params, body })).status, 403, `${method} ${p.role}`);
      assert.equal((await call(handler, method, null, { params, body })).status, 401);
      assert.ok([200, 404].includes((await call(handler, method, boss, { params, body })).status), method);
    }
  });
  await check("the payments dashboard has the same permission at both of its addresses, and on its data", async () => {
    const cashier = await staff(ours, ["finance.view"]);
    const sub = id();
    await insert("SubscriptionCompany", { _id: oid(sub), companyId: oid(ours.id), userId: oid(ours.owner.id), status: "PENDING", billingCycle: "MONTHLY", ...dates });
    const head = await person("HEADTEACHER", school.id);
    for (const page of ["payments", "companyPaymentsDashboard"]) {
      address = `/admin/x/${page}`;
      assert.equal(await opens(teacher, school, "payments", ["companyPaymentsDashboard"]), false, `teacher: ${page}`);
      assert.equal(await opens(head, school, "payments", ["companyPaymentsDashboard"]), true, `head teacher: ${page}`);
      for (const [p, b, allowed] of [[teacher, school, false], [school.owner, school, true], [ours.owner, ours, true], [cashier, ours, true], [manager, ours, false], [theirs.owner, ours, false]] as any[]) {
        assert.equal((await shows(PaymentsPage, p, b)).open, allowed, `${p.role}: ${page}`);
      }
    }
    address = "";
    const list = async (p: Person, b: Business) => (await call(storePaymentsApi.GET, "GET", p, { query: { companyId: b.id } })).status;
    assert.deepEqual([await list(ours.owner, ours), await list(cashier, ours), await list(manager, ours), await list(theirs.owner, ours), await list(teacher, school)], [200, 200, 403, 403, 403]);
    const one = async (p: Person, method: "GET" | "PUT") => (await call(storeSubscriptionApi[method], method, p, { params: { id: sub }, ...(method === "PUT" ? { body: { status: "CANCELLED" } } : {}) })).status;
    for (const p of [manager, theirs.owner]) for (const m of ["GET", "PUT"] as const) assert.equal(await one(p, m), 403, m);
    assert.deepEqual([await one(cashier, "GET"), await one(cashier, "PUT"), await one(administrator, "GET"), await one(ours.owner, "PUT")], [200, 403, 200, 200]);
  });
  await check("a store reads and writes its own order messages only", async () => {
    const order = id();
    await insert("CustomerOrder", { _id: oid(order), companyId: oid(ours.id), trackingNumber: order, createdAt: now, updatedAt: now });
    const write = (p: Person, b: Business, orderId = order) => call(messagesApi.POST, "POST", p, { body: { orderId, companyId: b.id, message: "Private note" } });
    const read = (p: Person, b?: Business) => call(messagesApi.GET, "GET", p, { query: { orderId: order, ...(b ? { companyId: b.id } : {}) } });
    const sent = await write(administrator, ours);
    assert.equal(sent.status, 200, sent.text);
    assert.match(sent.text, /STORE_OWNER/, "a store does not write as the marketplace");
    assert.match((await write(boss, ours)).text, /"senderRole":"GHUBA_ADMIN"/);
    const stranger = await person("ADMIN", theirs.id);
    for (const p of [stranger, theirs.owner]) {
      assert.equal((await read(p, ours)).status, 403);
      assert.equal((await write(p, ours)).status, 403);
      assert.equal((await write(p, theirs)).status, 404, "an order the store has no part in");
      assert.doesNotMatch((await read(p)).text, /Private note/);
    }
    assert.equal((await read(await person("USER", ours.id), ours)).status, 403, "a customer of the store");
    for (const p of [administrator, manager, boss]) assert.match((await read(p, ours)).text, /Private note/);
  });

  await check("the code check catches each way of getting it wrong", () => {
    const file = path.resolve(__dirname, "../app/admin/[slug]/orders/page.tsx");
    const page = (body: string, before = "") => `import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import Client from "./Client";
${before}
export default async function Page({ params }: any) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return null;
  ${body}
}`;
    const guard = 'await requireAdminPage(company, "orders");';
    const load = "const rows = await prisma.customerOrder.findMany({ where: { companyId: company.id } });";
    const show = "return <Client rows={rows} />;";
    const bad = (text: string, why: RegExp) => assert.match(problemsOf(file, text).problems.join("\n"), why);
    const good = (text: string) => assert.deepEqual(problemsOf(file, text).problems, []);
    good(page(`${guard} ${load} ${show}`));
    good(page("return <Client companyId={company.id} name={company.name} />;"));
    good(`"use client";\nexport default function Page() { return null; }`);
    bad(page(`${load} ${show}`), /without calling/);
    bad(page(`${load} ${guard} ${show}`), /runs before/);
    bad(page(`${guard.replace("await ", "")} ${load} ${show}`), /not awaited/);
    bad(page(`try { ${guard} } catch {} ${load} ${show}`), /try block/);
    bad(page(`if (slug) { ${guard} } ${load} ${show}`), /branch/);
    bad(page(`${guard.replace("orders", "products")} ${load} ${show}`), /must name this page/);
    bad(page("return <Client company={company} />;"), /as a whole/);
    bad(page("return <Client email={company.contactEmail} />;"), /company\.contactEmail/);
    bad(page('const rows = await fetch("/api/x").then((r) => r.json()); return <Client rows={rows} />;'), /fetch/);
    bad(page("const rows = await load(company.id); return <Client rows={rows} />;", "const load = (companyId: string) => prisma.customerOrder.findMany({ where: { companyId } });"), /load\(\)/);
    bad(page(`${guard} ${load} ${show}`, "export async function generateMetadata() { const o = await prisma.customerOrder.findFirst(); return { title: o?.id }; }"), /generateMetadata/);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}
main().catch((e) => (console.error(e), process.exit(1)));
