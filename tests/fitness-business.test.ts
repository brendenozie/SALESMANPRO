/**
 * tests/fitness-business.test.ts
 *
 * The gym's business through the real API routes and a real database: joining, renewing, classes, sessions, attendance,
 * payments, refunds, messages, staff roles, reports and tenant isolation. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/fitness_test?replicaSet=rs0" npm run test:fitness-business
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
import { getFitnessDashboardData } from "../lib/multi-vertical-dashboard-service";
import { retryFitnessUpdates } from "../lib/fitness/notifications";
import { retryTravelUpdates } from "../lib/travel/travelNotifications";
import * as gym from "../server/services/fitnessService";
import { POST as paystackWebhook } from "../app/api/webhooks/paystack/route";
import { ROLE_TEMPLATE_MAP } from "../lib/rbac/roleTemplates";
import { LIFESTYLE_TEMPLATES } from "../lib/website-builder/registry/lifestyle";
import { StoreContextProvider } from "../contexts/StoreContext";
import { EditableContentProvider } from "../contexts/EditableContentContext";
import FitnessSite from "../components/site/layouts/FitnessLayout/body/FitnessSite";
import { requireAdminPage } from "../lib/rbac/adminPageGuard";
import * as homeApi from "../app/api/site/[slug]/fitness/home/route";
import * as joinApi from "../app/api/site/[slug]/fitness/memberships/route";
import * as classApi from "../app/api/site/[slug]/fitness/schedules/route";
import * as sessionApi from "../app/api/site/[slug]/fitness/bookings/route";
import * as verifyApi from "../app/api/site/[slug]/fitness/payments/verify/route";
import * as leadApi from "../app/api/site/[slug]/fitness/leads/route";
import * as reviewApi from "../app/api/site/[slug]/fitness/reviews/route";
import * as progressApi from "../app/api/site/[slug]/fitness/progress/route";
import * as mineApi from "../app/api/site/[slug]/me/fitness/route";
import * as checkInApi from "../app/api/fitness/check-in/route";
import * as entitlementApi from "../app/api/fitness/entitlements/verify/route";
import * as payOrderApi from "../app/api/shop/serviceFitnessOrders/pay/route";
import * as membershipsApi from "../app/api/admin/fitness-memberships/route";
import * as membershipApi from "../app/api/admin/fitness-memberships/[id]/route";
import * as membershipPayApi from "../app/api/admin/fitness-memberships/[id]/payments/route";
import * as plansApi from "../app/api/admin/fitness-memberships/plans/route";
import * as planApi from "../app/api/admin/fitness-memberships/plans/[id]/route";
import * as schedulesApi from "../app/api/admin/fitness-class-schedules/route";
import * as scheduleApi from "../app/api/admin/fitness-class-schedules/[scheduleId]/route";
import * as bookingsApi from "../app/api/admin/fitness-bookings/route";
import * as bookingApi from "../app/api/admin/fitness-bookings/[bookingId]/route";
import * as bookingPayApi from "../app/api/admin/fitness-bookings/[bookingId]/payments/route";
import * as clientsApi from "../app/api/admin/fitness-clients/route";
import * as clientApi from "../app/api/admin/fitness-clients/[clientId]/route";
import * as assessmentsApi from "../app/api/admin/fitness-assessments/route";
import * as workoutsApi from "../app/api/admin/fitness-workouts/route";
import * as reportApi from "../app/api/admin/fitness-report/route";
import * as strayPropertyApi from "../app/api/admin/fitness-report/[id]/route";
import * as settingsApi from "../app/api/admin/fitness-settings/route";
import * as trainersApi from "../app/api/admin/trainers/route";
import * as trainerApi from "../app/api/admin/trainers/[trainerId]/route";
import * as dashboardApi from "../app/api/admin/dashboard/fitness/[slug]/route";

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
interface Call { who?: Person; params?: any; query?: Record<string, string>; body?: any }
async function call(handler: any, method: string, { who, params, query, body }: Call = {}) {
  const target = new URL("http://localhost/api/x");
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
    console.error(`FAIL  ${name}\n      ${String(err?.stack || err).split("\n").slice(0, 7).join("\n      ")}`);
  }
}
/** Making a collection can take seconds on a new database, which would count against the first request. */
async function prepareDatabase() {
  const have = new Set(((await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true, cursor: { batchSize: 1000 } })) as any).cursor.firstBatch.map((c: any) => c.name));
  const need = ["User", "Company", "Role", "StaffProfile", "Consumer", "Client", "Educator", "Location", "MembershipPlan", "FitnessMembership", "FitnessEntitlement", "FitnessClassSchedule", "GymCheckIn", "FitnessAssessment",
    "FitnessTrainingPlan", "FitnessWorkoutLog", "Booking", "ServiceDayGuard", "Course", "CourseEnrollment", "Module", "Lesson", "Content", "Inquiry", "Testimonial", "MpesaPrompt", "PaymentSettings", "CompanySettings",
    "StoreSettlementBalance", "TransactionLedger", "PaymentException", "CustomerOrder", "OrderItem", "Payment", "AuditLog", "Equipment", "Property", "PropertyCategory"];
  for (const name of need) if (!have.has(name)) await prisma.$runCommandRaw({ create: name });
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(Date.now() + ms).toISOString();
async function store(extra: Record<string, any> = {}) {
  const companyId = id();
  const owner = await person("ADMIN", companyId, "Owner");
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: companyId }, name: "Iron House", slug: `g${companyId}`, category: "Fitness & Wellness", currency: "KES", contactEmail: "gym@example.com", userId: { $oid: owner.user }, ...extra }] as any,
  });
  return { id: companyId, slug: `g${companyId}`, owner };
}
type Store = Awaited<ReturnType<typeof store>>;
const ok = (r: { status: number; json: any }, status = 200) => (assert.equal(r.status, status, JSON.stringify(r.json)), r.json.data);
const plan = async (s: Store, extra: Record<string, any> = {}) => ok(await call(plansApi.POST, "POST", { who: s.owner, body: { name: "Gold", price: 3000, durationDays: 30, features: ["Sauna"], ...extra } }), 201);
const group = async (s: Store, extra: Record<string, any> = {}) =>
  ok(await call(schedulesApi.POST, "POST", { who: s.owner, body: { title: "Spin", startTime: at(2 * DAY), endTime: at(2 * DAY + HOUR), maxCapacity: 10, price: 0, ...extra } }), 201);
