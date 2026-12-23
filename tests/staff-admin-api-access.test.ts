/**
 * tests/staff-admin-api-access.test.ts
 *
 * Every admin API open to staff (STAFF_API_POLICIES), called through its real handler against a real
 * database with two companies. For each method of each route:
 *   - staff without the permission get 403
 *   - staff of another company who name this company get 403
 *   - staff of another company who send this company's record ids, in the path or the body, read nothing,
 *     change nothing and link to nothing
 *   - staff with the permission can read
 * Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/staff_api_test?replicaSet=rs0" npm run test:staff-api
 *
 * Pass a pattern to test some routes only, e.g. "^fitness", so groups can run side by side on separate
 * databases. Set VERBOSE=1 to print the status of every call.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";

import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
// Outside a running Next.js server this has no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import { Prisma } from "@prisma/client";
import prisma from "../server/db/prismadb";
import { ALL_PERMISSION_IDS, STAFF_API_POLICIES } from "../lib/rbac";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";

(NotificationService as any).publishEvent = async () => ({ success: true });
(EmailService as any).sendEmail = async () => ({ success: true, provider: "SMTP" });
globalThis.fetch = (async () => {
  throw new Error("network blocked in tests");
}) as any;
const report = console.log;
if (!process.env.VERBOSE) console.log = console.warn = console.error = () => {};

/** Open to visitors: the storefront contact form. */
const PUBLIC = new Set(["POST inquiries"]);
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
/** Handlers that check rights in lib/blog/access.ts instead of `requiredPermissions`. `npm run test:blog` covers them. */
const OWN_CHECK = /^(post-blog|get-all-blogs|dashboard\/blog|\[slug\]\/(blog|newsletter)|inquiries|writers)/;

/** The model behind each `[param]`. A path segment before it decides when the name alone does not. */
const PARAM_MODEL: Record<string, string> = {
  "fitness-bookings/[bookingId]": "booking",
  "fitness-classes/[programId]": "course",
  "fitness-clients/[clientId]": "consumer",
  "fitness-curriculum/[id]": "course",
  "fitness-curriculum/lesson/[id]": "lesson",
  "fitness-curriculum/material/[id]": "courseMaterial",
  "fitness-curriculum/module/[id]": "module",
  "fitness-equipment/[id]": "equipment",
  "fitness-memberships/[id]": "fitnessMembership",
  "fitness-memberships/plans/[id]": "membershipPlan",
  "trainers/[trainerId]": "educator",
  "communications/[commId]": "communication",
  "locationsv2/[id]": "companyLocation",
  "virtual-tours/[tourId]": "content",
  "library/acquisitions/[id]": "libraryAcquisition",
  "library/books/[id]": "libraryBook",
  "library/categories/[id]": "libraryCategory",
  "library/fines/[id]": "libraryFine",
  "library/inventory/[id]": "libraryCategory",
  "library/issuance/[id]": "libraryIssuance",
  "library/maintenance/[id]": "libraryCategory",
  "library/members/[id]": "libraryMember",
  "library/reports/[id]": "libraryBook",
  "library/reservations/[id]": "libraryReservation",
  "library/returns/[id]": "libraryBook",
  "library/suppliers/[id]": "librarySupplier",
  "library/suppliers-categories/[id]": "librarySupplierCategory",
  "hostel/maintenance/[id]": "hostelMaintenanceRequest",
  "hostel/residents/[id]": "hostelMember",
  "hostel/rooms/[id]": "hostelRoom",
  "hostel/staff/[id]": "hostelStaff",
  "products/[id]": "product",
  "orders/[id]": "customerOrder",
  "customer-orders/[id]": "customerOrder",
  "properties/[id]": "marketplaceListings",
  "property/fees/[id]": "hostelFee",
  "property/leases/[id]": "propertyLease",
  "property/maintenance/[id]": "hostelMaintenanceRequest",
  "property/owners/[id]": "propertyOwner",
  "property/residents/[id]": "hostelMember",
  "property/rooms/[id]": "hostelRoom",
  "property/staff/[id]": "hostelStaff",
  "properties-agents/[id]": "salesAgent",
  "properties-clients/[id]": "client",
  "academic-levels/[id]": "academicLevel",
  "academic-terms/[id]": "term",
  "academic-years/[id]": "academicYear",
  "announcements/[id]": "announcement",
  "assignment-questions/[id]": "examQuestion",
  "class-schedules/[id]": "classSchedule",
  "classrooms/[id]": "classroom",
  "course-assignments/[id]": "courseAssignment",
  "course-lessons/[id]": "lesson",
  "course-materials/[id]": "courseMaterial",
  "course-modules/[id]": "module",
  "courses/[id]": "course",
  "departments/[id]": "department",
  "educators/[id]": "educator",
  "exam-categories/[id]": "examCategory",
  "exam-questions/[id]": "examQuestion",
  "exam-submissions/[id]": "examSubmission",
  "exams/[id]": "exam",
  "fee-items/[id]": "feeItem",
  "fees/[id]": "studentFeeRecord",
  "fees/invoice/[recordId]": "studentFeeRecord",
  "fees/receipt/[paymentId]": "studentFeeRecord",
  "parents/[id]": "parent",
  "students/[id]": "student",
};