const member = async (s: Store, name = "Ann Wanjiru") => person("USER", null, name);
const site = (s: Store) => ({ params: { slug: s.slug } });
const join = (s: Store, p: Person, planId: string, extra: Record<string, any> = {}) => (browse(p), call(joinApi.POST, "POST", { ...site(s), body: { planId, method: "MPESA", phone: "0712345678", ...extra } }));
const reserve = (s: Store, p: Person, classScheduleId: string, extra: Record<string, any> = {}) => (browse(p), call(classApi.POST, "POST", { ...site(s), body: { classScheduleId, ...extra } }));
const change = (s: Store, p: Person, body: any) => (browse(p), call(sessionApi.PATCH, "PATCH", { ...site(s), body }));
const mine = async (s: Store, p: Person) => (browse(p), (await call(mineApi.GET, "GET", site(s))).json);
/** Safaricom's answer to a prompt. The callback itself is only a hint. */
async function pay(reference: string, code = "0", desc = "ok") {
  mpesaAnswers.set(reference, { code, desc });
  await processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: reference, MerchantRequestID: `m_${reference}`, ResultCode: Number(code), ResultDesc: desc } } } as any);
}
async function active(s: Store, p: Person, planId: string) {
  const r = await join(s, p, planId);
  await pay(ok(r, 201).payment.reference);
  return prisma.fitnessMembership.findFirstOrThrow({ where: { companyId: s.id, planId, consumer: { is: { userId: p.user } } } });
}
async function cardNotice(event: string, data: any, secret = "sk_platform") {
  const body = JSON.stringify({ event, data });
  const res = await paystackWebhook(new Request("http://localhost/api/webhooks/paystack", {
    method: "POST", body, headers: { "x-paystack-signature": createHmac("sha512", secret).update(body).digest("hex"), "x-forwarded-for": `10.9.${++ip >> 8}.${ip & 255}` },
  }) as any);
  return { status: res.status, json: await res.json().catch(() => null) };
}
const role = (s: Store, key: string) => {
  const t = ROLE_TEMPLATE_MAP.get(key)!;
  return staff(s.id, t.name, t.permissions, t.defaultScope);
};
async function trainer(s: Store, name: string) {
  const made = ok(await call(trainersApi.POST, "POST", { who: s.owner, body: { name, email: `${id()}@example.com`, password: "long-enough-1", specialty: "Strength", bio: "Coach", commissionRate: 10 } }), 201);
  const educator = await prisma.educator.findFirstOrThrow({ where: { companyId: s.id, user: { is: { name } } } });
  const token = await encode({ token: { id: educator.userId, sub: educator.userId, name, role: "EDUCATOR", companyId: s.id, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { ...made, educatorId: educator.id, person: { user: educator.userId!, token, email: "", name, role: "EDUCATOR", companyId: s.id } as Person };
}
const told = (title: RegExp, companyId: string) => notices.filter((n) => n.companyId === companyId && title.test(n.title));

async function main() {
  await prepareDatabase();
  console.log("Gym business");

  await check("A1 a visitor sees the gym's own plans, classes and trainers, and nothing private", async () => {
    const s = await store();
    const g = await plan(s);
    await plan(s, { name: "Old plan" }).then((p) => call(planApi.DELETE, "DELETE", { who: s.owner, params: { id: p.id } }));
    const t = await trainer(s, "Kim Coach");
    await group(s, { educatorId: t.educatorId });
    const home = ok(await call(homeApi.GET, "GET", site(s)));
    assert.deepEqual(home.plans.map((p: any) => p.name), ["Gold"]);
    assert.equal(home.plans[0].id, g.id);
    assert.equal(home.classes[0].trainer.name, "Kim Coach");
    assert.equal(home.trainers[0].name, "Kim Coach");
    assert.doesNotMatch(JSON.stringify(home), /@example\.com|password|loginCode|commission|userId/i);
  });

  await check("A2 joining: pays, starts on confirmation, member and gym are told, staff can check them in", async () => {
    const s = await store();
    const g = await plan(s);
    const ann = await member(s);
    const started = ok(await join(s, ann, g.id), 201);
    assert.equal(started.payment.amount, 3000);
    let m = await prisma.fitnessMembership.findFirstOrThrow({ where: { companyId: s.id } });
    assert.equal(m.status, "PENDING", "starting a payment proves nothing");
    const code = (await mine(s, ann)).consumer.loginCode;
    assert.equal((await call(checkInApi.POST, "POST", { who: s.owner, body: { companyId: s.id, loginCode: code } })).status, 403);
    await pay(started.payment.reference);
    m = await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } });
    assert.equal(m.status, "ACTIVE");
    assert.equal(m.amountPaid, 3000);
    assert.equal(m.price, 3000);
    assert.ok(Math.abs(m.endDate.getTime() - Date.now() - 30 * DAY) < HOUR);
    await until("the member's message", () => mail.some((x) => x.recipient === ann.email));
    assert.ok(told(/New member: Ann/, s.id).length >= 1, "the gym is told");
    await pay(started.payment.reference);
    assert.equal((await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } })).amountPaid, 3000, "a repeated notice counts once");
    const seen = ok(await call(membershipsApi.GET, "GET", { who: await role(s, "gym_front_desk") }));
    assert.equal(seen[0].consumer.user.name, "Ann Wanjiru");
    const entry = await call(checkInApi.POST, "POST", { who: await role(s, "gym_front_desk"), body: { companyId: s.id, loginCode: code } });
    assert.equal(entry.status, 200, JSON.stringify(entry.json));
    const again = await call(checkInApi.POST, "POST", { who: s.owner, body: { companyId: s.id, loginCode: code } });
    assert.equal(again.json.message, "Already checked in");
    assert.equal(await prisma.gymCheckIn.count({ where: { companyId: s.id, status: "SUCCESS" } }), 1);
    const balance = await prisma.storeSettlementBalance.findUniqueOrThrow({ where: { companyId: s.id } });
    assert.equal(balance.availableBalance, 2850, "money the platform collected reaches the gym, less 5%");
  });

  await check("A3 a failed payment starts nothing and can be tried again; the browser cannot choose the price", async () => {
    const s = await store();
    const g = await plan(s);
    const ann = await member(s);
    const first = ok(await join(s, ann, g.id, { price: 1, amount: 1 }), 201);
    assert.equal(first.payment.amount, 3000);
    await pay(first.payment.reference, "1032", "Request cancelled by user");
    browse(ann);
    const asked = await call(verifyApi.POST, "POST", { ...site(s), body: { reference: first.payment.reference } });
    assert.equal(asked.json.data.status, "FAILED");
    assert.equal((await prisma.fitnessMembership.findFirstOrThrow({ where: { companyId: s.id } })).status, "PENDING");
    const second = ok(await join(s, ann, g.id), 201);
    await pay(second.payment.reference);
    assert.equal(await prisma.fitnessMembership.count({ where: { companyId: s.id } }), 1, "one membership, not two");
    assert.equal((await prisma.fitnessMembership.findFirstOrThrow({ where: { companyId: s.id } })).status, "ACTIVE");
    assert.equal((await call(joinApi.POST, "POST", { ...site(s), body: { planId: g.id } })).status, 400, "no way to pay chosen");
    browse(null);
    assert.equal((await call(joinApi.POST, "POST", { ...site(s), body: { planId: g.id, method: "MPESA" } })).status, 401);
  });

  await check("A4 by card, with a signed notice; a forged or foreign one is refused", async () => {
    const s = await store();
    const g = await plan(s);
    const ann = await member(s);
    const started = ok(await join(s, ann, g.id, { method: "PAYSTACK" }), 201);
    const { reference } = started.payment;
    assert.match(started.payment.authorizationUrl, /^https:\/\/checkout\.paystack\.com\//);
    const forged = await cardNotice("charge.success", { reference, amount: 300000, currency: "KES", id: 1, status: "success" }, "sk_guess");
    assert.notEqual(forged.status, 200);
    assert.equal((await prisma.fitnessMembership.findFirstOrThrow({ where: { companyId: s.id } })).status, "PENDING");
    assert.equal((await cardNotice("charge.success", { reference, amount: 300000, currency: "KES", id: 1, status: "success" })).status, 200);
    assert.equal((await prisma.fitnessMembership.findFirstOrThrow({ where: { companyId: s.id } })).status, "ACTIVE");
    const stranger = await member(s, "Bob");
    browse(stranger);
    assert.equal((await call(verifyApi.POST, "POST", { ...site(s), body: { reference } })).status, 404, "only the payer may ask");
  });

  await check("A5 an underpayment is kept, does not start the membership, and staff are warned", async () => {
    const s = await store();
    const g = await plan(s);
    const ann = await member(s);
    const { reference } = ok(await join(s, ann, g.id, { method: "PAYSTACK" }), 201).payment;
    await cardNotice("charge.success", { reference, amount: 100000, currency: "KES", id: 2, status: "success" });
    const m = await prisma.fitnessMembership.findFirstOrThrow({ where: { companyId: s.id } });
    assert.equal(m.status, "PENDING");
    assert.equal(m.amountPaid, 1000);
    await until("the warning", () => notices.some((n) => n.companyId === s.id && n.severity === "CRITICAL"));
    ok(await call(membershipPayApi.POST, "POST", { who: s.owner, params: { id: m.id }, body: { amount: 2000, method: "CASH" } }), 201);
    const after = await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } });
    assert.equal(after.status, "ACTIVE");
    assert.equal(after.price, 3000);
    assert.equal(after.amountPaid, 3000);
  });

  await check("B1 renewing: reminder once, adds to the time left, and automatic renewal waits for the money", async () => {
    const s = await store();
    const g = await plan(s);
    const ann = await member(s);
    let m = await active(s, ann, g.id);
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { endDate: new Date(Date.now() + 3 * DAY) } });
    assert.equal((await gym.dispatchExpiringMembershipReminders(s.id, 7)).sentCount, 1);
    assert.equal((await gym.dispatchExpiringMembershipReminders(s.id, 7)).sentCount, 0, "said once");
    const r = ok(await join(s, ann, g.id), 201);
    assert.equal(r.renewal, true);
    await pay(r.payment.reference);
    m = await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } });
    assert.ok(Math.abs(m.endDate.getTime() - Date.now() - 33 * DAY) < HOUR, "three days left plus thirty");
    assert.equal(m.amountPaid, 6000);

    await prisma.user.update({ where: { id: ann.user }, data: { phone: "0712345678" } });
    const end = new Date(Date.now() + 12 * HOUR);
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { endDate: end, autoRenew: true } });
    assert.equal((await gym.processAutoRenewMemberships(s.id)).billedCount, 1);
    assert.equal((await gym.processAutoRenewMemberships(s.id)).billedCount, 0, "asked once");
    m = await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } });
    assert.equal(m.endDate.getTime(), end.getTime(), "a prompt alone extends nothing");
    assert.ok(m.gracePeriodEndsAt);
    const prompt = (m.payments as any[]).find((p) => p.status === "PENDING");
    await pay(prompt.ref);
    m = await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } });
    assert.ok(Math.abs(m.endDate.getTime() - end.getTime() - 30 * DAY) < 1000);
    assert.equal(m.gracePeriodEndsAt, null);
  });

  await check("B2 the grace period keeps the door open, then the membership ends and entry is refused", async () => {
    const s = await store();
    const g = await plan(s);
    const ann = await member(s);
    const m = await active(s, ann, g.id);
    const enter = () => call(checkInApi.POST, "POST", { who: s.owner, body: { companyId: s.id, consumerId: m.consumerId } });
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { endDate: new Date(Date.now() - DAY), gracePeriodEndsAt: new Date(Date.now() + DAY) } });
    await gym.expirePastDueMemberships(s.id);
    assert.equal((await enter()).status, 200);
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { gracePeriodEndsAt: new Date(Date.now() - HOUR) } });
    await prisma.gymCheckIn.deleteMany({ where: { companyId: s.id } });
    assert.equal((await gym.expirePastDueMemberships(s.id)).expiredCount, 1);
    const refused = await enter();
    assert.equal(refused.status, 403);
    assert.match(refused.json.message, /run out/);
    assert.equal((await mine(s, ann)).memberships[0].status, "EXPIRED");
  });

  await check("B3 pausing keeps the days that were left; a membership that ran out cannot just be switched on", async () => {
    const s = await store();
    const g = await plan(s);
    const m = await active(s, await member(s), g.id);
    const put = (body: any) => call(membershipApi.PUT, "PUT", { who: s.owner, params: { id: m.id }, body });
    ok(await put({ status: "SUSPENDED" }));
    assert.equal((await call(checkInApi.POST, "POST", { who: s.owner, body: { companyId: s.id, consumerId: m.consumerId } })).status, 403);
    // Paused for forty days, longer than the thirty that were left.
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { frozenAt: new Date(Date.now() - 40 * DAY), endDate: new Date(Date.now() - 30 * DAY) } });
    const back = ok(await put({ status: "ACTIVE" }));
    assert.ok(Math.abs(new Date(back.endDate).getTime() - Date.now() - 10 * DAY) < HOUR, "ten days were left");
    ok(await put({ status: "EXPIRED" }));
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { endDate: new Date(Date.now() - DAY) } });
    assert.equal((await put({ status: "ACTIVE" })).status, 409);
    ok(await put({ status: "CANCELLED", reason: "Moved away" }));
    assert.notEqual((await prisma.fitnessEntitlement.findFirstOrThrow({ where: { companyId: s.id } })).status, "ACTIVE");
  });

  await check("B4 sold at the desk: price owed, cash recorded, no double counting, refunds counted once", async () => {
    const s = await store();
    const g = await plan(s);
    const desk = await role(s, "gym_front_desk");
    const c = ok(await call(clientsApi.POST, "POST", { who: desk, body: { name: "Walk In", email: `${id()}@example.com`, phone: "0700000001" } }), 201);
    const sold = ok(await call(membershipsApi.POST, "POST", { who: desk, body: { consumerId: c.id, planId: g.id, payment: { amount: 1000, method: "CASH" } } }), 201);
    assert.equal(sold.money.balanceDue, 2000);
    const money = (body: any, who = desk) => call(membershipPayApi.POST, "POST", { who, params: { id: sold.id }, body });
    assert.equal((await money({ amount: 5000 })).status, 409, "more than is owed");
    ok(await money({ amount: 2000, method: "MPESA", reference: "QWE123" }), 201);
    const other = ok(await call(membershipsApi.POST, "POST", { who: desk, body: { consumerId: ok(await call(clientsApi.POST, "POST", { who: desk, body: { name: "Two", email: `${id()}@example.com` } }), 201).id, planId: g.id } }), 201);
    assert.equal((await call(membershipPayApi.POST, "POST", { who: desk, params: { id: other.id }, body: { amount: 3000, method: "MPESA", reference: "qwe123" } })).status, 409, "a code pays once");
    assert.equal((await call(membershipsApi.POST, "POST", { who: desk, body: { consumerId: c.id, planId: g.id } })).status, 409, "already a member");
    assert.equal((await call(membershipsApi.POST, "POST", { who: desk, body: { consumerId: c.id, planId: g.id, complimentary: true } })).status, 403, "reception gives nothing away");
    assert.equal((await money({ type: "REFUND", amount: 500 })).status, 403, "reception does not refund");
    ok(await money({ type: "REFUND", amount: 500 }, s.owner), 201);
    assert.equal((await money({ type: "REFUND", amount: 2600 }, s.owner)).status, 409, "no more than was paid");
    const report = ok(await call(reportApi.GET, "GET", { who: s.owner, query: { period: "last30days" } }));
    assert.equal(report.totalRevenue, 2500);
    assert.equal(report.revenueTrendChartData.reduce((t: number, d: any) => t + d.revenue, 0), 2500, "the chart adds up to the total");
    assert.equal(report.outstandingBalance, 3000);
    const dash = await getFitnessDashboardData(s.id);
    assert.equal(dash.stats.monthlyRevenue, 2500);
    assert.equal(dash.stats.todayRevenue, 2500);
    assert.equal(dash.stats.activeMemberships, 2);
  });

  await check("B5 a refund at the gateway takes the gym's credit back and is not added to the one staff recorded", async () => {
    const s = await store();
    const g = await plan(s);
    const { reference } = ok(await join(s, await member(s), g.id, { method: "PAYSTACK" }), 201).payment;
    await cardNotice("charge.success", { reference, amount: 300000, currency: "KES", id: 3, status: "success" });
    const m = await prisma.fitnessMembership.findFirstOrThrow({ where: { companyId: s.id } });
    ok(await call(membershipPayApi.POST, "POST", { who: s.owner, params: { id: m.id }, body: { type: "REFUND", amount: 3000 } }), 201);
    const notice = { transaction_reference: reference, reference, amount: 300000, currency: "KES", id: 77, status: "processed", refund_reference: "rf1" };
    await cardNotice("refund.processed", notice);
    await cardNotice("refund.processed", notice);
    const after = await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } });
    assert.equal(after.refundAmount, 3000);
    assert.equal((await prisma.storeSettlementBalance.findUniqueOrThrow({ where: { companyId: s.id } })).availableBalance, 0);
    assert.equal(ok(await call(reportApi.GET, "GET", { who: s.owner, query: { period: "last7days" } })).totalRevenue, 0, "a refund seen twice counts once");
  });

  await check("C1 a class: booked with the membership, trainer told, attendance recorded and seen by the gym", async () => {
    const s = await store();
    const g = await plan(s);
    const t = await trainer(s, "Lena Lead");
    const cls = await group(s, { educatorId: t.educatorId, maxCapacity: 2 });
    const ann = await member(s);
    await active(s, ann, g.id);
    const r = ok(await reserve(s, ann, cls.id), 201);
    assert.equal(r.needsPayment, false);
    assert.equal(r.booking.status, "CONFIRMED");
    assert.equal((await reserve(s, ann, cls.id)).status, 409, "one place each");
    browse(null);
    assert.equal(ok(await call(homeApi.GET, "GET", site(s))).classes[0].spotsLeft, 1);
    await until("the trainer's notice", () => notices.some((n) => /Class booked/.test(n.title) && n.recipientPolicy.userIds.includes(t.person.user)));
    const early = await call(bookingApi.PUT, "PUT", { who: t.person, params: { bookingId: r.booking.id }, body: { status: "ATTENDED" } });
    assert.equal(early.status, 409, "not two days before");
    await prisma.fitnessClassSchedule.update({ where: { id: cls.id }, data: { startTime: new Date(Date.now() - 600_000) } });
    await prisma.booking.update({ where: { id: r.booking.id }, data: { startTime: new Date(Date.now() - 600_000) } });
    const register = ok(await call(scheduleApi.GET, "GET", { who: t.person, params: { scheduleId: cls.id } }));
    assert.equal(register.roster[0].membership.status, "ACTIVE");
    assert.equal(register.roster[0].phone, null, "a trainer does not need the number");
    ok(await call(bookingApi.PUT, "PUT", { who: t.person, params: { bookingId: r.booking.id }, body: { status: "ATTENDED" } }));
    const report = ok(await call(reportApi.GET, "GET", { who: s.owner, query: { period: "last7days" } }));
    assert.equal(report.attendanceRate, 100);
    assert.equal(report.mostBookedTrainer, "Lena Lead");
    assert.equal((await mine(s, ann)).bookings[0].status, "ATTENDED");
    assert.equal((await change(s, ann, { bookingId: r.booking.id, action: "CANCEL" })).status, 409);
  });

  await check("C2 twelve people for three places at once: three get in, nine wait, nobody is lost", async () => {
    const s = await store();
    const g = await plan(s);
    const cls = await group(s, { maxCapacity: 3 });
    const people = await Promise.all(Array.from({ length: 12 }, (_, i) => member(s, `P${i}`)));
    const consumers = await Promise.all(people.map((p) => prisma.consumer.create({ data: { userId: p.user, companyId: s.id } })));
    for (const c of consumers) await gym.createConsumerMembership(s.id, { consumerId: c.id, planId: g.id, complimentary: true });
    const results = await Promise.all(consumers.map((c) => gym.bookClassWithCapacity(s.id, { classScheduleId: cls.id, consumerId: c.id })));
    assert.equal(results.filter((r) => !r.waitlisted).length, 3);
    const now = await prisma.fitnessClassSchedule.findUniqueOrThrow({ where: { id: cls.id } });
    assert.equal(now.bookedCount, 3);
    assert.equal(now.waitlistCount, 9);
    const first = results.filter((r) => r.waitlisted).sort((a, b) => a.waitlistPosition! - b.waitlistPosition!)[0];
    const out = results.find((r) => !r.waitlisted)!;
    const { promoted } = await gym.cancelBookingAndPromoteWaitlist(s.id, out.booking.id);
    assert.equal(promoted?.id, first.booking.id, "whoever waited longest gets the place");
    assert.equal((await prisma.fitnessClassSchedule.findUniqueOrThrow({ where: { id: cls.id } })).bookedCount, 3);
    const same = consumers[11];
    const twice = await group(s, { title: "Yoga", startTime: at(5 * DAY), endTime: at(5 * DAY + HOUR) });
    const both = await Promise.allSettled([1, 2, 3].map(() => gym.bookClassWithCapacity(s.id, { classScheduleId: twice.id, consumerId: same.id })));
    assert.equal(both.filter((b) => b.status === "fulfilled").length, 1, "three clicks, one booking");
  });

  await check("C3 members-only classes refuse everyone else, also once a membership has run out", async () => {
    const s = await store();
    const g = await plan(s);
    const cls = await group(s);
    const ann = await member(s);
    const no = await reserve(s, ann, cls.id);
    assert.equal(no.status, 403);
    assert.match(no.json.message, /for members/);
    const m = await active(s, ann, g.id);
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { endDate: new Date(Date.now() - HOUR) } });
    assert.equal((await reserve(s, ann, cls.id)).status, 403);
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { endDate: new Date(Date.now() + DAY) } });
    assert.equal((await reserve(s, ann, cls.id)).status, 403, "it ends before the class");
  });

  await check("C4 a paid class: place held, confirmed by the money, released without it, late money handled", async () => {
    const s = await store();
    const cls = await group(s, { price: 500, maxCapacity: 1 });
    const ann = await member(s);
    const bob = await member(s, "Bob");
    const held = ok(await reserve(s, ann, cls.id, { method: "MPESA", phone: "0712345678" }), 201);
    assert.equal(held.booking.status, "PENDING");
    assert.equal(held.payment.amount, 500);
    assert.equal(ok(await reserve(s, bob, cls.id), 201).waitlisted, true, "the place is held");
    await prisma.booking.update({ where: { id: held.booking.id }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    await gym.releaseUnpaidClassHolds();
    const b = await prisma.booking.findFirstOrThrow({ where: { classScheduleId: cls.id, consumer: { is: { userId: bob.user } } } });
    assert.equal(b.status, "CONFIRMED", "the next person gets it");
    assert.equal(b.balanceDue, 500);
    await pay(held.payment.reference);
    const late = await prisma.booking.findUniqueOrThrow({ where: { id: held.booking.id } });
    assert.equal(late.status, "CANCELLED");
    assert.equal(late.amountPaid, 500);
    await until("the warning", () => notices.some((n) => n.companyId === s.id && n.severity === "CRITICAL" && /not booked/.test(n.title)));
    const paidUp = await change(s, bob, { bookingId: b.id, action: "PAY", method: "MPESA", phone: "0712345678" });
    await pay(paidUp.json.data.payment.reference);
    assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).paymentStatus, "PAID");
    assert.equal((await prisma.fitnessClassSchedule.findUniqueOrThrow({ where: { id: cls.id } })).bookedCount, 1);
  });

  await check("C5 class packs: a credit per class, given back on cancelling, and not charged again at the door", async () => {
    const s = await store();
    const p = await plan(s, { name: "Ten pack", planType: "CREDIT_PACK", totalCredits: 2, price: 1000 });
    const ann = await member(s);
    const m = await active(s, ann, p.id);
    const credits = async () => (await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } })).remainingCredits;
    assert.equal(await credits(), 2);
    const cls = await group(s, { startTime: at(HOUR), endTime: at(2 * HOUR) });
    const b = ok(await reserve(s, ann, cls.id), 201);
    assert.equal(await credits(), 1);
    ok(await call(checkInApi.POST, "POST", { who: s.owner, body: { companyId: s.id, consumerId: m.consumerId } }));
    assert.equal(await credits(), 1, "the class already paid for this visit");
    assert.equal((await change(s, ann, { bookingId: b.booking.id, action: "CANCEL" })).status, 200);
    assert.equal(await credits(), 2);
    assert.equal((await change(s, ann, { bookingId: b.booking.id, action: "CANCEL" })).status, 200);
    assert.equal(await credits(), 2, "cancelling twice returns one credit");
  });

  await check("C6 moving a class moves and tells everyone; cancelling it returns credits; a trainer cannot be in two places", async () => {
    const s = await store();
    const p = await plan(s, { planType: "CREDIT_PACK", totalCredits: 5 });
    const t = await trainer(s, "Two Places");
    const cls = await group(s, { educatorId: t.educatorId });
    assert.equal((await call(schedulesApi.POST, "POST", { who: s.owner, body: { title: "Clash", educatorId: t.educatorId, startTime: at(2 * DAY + HOUR / 2), endTime: at(2 * DAY + 2 * HOUR) } })).status, 409);
    const ann = await member(s);
    const m = await active(s, ann, p.id);
    const b = ok(await reserve(s, ann, cls.id), 201).booking;
    const start = at(3 * DAY);
    ok(await call(scheduleApi.PUT, "PUT", { who: s.owner, params: { scheduleId: cls.id }, body: { startTime: start, endTime: at(3 * DAY + HOUR) } }));
    const moved = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    assert.equal(moved.startTime!.toISOString(), start);
    assert.ok((moved.customerUpdates as any[]).some((u) => u.event === "CHANGED"));
    assert.equal(ok(await call(scheduleApi.DELETE, "DELETE", { who: s.owner, params: { scheduleId: cls.id } })).cancelledBookings, 1);
    assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status, "CANCELLED");
    assert.equal((await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } })).remainingCredits, 5);
    browse(null);
    assert.equal(ok(await call(homeApi.GET, "GET", site(s))).classes.length, 0);
    const weekly = await group(s, { repeatWeeks: 4 });
    assert.ok(weekly.id);
    assert.equal(await prisma.fitnessClassSchedule.count({ where: { companyId: s.id, isCancelled: false } }), 4);
  });

  await check("D1 personal training: requested, checked, confirmed with a price, paid, moved, cancelled", async () => {
    const s = await store();
    const t = await trainer(s, "Sam Strong");
    const ann = await member(s);
    browse(ann);
    const ask = (body: any) => call(sessionApi.POST, "POST", { ...site(s), body });
    const start = at(4 * DAY);
    const asked = ok(await ask({ educatorId: t.educatorId, startTime: start, minutes: 60, notes: "Bad knee" }), 201);
    assert.equal(asked.status, "PENDING", "the gym decides");
    await until("the trainer's notice", () => notices.some((n) => /Session requested/.test(n.title) && n.recipientPolicy.userIds.includes(t.person.user)));
    browse(await member(s, "Bob"));
    assert.equal((await ask({ educatorId: t.educatorId, startTime: start })).status, 409, "the trainer is taken");
    assert.equal((await ask({ educatorId: t.educatorId, startTime: at(-DAY) })).status, 400);
    const other = await store();
    assert.equal((await ask({ educatorId: (await trainer(other, "Elsewhere")).educatorId, startTime: at(6 * DAY) })).status, 404);
    ok(await call(bookingApi.PUT, "PUT", { who: await role(s, "gym_front_desk"), params: { bookingId: asked.id }, body: { status: "CONFIRMED", price: 1500 } }));
    let b = (await mine(s, ann)).bookings[0];
    assert.equal(b.status, "CONFIRMED");
    assert.equal(b.balanceDue, 1500);
    const paid = await change(s, ann, { bookingId: asked.id, action: "PAY", method: "MPESA", phone: "0712345678" });
    await pay(paid.json.data.payment.reference);
    const account = await mine(s, ann);
    assert.equal(account.bookings[0].balanceDue, 0);
    assert.equal(account.payments[0].amount, 1500);
    ok(await change(s, ann, { bookingId: asked.id, action: "MOVE", startTime: at(5 * DAY) }) as any);
    b = (await mine(s, ann)).bookings[0];
    assert.equal(b.status, "PENDING", "a new time is a new question");
    assert.equal((await change(s, await member(s, "Eve"), { bookingId: asked.id, action: "CANCEL" })).status, 404, "not your booking");
    assert.equal((await change(s, ann, { bookingId: asked.id, action: "CANCEL" })).status, 200);
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: asked.id } });
    assert.match(JSON.stringify(saved.customerUpdates), /about the refund/);
  });

  await check("D2 two requests for one trainer at the same moment: one wins", async () => {
    const s = await store();
    const t = await trainer(s, "Popular");
    const consumers = await Promise.all([1, 2, 3, 4, 5].map(async (i) => prisma.consumer.create({ data: { userId: (await member(s, `R${i}`)).user, companyId: s.id } })));
    const startTime = at(4 * DAY);
    const r = await Promise.allSettled(consumers.map((c) => gym.createSession(s.id, { consumerId: c.id, educatorId: t.educatorId, title: "PT", startTime, endTime: at(4 * DAY + HOUR) })));
    assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  });

  await check("E1 enquiries and feedback reach the gym; the same phone in two gyms stays apart", async () => {
    const [a, b] = [await store(), await store()];
    for (const s of [a, b]) ok(await call(leadApi.POST, "POST", { ...site(s), body: { name: "Zed", phone: "0711111111", interest: "Free trial", notes: `For ${s.slug}` } }), 201);
    const rows = await prisma.inquiry.findMany({ where: { clientPhone: "0711111111", companyId: { in: [a.id, b.id] } } });
    assert.equal(rows.length, 2);
    assert.ok(rows.every((r) => r.message === `For g${r.companyId}`));
    await until("the notice", () => told(/New enquiry from Zed/, a.id).length === 1);
    assert.equal((await call(leadApi.POST, "POST", { ...site(a), body: { name: "Nobody" } })).status, 400);
    const ann = await member(a);
    browse(ann);
    const review = () => call(reviewApi.POST, "POST", { ...site(a), body: { rating: 5, body: "Great coaches" } });
    assert.equal((await review()).status, 403, "only people who have been");
    const g = await plan(a);
    const m = await active(a, ann, g.id);
    ok(await call(checkInApi.POST, "POST", { who: a.owner, body: { companyId: a.id, consumerId: m.consumerId } }));
    browse(ann);
    assert.equal((await review()).status, 201);
    assert.equal((await prisma.testimonial.findFirstOrThrow({ where: { companyId: a.id } })).status, "PENDING", "the gym reads it first");
  });

  await check("E2 a message that cannot be sent is kept, retried and marked honestly; trips and gyms do not mix", async () => {
    const s = await store();
    const g = await plan(s);
    mailWorks = false;
    const ann = await member(s);
    const c = await prisma.consumer.create({ data: { userId: ann.user, companyId: s.id } });
    const m = await gym.createConsumerMembership(s.id, { consumerId: c.id, planId: g.id });
    const update = async () => ((await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } })).customerUpdates as any[])[0];
    await until("the first try", async () => (await update()).status === "FAILED");
    mailWorks = true;
    await prisma.fitnessMembership.update({ where: { id: m.id }, data: { customerUpdateDueAt: new Date(Date.now() - 1000) } });
    await retryFitnessUpdates();
    assert.equal((await update()).status, "SENT");
    const t = await trainer(s, "Remind Me");
    const b = await gym.createSession(s.id, { consumerId: c.id, educatorId: t.educatorId, title: "PT", startTime: at(20 * HOUR), endTime: at(21 * HOUR), byStaff: true });
    await until("it is sent", async () => ((await prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).customerUpdates as any[])[0].status === "SENT");
    await prisma.booking.update({ where: { id: b.id }, data: { createdAt: new Date(Date.now() - DAY), customerUpdateDueAt: new Date(Date.now() - 1000) } });
    const messages = async () => JSON.stringify(await prisma.booking.findUniqueOrThrow({ where: { id: b.id }, select: { customerUpdates: true, customerUpdateDueAt: true } }));
    const before = await messages();
    await retryTravelUpdates();
    assert.equal(await messages(), before, "the travel sweep leaves gym bookings alone");
    assert.equal((await gym.remindUpcomingSessions()).reminded >= 1, true);
    assert.equal((await gym.remindUpcomingSessions()).reminded, 0);
  });

  await check("F1 a trainer sees and changes only their own classes, sessions and members", async () => {
    const s = await store();
    const g = await plan(s);
    const [t, u] = [await trainer(s, "Mine Only"), await trainer(s, "Other One")];
    const [a, b] = await Promise.all(["Ann", "Ben"].map(async (n) => prisma.consumer.create({ data: { userId: (await member(s, n)).user, companyId: s.id } })));
    const own = await gym.createSession(s.id, { consumerId: a.id, educatorId: t.educatorId, title: "Own", startTime: at(HOUR), endTime: at(2 * HOUR), byStaff: true });
    const foreign = await gym.createSession(s.id, { consumerId: b.id, educatorId: u.educatorId, title: "Foreign", startTime: at(HOUR), endTime: at(2 * HOUR), byStaff: true });
    const list = ok(await call(bookingsApi.GET, "GET", { who: t.person }));
    assert.deepEqual(list.map((x: any) => x.title), ["Own"]);
    assert.deepEqual(ok(await call(clientsApi.GET, "GET", { who: t.person })).map((x: any) => x.name), ["Ann"]);
    assert.equal((await call(bookingApi.PUT, "PUT", { who: t.person, params: { bookingId: foreign.id }, body: { status: "ATTENDED" } })).status, 404);
    ok(await call(bookingApi.PUT, "PUT", { who: t.person, params: { bookingId: own.id }, body: { status: "COMPLETED" } }));
    assert.equal((await call(bookingApi.PUT, "PUT", { who: t.person, params: { bookingId: own.id }, body: { price: 1 } })).status, 403);
    ok(await call(assessmentsApi.POST, "POST", { who: t.person, body: { consumerId: a.id, weightKg: "70" } }), 201);
    assert.equal((await call(assessmentsApi.POST, "POST", { who: t.person, body: { consumerId: b.id, weightKg: "70" } })).status, 404);
    ok(await call(workoutsApi.POST, "POST", { who: t.person, body: { kind: "plan", title: "Strength", consumerId: a.id } }), 201);
    for (const [handler, method, body] of [[membershipsApi.GET, "GET"], [membershipsApi.POST, "POST", { consumerId: a.id, planId: g.id }], [plansApi.POST, "POST", { name: "X", price: 1 }], [schedulesApi.POST, "POST", { title: "X" }], [reportApi.GET, "GET"], [trainersApi.POST, "POST", {}]] as any[]) {
      assert.equal((await call(handler, method, { who: t.person, body })).status, 403);
    }
    assert.equal((await call(dashboardApi.GET, "GET", { who: t.person, params: { slug: s.id } })).status, 403, "takings are not theirs to see");
    assert.equal((await call(bookingPayApi.POST, "POST", { who: t.person, params: { bookingId: own.id }, body: { amount: 1 } })).status, 403);
  });

  await check("F2 reception runs the desk but not the business; finance records money but does not run classes", async () => {
    const s = await store();
    const g = await plan(s);
    const desk = await role(s, "gym_front_desk");
    const money = await staff(s.id, "Finance", ["dashboard.view", "finance.view", "finance.transactions"]);
    const nobody = await staff(s.id, "Cleaner", ["dashboard.view"]);
    const c = ok(await call(clientsApi.POST, "POST", { who: desk, body: { name: "New", email: `${id()}@example.com` } }), 201);
    const m = ok(await call(membershipsApi.POST, "POST", { who: desk, body: { consumerId: c.id, planId: g.id } }), 201);
    const cls = await group(s, { price: 400 });
    const b = ok(await call(bookingsApi.POST, "POST", { who: desk, body: { classScheduleId: cls.id, consumerId: c.id } }), 201);
    assert.equal(b.status, "CONFIRMED");
    assert.equal((await call(plansApi.POST, "POST", { who: desk, body: { name: "X", price: 1 } })).status, 403);
    assert.equal((await call(scheduleApi.DELETE, "DELETE", { who: desk, params: { scheduleId: cls.id } })).status, 403);
    assert.equal((await call(membershipApi.PUT, "PUT", { who: desk, params: { id: m.id }, body: { endDate: at(900 * DAY) } })).status, 403);
    assert.equal((await call(reportApi.GET, "GET", { who: desk })).status, 403);
    ok(await call(membershipsApi.GET, "GET", { who: money }));
    ok(await call(membershipPayApi.POST, "POST", { who: money, params: { id: m.id }, body: { amount: 3000, method: "BANK" } }), 201);
    ok(await call(reportApi.GET, "GET", { who: money }));
    assert.equal((await call(bookingsApi.POST, "POST", { who: money, body: { classScheduleId: cls.id, consumerId: c.id } })).status, 403);
    for (const h of [membershipsApi.GET, bookingsApi.GET, clientsApi.GET, reportApi.GET]) assert.equal((await call(h, "GET", { who: nobody })).status, 403);
    assert.ok([403, 404].includes((await call(checkInApi.POST, "POST", { who: nobody, body: { companyId: s.id, consumerId: c.id } })).status));
  });

  await check("F3 a member cannot reach the gym's side, let themselves in, or use another person's record", async () => {
    const s = await store();
    const g = await plan(s);
    const ann = await member(s);
    const m = await active(s, ann, g.id);
    for (const [h, method, params] of [[membershipsApi.GET, "GET"], [clientsApi.GET, "GET"], [reportApi.GET, "GET"], [membershipApi.PUT, "PUT", { id: m.id }], [dashboardApi.GET, "GET", { slug: s.slug }]] as any[]) {
      const r = await call(h, method, { who: ann, params, query: { companyId: s.id }, ...(method === "PUT" ? { body: { status: "ACTIVE" } } : {}) });
      assert.ok([401, 403].includes(r.status), `${method} gave ${r.status}`);
    }
    assert.equal((await call(checkInApi.POST, "POST", { who: ann, body: { companyId: s.id } })).status, 403);
    const eve = await member(s, "Eve");
    assert.equal((await call(entitlementApi.POST, "POST", { who: eve, body: { companyId: s.id, targetType: "GENERAL_DIGITAL", targetId: "x", consumerId: m.consumerId } })).json.success, false);
    browse(eve);
    assert.deepEqual((await call(mineApi.GET, "GET", site(s))).json.memberships, []);
  });

  await check("F4 an admin page refuses people before it loads anything: customers, other gyms, and staff without the job", async () => {
    const [s, other] = [await store(), await store()];
    const t = await trainer(s, "Kim Coach");
    const desk = await staff(s.id, "Desk", ROLE_TEMPLATE_MAP.get("gym_front_desk")!.permissions as string[]);
    const opens = async (p: Person | null, page: string) => {
      browse(p);
      try {
        await requireAdminPage({ id: s.id, userId: s.owner.user }, page);
        return true;
      } catch (e: any) {
        assert.match(String(e?.digest), /NEXT_REDIRECT.*unauthorized/, String(e?.stack || e));
        return false;
      }
    };
    for (const page of ["", "fitness-memberships", "fitness-reports", "fitness-check-in"]) {
      assert.equal(await opens(s.owner, page), true, `owner: ${page}`);
      assert.equal(await opens(other.owner, page), false, `another gym's owner: ${page}`);
      assert.equal(await opens(await member(s), page), false, `a customer: ${page}`);
      assert.equal(await opens(null, page), false, `a visitor: ${page}`);
      assert.equal(await opens(desk, page), page !== "fitness-reports", `reception: ${page}`);
      assert.equal(await opens(t.person, page), page === "", `a trainer: ${page}`);
    }
    for (const page of ["fitness-trainer-portal", "fitness-workouts"]) assert.equal(await opens(t.person, page), true, page);
  });

  await check("G1 one gym never sees or changes another's records", async () => {
    const [a, b] = [await store(), await store()];
    const g = await plan(a);
    const ann = await member(a);
    const m = await active(a, ann, g.id);
    const cls = await group(a);
    const bk = ok(await reserve(a, ann, cls.id), 201).booking;
    const t = await trainer(a, "Theirs");
    const w = b.owner;
    for (const [h, method, params, body] of [
      [membershipApi.GET, "GET", { id: m.id }], [membershipApi.PUT, "PUT", { id: m.id }, { status: "CANCELLED" }], [membershipApi.DELETE, "DELETE", { id: m.id }], [membershipPayApi.POST, "POST", { id: m.id }, { type: "REFUND", amount: 1 }],
      [planApi.PUT, "PUT", { id: g.id }, { price: 1 }], [scheduleApi.GET, "GET", { scheduleId: cls.id }], [scheduleApi.PUT, "PUT", { scheduleId: cls.id }, { title: "Mine" }], [scheduleApi.DELETE, "DELETE", { scheduleId: cls.id }],
      [bookingApi.GET, "GET", { bookingId: bk.id }], [bookingApi.PUT, "PUT", { bookingId: bk.id }, { status: "CANCELLED" }], [bookingApi.DELETE, "DELETE", { bookingId: bk.id }], [bookingPayApi.POST, "POST", { bookingId: bk.id }, { amount: 1 }],
      [clientApi.PUT, "PUT", { clientId: m.consumerId }, { name: "Hacked" }], [clientApi.DELETE, "DELETE", { clientId: m.consumerId }], [trainerApi.DELETE, "DELETE", { trainerId: t.educatorId }],
      [membershipsApi.POST, "POST", {}, { consumerId: m.consumerId, planId: g.id }], [schedulesApi.POST, "POST", {}, { title: "X", educatorId: t.educatorId, startTime: at(DAY), endTime: at(DAY + HOUR) }], [assessmentsApi.POST, "POST", {}, { consumerId: m.consumerId }],
    ] as any[]) {
      const r = await call(h, method, { who: w, params, body });
      assert.equal(r.status, 404, `${method} ${JSON.stringify(params)} gave ${r.status} ${JSON.stringify(r.json)}`);
    }
    assert.equal((await prisma.fitnessMembership.findUniqueOrThrow({ where: { id: m.id } })).status, "ACTIVE");
    assert.equal((await reserve(b, ann, cls.id)).status, 404, "a class is booked at its own gym");
    assert.equal((await join(b, ann, g.id)).status, 404);
  });

  await check("G2 one person, two gyms: both work, and neither sees the other's", async () => {
    const [a, b] = [await store(), await store()];
    const [pa, pb] = [await plan(a), await plan(b, { name: "Silver", price: 1000 })];
    const ann = await member(a);
    await active(a, ann, pa.id);
    const second = await active(b, ann, pb.id);
    assert.equal(second.status, "ACTIVE", "an account made at one gym can join another");
    assert.deepEqual((await mine(b, ann)).memberships.map((m: any) => m.plan.name), ["Silver"]);
    const seen = ok(await call(clientsApi.GET, "GET", { who: b.owner }));
    assert.equal(seen[0].membershipType, "Silver");
    ok(await call(checkInApi.POST, "POST", { who: b.owner, body: { companyId: b.id, consumerId: second.consumerId } }));
    assert.equal((await mine(a, ann)).checkIns.length, 0);
  });

  await check("G3 the stray property routes no longer open other companies' properties", async () => {
    const [a, b] = [await store(), await store()];
    const place = await prisma.location.create({ data: { name: "A", slug: `l${id()}`, companyId: a.id } });
    const category = await prisma.propertyCategory.create({ data: { name: `c${id()}` } as any });
    const home = await prisma.property.create({ data: { title: "House", price: 1, type: "For Sale", categoryId: category.id, locationId: place.id } });
    for (const [h, method] of [[strayPropertyApi.GET, "GET"], [strayPropertyApi.PUT, "PUT"], [strayPropertyApi.DELETE, "DELETE"]] as any[]) {
      assert.equal((await call(h, method, { who: b.owner, params: { id: home.id }, ...(method === "PUT" ? { body: { title: "Stolen" } } : {}) })).status, 404);
    }
    assert.equal((await prisma.property.findUniqueOrThrow({ where: { id: home.id } })).title, "House");
  });

  await check("H1 what the gym changes is what visitors see: plan, price, trainer, contact details", async () => {
    const s = await store();
    const g = await plan(s);
    const t = await trainer(s, "Old Name");
    ok(await call(planApi.PUT, "PUT", { who: s.owner, params: { id: g.id }, body: { name: "Platinum", price: 4500 } }));
    ok(await call(trainerApi.PUT, "PUT", { who: s.owner, params: { trainerId: t.educatorId }, body: { name: "New Name", specialty: "Yoga", status: "ACTIVE" } }));
    ok(await call(settingsApi.PUT, "PUT", { who: s.owner, body: { gymName: "Iron House 2", contactPhone: "0799", contactEmail: "new@example.com", address: "Moi Avenue", city: "Nairobi", country: "Kenya", currency: "KES" } }));
    const home = ok(await call(homeApi.GET, "GET", site(s)));
    assert.equal(home.plans[0].price, 4500);
    assert.equal(home.trainers[0].name, "New Name");
    const c = await prisma.company.findUniqueOrThrow({ where: { id: s.id }, select: { name: true, contactPhone: true, contactEmail: true, address: true } });
    assert.deepEqual(c, { name: "Iron House 2", contactPhone: "0799", contactEmail: "new@example.com", address: "Moi Avenue" });
    ok(await call(trainerApi.PUT, "PUT", { who: s.owner, params: { trainerId: t.educatorId }, body: { name: "New Name", specialty: "Yoga", status: "INACTIVE" } }));
    assert.equal(ok(await call(homeApi.GET, "GET", site(s))).trainers.length, 0);
  });

  await check("H2 deleting: a member with a history is kept, a booking gives its place back, a busy trainer stays", async () => {
    const s = await store();
    const g = await plan(s);
    const t = await trainer(s, "Busy");
    const cls = await group(s, { educatorId: t.educatorId, maxCapacity: 1 });
    const ann = await member(s);
    const m = await active(s, ann, g.id);
    const b = ok(await reserve(s, ann, cls.id), 201).booking;
    assert.equal((await call(clientApi.DELETE, "DELETE", { who: s.owner, params: { clientId: m.consumerId } })).status, 409);
    assert.equal((await call(trainerApi.DELETE, "DELETE", { who: s.owner, params: { trainerId: t.educatorId } })).status, 409);
    ok(await call(bookingApi.DELETE, "DELETE", { who: s.owner, params: { bookingId: b.id } }));
    assert.equal((await prisma.fitnessClassSchedule.findUniqueOrThrow({ where: { id: cls.id } })).bookedCount, 0);
    ok(await call(scheduleApi.DELETE, "DELETE", { who: s.owner, params: { scheduleId: cls.id } }));
    ok(await call(trainerApi.DELETE, "DELETE", { who: s.owner, params: { trainerId: t.educatorId } }));
    assert.equal((await prisma.staffProfile.findFirstOrThrow({ where: { userId: t.person.user } })).employmentStatus, "TERMINATED");
  });

  await check("H3 paying for a cheap order does not open a dear plan, and a customer cannot say they paid cash", async () => {
    const s = await store();
    const g = await plan(s, { price: 9000 });
    const ann = await member(s);
    const c = await prisma.consumer.create({ data: { userId: ann.user, companyId: s.id } });
    const order = await prisma.customerOrder.create({ data: { companyId: s.id, consumerId: c.id, name: "Ann", email: ann.email, totalFinalPrice: 10, totalPrice: 10 } as any });
    const r = await payOrderApi.POST(new NextRequest("http://localhost/api/x", { method: "POST", headers: { authorization: `Bearer ${ann.token}`, "content-type": "application/json", "idempotency-key": id(), "x-forwarded-for": "10.8.0.1" }, body: JSON.stringify({ orderId: order.id, paymentOption: "cash", planId: g.id }) } as any), { params: Promise.resolve({}) } as any);
    assert.equal(r.status, 403);
    assert.equal(await prisma.fitnessMembership.count({ where: { companyId: s.id } }), 0);
  });

  await check("H4 a member's own workout log keeps to their plans", async () => {
    const s = await store();
    const ann = await member(s);
    const c = await prisma.consumer.create({ data: { userId: ann.user, companyId: s.id } });
    const other = await prisma.fitnessTrainingPlan.create({ data: { companyId: s.id, title: "Someone else's" } });
    browse(ann);
    assert.equal((await call(progressApi.POST, "POST", { ...site(s), body: { workoutTitle: "Legs", trainingPlanId: other.id } })).status, 404);
    ok(await call(progressApi.POST, "POST", { ...site(s), body: { workoutTitle: "Legs", durationMin: 40 } }), 201);
    assert.equal(await prisma.fitnessWorkoutLog.count({ where: { consumerId: c.id } }), 1);
  });

  const template = (LIFESTYLE_TEMPLATES as any)["fitness@v1"];
  const saved: any[] = template.authenticSections.map((x: any, i: number) => ({ id: x.id, component: x.component, type: x.type, name: x.name, visible: true, order: i, content: x.defaultContent }));
  const render = (store: any, home: any, sections?: any[], editing = false) =>
    renderToStaticMarkup(
      createElement(SessionProvider as any, { session: null }, createElement(SWRConfig, { value: { fallback: { [`/api/site/${store.slug}/fitness/home`]: { data: { methods: { card: true, mpesa: true }, ...home } } } } } as any,
        createElement(StoreContextProvider as any, { initialData: store },
          createElement(EditableContentProvider as any, { isEditorMode: editing },
            createElement(FitnessSite as any, { pageData: { ...store, sections }, companyId: store.id }))))),
    );

  await check("I1 the theme shows the gym's own records in every section, before and after the builder saves it", async () => {
    const s = await store();
    await plan(s, { name: "Gold plan" });
    const t = await trainer(s, "Kim Coach");
    await group(s, { title: "Dawn Spin", educatorId: t.educatorId });
    const home = JSON.parse(JSON.stringify(ok(await call(homeApi.GET, "GET", site(s)))));
    const page = { id: s.id, slug: s.slug, name: "Iron House", heroSlides: [], testimonials: [{ id: "q1", quote: "Best gym in town", authorName: "Ann" }], faqs: [{ question: "Is there parking?", answer: "Yes, behind the building." }], blogs: [{ id: "b1", title: "How to warm up", slug: "warm-up" }] };
    for (const html of [render(page, home), render(page, home, saved)]) {
      for (const text of ["Gold plan", "KES 3,000", "Dawn Spin", "Kim Coach", "Best gym in town", "Is there parking?", "How to warm up"]) assert.ok(html.includes(text), `missing: ${text}`);
    }
    const renamed = render(page, home, saved.map((x) => (x.id === "fitness-memberships" ? { ...x, content: { title: "Choose how you train" } } : x)));
    assert.ok(renamed.includes("Choose how you train"), "the builder's title is used");
    const hidden = render(page, home, saved.map((x) => (x.id === "fitness-memberships" ? { ...x, visible: false } : x)));
    assert.ok(!hidden.includes("Gold plan"), "a hidden section is hidden");
  });

  await check("I2 a new gym shows no invented members, prices, people or awards, and its builder says what is missing", async () => {
    const s = await store({ name: "New Gym" });
    const home = JSON.parse(JSON.stringify(ok(await call(homeApi.GET, "GET", site(s)))));
    const page = { id: s.id, slug: s.slug, name: "New Gym" };
    assert.ok(render(page, home).includes("New Gym"), "without slides, the first one is the gym's name");
    for (const html of [render(page, home), render(page, home, saved)]) {
      assert.doesNotMatch(html, /\$\d|KES \d|\d+\+|App Store|Google Play|award|unsplash|placehold\.co|placeholder\.com|youtube|★|\(555\)/i);
    }
    const count = (html: string) => (html.match(/border-dashed/g) || []).length;
    assert.equal(count(render(page, home)), 0, "visitors do not see hints");
    assert.ok(count(render(page, home, saved, true)) > 3, "the builder shows where content goes");
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  await prisma.$disconnect();
  process.exit(failures.length ? 1 : 0);
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