/** Reference lists every company shares. */
const SHARED = new Set(["properties-categories"]);

/** Names in request bodies that do not spell their model. */
const ID_ALIAS: Record<string, string> = {
  trainer: "educator",
  instructor: "educator",
  teacher: "educator",
  member: "consumer",
  plan: "membershipPlan",
  "students:parent": "parent",
  "parents:parent": "parent",
  parent: "location",
  property: "marketplaceListings",
  block: "hostelBlock",
  room: "hostelRoom",
  targetRoom: "hostelRoom",
  allocation: "hostelAllocation",
  vendor: "hostelVendor",
  owner: "propertyOwner",
  lease: "propertyLease",
  agent: "salesAgent",
  classRoom: "classroom",
  term: "term",
  createdBy: "educator",
  createdByEducator: "educator",
  assignment: "courseAssignment",
  courseAssignment: "courseAssignment",
  head: "educator",
  uploadedBy: "educator",
  "library:book": "libraryBook",
  "library:profile": "student",
  "library:order": "libraryAcquisition",
  "library:fine": "libraryFine",
  "library:member": "libraryMember",
  "library:category": "libraryCategory",
  "fitness-bookings:member": "consumer",
};

const models = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name[0].toLowerCase() + m.name.slice(1), m]));
const oid = () => randomBytes(12).toString("hex");

type Company = { id: string; slug: string; mark: string; made: Map<string, string> };

/** The smallest valid record of a model in this company, with the records it depends on. One per model. */
async function make(company: Company, model: string): Promise<string> {
  if (model === "company") return company.id;
  const known = company.made.get(model);
  if (known) return known;
  const id = oid();
  company.made.set(model, id);
  const meta = models.get(model)!;
  const relation = new Map<string, string>();
  for (const f of meta.fields) for (const from of f.relationFromFields || []) relation.set(from, f.type[0].toLowerCase() + f.type.slice(1));
  const data: any = {};
  for (const f of meta.fields) {
    if (f.kind === "object" || f.isId) continue;
    if (f.name === "companyId") data.companyId = company.id;
    else if (relation.has(f.name) && (f.isRequired || f.name === "userId")) data[f.name] = await make(company, relation.get(f.name)!);
    else if (f.isRequired && !f.hasDefaultValue && !f.isUpdatedAt && !f.isList) data[f.name] = sample(f, company);
  }
  if (model === "user") Object.assign(data, { role: "CONSUMER", email: `${id}@example.com`, name: company.mark });
  await (prisma as any)[model].create({ data: { id, ...data } });
  return id;
}

function sample(f: any, company: Company): any {
  if (f.kind === "enum") return Prisma.dmmf.datamodel.enums.find((e) => e.name === f.type)!.values[0].name;
  if (f.type === "String") return /Id$/.test(f.name) ? oid() : `${company.mark}-${randomBytes(4).toString("hex")}`;
  if (f.type === "DateTime") return new Date();
  if (f.type === "Boolean") return false;
  if (f.type === "Json") return {};
  return 1;
}

async function makeCompany(mark: string): Promise<Company> {
  const company = { id: oid(), slug: `${mark.toLowerCase()}${oid()}`, mark, made: new Map() };
  const owner = await person("ADMIN", company.id);
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: company.id }, name: mark, slug: company.slug, category: "Education", businessModel: "HYBRID", educationModel: "HYBRID", contactEmail: "t@example.com", userId: { $oid: owner.user } }],
  });
  return company;
}

async function person(role: string, companyId: string) {
  const user = oid();
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name: role, email: `${user}@example.com`, role, isActive: true, authVersion: 1, companyId: { $oid: companyId } }],
  });
  const token = await encode({ token: { id: user, sub: user, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token };
}

async function staff(company: Company, permissions: string[]) {
  const p = await person("STAFF", company.id);
  const role = await prisma.role.create({ data: { name: oid(), companyId: company.id, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: p.user, companyId: company.id, jobTitle: "Test", department: "Test", roleId: role.id } as any });
  return p.token;
}

const source = (route: string) =>
  fs.readFileSync(path.join("app/api/admin", route, "route.ts"), "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");

/** A body that names a record of `target` in every id field the handler mentions, with plausible values elsewhere. */
async function bodyFor(route: string, target: Company): Promise<any> {
  const text = source(route);
  const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString();
  const body: any = {
    name: "N", title: "T", subject: "S", content: "C", description: "D", notes: "N", email: `${oid()}@example.com`, password: "Passw0rd!x",
    phone: "0700000000", code: oid(), category: "General", type: undefined, price: 10, amount: 10, date: day(1), startTime: day(1), endTime: day(1.1),
    startDate: day(1), endDate: day(2), duration: "60", order: 7, address: "A", city: "Nairobi", country: "Kenya", specialty: "Yoga",
    membershipType: "Gold", membershipStatus: "ACTIVE", bookingType: "PERSONAL_TRAINING", location: "L", videoUrl: "https://example.com/v",
    thumbnailUrl: "https://example.com/t", communicationType: "EMAIL", recipients: ["all"], relation: "Friend", capacity: 2, floor: 1,
    roomNumber: "1", rentAmount: 10, scheduledDate: day(1), dueDate: day(1), invoiceNumber: oid(), phoneNumber: "0700000000", isOnDuty: true,
    staffId: oid(), bio: "B",
  };
  for (const [, name, plural] of text.matchAll(/\b([a-z]\w*?)Id(s?)\b/g)) {
    if (/^(company|tenant|store|school|business|authorizedCompany)$/i.test(name) || !new RegExp(`\\b${name}Id${plural}\\b`).test(text)) continue;
    const model = ID_ALIAS[`${route.split("/")[0]}:${name}`] || ID_ALIAS[name] || name;
    if (!models.has(model)) continue;
    const value = await make(target, model);
    body[`${name}Id${plural}`] = plural ? [value] : value;
  }
  // "@model" stands for the id of that record.
  const fill = async (v: any): Promise<any> => {
    if (typeof v === "string" && v.startsWith("@")) return make(target, v.slice(1));
    if (Array.isArray(v)) return Promise.all(v.map(fill));
    if (!v || typeof v !== "object") return v;
    return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await fill(x)])));
  };
  // Other names a handler might take the company from.
  for (const key of ["schoolId", "tenantId", "businessId", "company", "companySlug", "adminSlug", "slug"]) {
    if (new RegExp(`\\b${key}\\b`).test(text)) body[key] = /slug/i.test(key) ? target.slug : target.id;
  }
  return { ...body, ...(await fill(EXTRA_BODY[route] || {})) };
}
const EXTRA_BODY: Record<string, any> = {
  "library/acquisitions": { status: "Received" },
  "library/books": { author: "A" },
  "library/returns": { author: "A" },
  "library/issuance": { dueDate: "2030-01-01" },
  "library/members": { type: "STUDENT", memberId: undefined },
  "library/suppliers": { contactEmail: "supplier@example.com" },
  "hostel/allocate": { educatorId: undefined, endDate: undefined },
  "hostel/blocks": { id: "@hostelBlock", type: "BOYS" },
  "hostel/infrastructure": { entity: "ROOM", id: "@hostelRoom", data: { blockId: "@hostelBlock", roomNumber: "9", type: "SINGLE", capacity: 2, floor: 1 } },
  "hostel/maintenance": { priority: "LOW", reportedBy: "@user" },
  "hostel/maintenance/new": { priority: "LOW" },
  "hostel/rooms": { type: "SINGLE" },
  "hostel/visitors": { id: "@hostelVisitor" },
  "property/blocks": { id: "@hostelBlock", type: "STUDIO" },
  "property/deposits": { id: "@propertyDeposit" },
  "property/expenses": { id: "@propertyExpense", maintenanceId: "@hostelMaintenanceRequest", category: "REPAIRS", status: "APPROVED" },
  "property/infrastructure": { entity: "ROOM", id: "@hostelRoom", data: { blockId: "@hostelBlock", roomNumber: "9", type: "SINGLE", capacity: 2, floor: 1 } },
  "property/inspections": { id: "@propertyInspection" },
  "property/maintenance/new": { priority: "LOW" },
  "property/owners": { id: "@propertyOwner" },
  "property/residents/[id]": { status: "ACTIVE" },
  "property/rooms": { type: "SINGLE" },
};

async function call(handler: any, method: string, route: string, params: Record<string, string>, token: string, body: any, query: Record<string, string> = {}) {
  const address = `/api/admin/${route}`.replace(/\[(\w+)\]/g, (_, k) => params[k]);
  const req = new NextRequest(`http://localhost${address}?${new URLSearchParams(query)}`, {
    method,
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
    headers: { "Content-Type": "application/json", authorization: `Bearer ${token}` },
  });
  const res = await handler(req, { params: Promise.resolve(params) });
  return { status: res.status as number, text: (await res.text()) as string };
}

/** Every stored record that belongs to `company` or was made for it, as text. */
async function snapshot(company: Company): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await Promise.all(
    [...company.made].map(async ([model, id]) => out.set(`${model} ${id}`, JSON.stringify(await (prisma as any)[model].findUnique({ where: { id } })))),
  );
  return out;
}

/** Records of any other company that point at one of these ids, and records added to these companies. */
async function strayRecords(idToRoute: Map<string, string>, fixtures: Set<string>): Promise<string[]> {
  const stray = new Set<string>();
  const scan = async ([model, meta]: [string, any]) => {
    // Written for every caller, or created on first read.
    if (/^(sync|auditLog|routeAccess|monitoring|generatedDocumentLog|role$|staffProfile$|user$)|settings$/i.test(model)) return;
    const fields = meta.fields.filter((f: any) => f.kind === "scalar" && f.type === "String" && /Ids?$|^id$/.test(f.name)).map((f: any) => f.name);
    const rows: any[] = await (prisma as any)[model].findMany({ select: Object.fromEntries(fields.map((f: string) => [f, true])) }).catch(() => []);
    for (const row of rows) {
      if (fixtures.has(row.id)) continue;
      for (const field of fields) {
        const hit = field !== "id" && [row[field]].flat().find((v) => idToRoute.has(v));
        if (hit) stray.add(`${idToRoute.get(hit)}: left ${model}.${field} pointing at our records`);
      }
    }
  };
  await Promise.all([...models].map(scan));
  return [...stray];
}

const failures: string[] = [];
const fail = (what: string) => failures.push(what);
let calls = 0;
const idToRoute = new Map<string, string>();
const fixtures = new Set<string>();

async function checkRoute(route: string, anyOf: string[]) {
  const file = path.join("app/api/admin", route, "route.ts");
  if (!fs.existsSync(file)) return fail(`${route}: no such route`);
  const api = require(path.resolve(file));
  const text = source(route);
  const wrapped = (text.match(/withApiHandler(<[^>]*>)?\(/g) || []).length;
  if (!OWN_CHECK.test(route) && wrapped > (text.match(/\brequire(d|All)Permissions:/g) || []).length) {
    fail(`${route}: a method has no requiredPermissions`);
  }
  // Two companies of its own, so routes can be checked side by side.
  const [ours, theirs] = await Promise.all([makeCompany("OURSECRET"), makeCompany("THEIRS")]);

  const params: Record<string, string> = {};
  const theirParams: Record<string, string> = {};
  const dynamic: Array<[string, string]> = [];
  let prefix = "";
  for (const part of route.split("/")) {
    prefix += (prefix ? "/" : "") + part;
    const key = part.match(/^\[(\w+)\]$/)?.[1];
    if (!key) continue;
    if (key === "slug") {
      params.slug = ours.slug;
      theirParams.slug = theirs.slug;
    } else if (OWN_CHECK.test(route)) {
      params[key] = theirParams[key] = oid();
    } else if (PARAM_MODEL[prefix]) {
      dynamic.push([key, PARAM_MODEL[prefix]]);
      params[key] = await make(ours, PARAM_MODEL[prefix]);
      theirParams[key] = await make(theirs, PARAM_MODEL[prefix]);
    } else return fail(`${prefix}: add its model to PARAM_MODEL`);
  }
  const body = await bodyFor(route, ours);
  const [nobody, outsider, insider] = await Promise.all([
    staff(ours, ["dashboard.view"]),
    staff(theirs, ALL_PERMISSION_IDS as string[]),
    staff(ours, anyOf),
  ]);
  for (const id of ours.made.values()) fixtures.add(id);
  for (const id of [ours.id, ...ours.made.values()]) idToRoute.set(id, route);

  for (const method of METHODS.filter((m) => api[m] && !PUBLIC.has(`${m} ${route}`))) {
    const name = `${method} ${route}`;
    const line: number[] = [];
    type Result = { status: number; text: string };
    const expect = async (what: string, ok: (r: Result) => boolean, p: any, token: string, b: any, query?: any) => {
      calls++;
      let r = await call(api[method], method, route, p, token, b, query);
      // On a new database, creating a collection can abort a transaction that is already open.
      if (r.status === 500) r = await call(api[method], method, route, p, token, b, query);
      line.push(r.status);
      if (!ok(r)) fail(`${name}: ${what}, got ${r.status} ${r.text.slice(0, 160)}`);
    };
    await expect("staff without the permission must get 403", (r) => r.status === 403, params, nobody, body);
    await expect("another company's staff must get 403", (r) => r.status === 403, params, outsider, { ...body, companyId: ours.id }, { companyId: ours.id });

    if (!OWN_CHECK.test(route)) {
      const before = await snapshot(ours);
      const quiet = (r: Result) => (SHARED.has(route) || !r.text.includes(ours.mark)) && r.status < 500;
      // Their own company, our record ids: first in the path, then only in the body or query.
      if (dynamic.length) {
        await expect("our record in the path must be refused", (r) => quiet(r) && r.status >= 400, { ...params, ...(params.slug ? { slug: theirs.slug } : {}) }, outsider, body);
      }
      if (method !== "DELETE") await expect("our ids in the body must not reach our data", quiet, theirParams, outsider, body);
      const ids = Object.fromEntries(Object.entries(body).filter(([k, v]) => /(Id|^id|slug|company)$/i.test(k) && typeof v === "string")) as Record<string, string>;
      if (Object.keys(ids).length) await expect("our ids in the query must not reach our data", quiet, theirParams, outsider, body, ids);
      const after = await snapshot(ours);
      for (const [key, value] of before) if (after.get(key) !== value) fail(`${name}: another company's staff changed our ${key.split(" ")[0]}`);

      if (method === "GET") {
        await expect("staff with the permission can read", (r) => r.status === 200, params, insider, body, { ...ids, ...params, companyId: ours.id });
      } else {
        await expect("staff with the permission can use it", (r) => r.status !== 403, theirParams, outsider, await bodyFor(route, theirs));
        // A delete removes the record this route is tested with.
        for (const [key, model] of dynamic) {
          if (await (prisma as any)[model].count({ where: { id: theirParams[key] } })) continue;
          theirs.made.delete(model);
          theirParams[key] = await make(theirs, model);
        }
      }
    }
    console.log(`CALL ${name}: ${line.join(" ")} (${Math.round(process.uptime())}s)`);
  }
}

async function main() {
  const only = new RegExp(process.argv.slice(2).find((a) => !a.startsWith("-")) || ".");
  const queue = STAFF_API_POLICIES.flatMap((p) => p.paths.map((route) => ({ route, anyOf: p.anyOf as string[] }))).filter((r) => only.test(r.route));
  const total = queue.length;
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { route, anyOf } = next;
      await checkRoute(route, anyOf).catch((e) => fail(`${route}: ${String(e?.message || e).slice(-300)}`));
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  (await strayRecords(idToRoute, fixtures)).forEach(fail);

  failures.forEach((f) => report(`FAIL  ${f}`));
  report(`\n=== ${total} routes, ${calls} calls, ${failures.length} failed, ${Math.round(process.uptime())}s ===`);
  await prisma.$disconnect();
  process.exit(failures.length || !total ? 1 : 0);
}
main().catch((e) => {
  report(e);
  process.exit(1);
});
