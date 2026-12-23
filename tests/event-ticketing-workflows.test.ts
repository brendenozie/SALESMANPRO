/**
 * tests/event-ticketing-workflows.test.ts
 *
 * Events and ticketing from end to end: publishing, buying, paying, late and short payments, refunds,
 * the gate, staff work, messages and access. Through the real handlers and a real database, with the
 * payment gateways and message channels replaced. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/events_test?replicaSet=rs0" npm run test:events
 *
 * Pass a pattern to run some groups only, e.g. "^(buy|pay)", so they can run side by side on separate databases.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
Object.assign(process.env, {
  DATABASE_URL: url,
  DISABLE_REDIS: "true",
  NEXTAUTH_SECRET: "test-only-secret-at-least-32-characters",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  WHATSAPP_API_URL: "",
  SMS_API_KEY: "",
  MPESA_ENVIRONMENT: "sandbox",
  PAYSTACK_ENVIRONMENT: "test",
  MPESA_BASE_URL: "https://sandbox.safaricom.co.ke",
  PAYSTACK_BASE_URL: "https://api.paystack.co",
  PAYSTACK_SECRET_KEY: "platform-test-secret",
});
for (const key of ["CONSUMER_KEY", "CONSUMER_SECRET", "SHORTCODE", "PASSKEY"]) process.env[`MPESA_${key}`] = "test";

import assert from "node:assert/strict";
import { createHmac, randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import { EmailService } from "../lib/email/emailService";
import * as eventsApi from "../app/api/admin/events/route";
import * as eventApi from "../app/api/admin/events/[id]/route";
import * as tiersApi from "../app/api/admin/events/[id]/tickets/route";
import * as tierApi from "../app/api/admin/tickets/[id]/route";
import * as staffApi from "../app/api/admin/events/[id]/staff/route";
import * as scanApi from "../app/api/admin/check-in/scan/route";
import * as manualApi from "../app/api/admin/check-in/route";
import * as attendeesApi from "../app/api/admin/attendees/route";
import * as ordersApi from "../app/api/admin/event-orders/route";
import * as decideApi from "../app/api/admin/event-orders/[id]/status/route";
import * as checkoutApi from "../app/api/events/checkout/route";
import * as orderApi from "../app/api/events/orders/route";
import { pageDataInclude } from "../lib/company-fetcher";
import { toPublicEvent, upcomingEventWhere } from "../lib/events/publicEvents";
import * as paystackHook from "../app/api/webhooks/paystack/route";
import { processMpesaCallback } from "../lib/whatsapp/payments/mpesaCallbackHandler";
import { reconcileEventTicketPayment, reconcileEventTicketRefund, releaseExpiredPendingEventPurchases } from "../lib/events/paymentReconciliation";
import { queueEventReminders, retryTicketUpdates } from "../lib/events/ticketNotifier";
import { getEventDashboardData } from "../lib/events/dashboardData";

const oid = () => randomBytes(12).toString("hex");
const DAY = 86400_000;

/** Every message that would have reached a customer. */
const sent: Array<{ to: string; text: string }> = [];
(EmailService as any).sendEmail = async (m: any) => {
  if (String(m.recipient).startsWith("bounce")) return { success: false, error: "refused" };
  sent.push({ to: m.recipient, text: `${m.data?.message}\n${m.data?.actionUrl || ""}` });
  return { success: true };
};

/** The gateways. `paid` holds Paystack references and amounts; `safaricom` maps a prompt to its result code. */
const paid = new Map<string, number>();
const safaricom = new Map<string, string>();
let gatewayDown = false;
let lastPrompt = "";
global.fetch = (async (input: any, init?: any) => {
  const to = String(input?.url || input);
  const body = init?.body ? JSON.parse(init.body) : {};
  if (gatewayDown) return Response.json({ status: false, message: "down" }, { status: 503 });
  if (to.includes("safaricom") && to.includes("/oauth/")) return Response.json({ access_token: "t" });
  if (to.includes("safaricom") && to.includes("stkpushquery")) {
    const code = safaricom.get(body.CheckoutRequestID);
    return code === undefined
      ? Response.json({ errorCode: "500.001.1001", errorMessage: "Processing" }, { status: 500 })
      : Response.json({ ResultCode: code, ResultDesc: "answer" });
  }
  if (to.includes("safaricom")) {
    lastPrompt = `ws_CO_${oid()}`;
    return Response.json({ ResponseCode: "0", CheckoutRequestID: lastPrompt, MerchantRequestID: oid() });
  }
  if (to.includes("paystack") && to.includes("/initialize")) {
    return Response.json({ status: true, data: { authorization_url: "https://pay.test/x", access_code: "a", reference: body.reference } });
  }
  if (to.includes("paystack") && to.includes("/verify/")) {
    const reference = decodeURIComponent(to.split("/verify/")[1]);
    const amount = paid.get(reference);
    return Response.json({ status: true, data: { id: `P-${reference}`, reference, status: amount ? "success" : "abandoned", amount: (amount || 0) * 100 } });
  }
  throw new Error(`Unexpected request to ${to}`);
}) as any;

type Who = { user: string; token: string; email: string };
async function person(company: string, role: string): Promise<Who> {
  const user = oid();
  const email = `${user}@example.com`;
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name: role, email, role, isActive: true, authVersion: 1, companyId: { $oid: company } }],
  });
  const token = await encode({ token: { id: user, sub: user, name: role, email, role, companyId: company, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token, email };
}
async function member(company: string, permissions: string[]) {
  const who = await person(company, "STAFF");
  const role = await prisma.role.create({ data: { name: oid(), companyId: company, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: who.user, companyId: company, jobTitle: "Clerk", department: "Ops", loginCode: oid().slice(0, 8), roleId: role.id } as any });
  return who;
}
async function store(settings?: Record<string, any>) {
  const id = oid();
  const owner = await person(id, "ADMIN");
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: id }, name: "Shows", slug: `s${id}`, category: "Event & Ticketing", contactEmail: "s@example.com", userId: { $oid: owner.user } }],
  });
  if (settings) {
    const saved = await prisma.paymentSettings.create({ data: settings as any });
    await prisma.$runCommandRaw({ update: "Company", updates: [{ q: { _id: { $oid: id } }, u: { $set: { paymentSettingsId: { $oid: saved.id } } } }] });
  }
  return {
    id,
    owner,
    manager: await member(id, ["services.view", "services.manage"]),
    gate: await member(id, ["services.view"]),
    finance: await member(id, ["orders.view", "orders.refund", "finance.view", "finance.transactions"]),
    till: await member(id, ["pos.access"]),
  };
}

async function call(handler: any, method: string, path: string, who: Who | null, body?: any, params: any = {}, headers: any = {}) {
  const req = new NextRequest(`http://localhost${path}`, {
    method,
    ...(body !== undefined ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
    // One address per request, so the rate limit is not what is being tested.
    headers: { "Content-Type": "application/json", "x-forwarded-for": `10.${randomBytes(3).join(".")}`, ...(who ? { authorization: `Bearer ${who.token}` } : {}), ...headers },
  });
  const res = await handler(req, { params: Promise.resolve(params) }, { params: Promise.resolve(params) });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status as number, text, json };
}

type Store = Awaited<ReturnType<typeof store>>;
async function newEvent(s: Store, fields: any = {}, tiers: any[] = [{ price: 1000, quantityTotal: 10 }]) {
  const made = await call(eventsApi.POST, "POST", "/api/admin/events", s.manager, {
    title: "Concert", startDateTime: new Date(Date.now() + 10 * DAY), location: "Hall", eventStatus: "SCHEDULED", ...fields,
  });
  assert.equal(made.status, 201, made.text);
  const id = made.json.data.id as string;
  const tickets: string[] = [];
  for (const tier of tiers) {
    const t = await call(tiersApi.POST, "POST", `/api/admin/events/${id}/tickets`, s.manager, { name: "Regular", ticketType: "REGULAR", ...tier }, { id });
    assert.equal(t.status, 201, t.text);
    tickets.push(t.json.data.data.id);
  }
  return { id, tickets };
}
async function buy(event: { id: string; tickets: string[] }, options: any = {}) {
  const { who = null, quantity = 1, tickets, method = "ghuba", email, ...rest } = options;
  const res = await call(checkoutApi.POST, "POST", "/api/events/checkout", who, {
    eventId: event.id,
    buyer: { name: "Jane Doe", email: email || `${oid()}@example.com` },
    tickets: tickets || [{ ticketId: event.tickets[0], quantity }],
    paymentMethod: method,
    paymentData: { mpesaPhone: "254700000000" },
    ...rest,
  }, {}, { "Idempotency-Key": oid() });
  return { ...res, reference: res.json?.data?.checkoutReference as string, token: res.json?.data?.orderToken as string };
}
const look = (token: string) => call(orderApi.GET, "GET", `/api/events/orders?token=${encodeURIComponent(token)}`, null);
async function hook(event: string, data: any, secret = "platform-test-secret") {
  const body = JSON.stringify({ event, data });
  return call(paystackHook.POST, "POST", "/api/webhooks/paystack", null, body, {}, { "x-paystack-signature": createHmac("sha512", secret).update(body).digest("hex") });
}
const charge = (reference: string, amount: number, extra: any = {}) => ({ id: `P-${reference}`, reference, amount: amount * 100, status: "success", ...extra });
const order = (reference: string) => prisma.eventTicketPurchase.findMany({ where: { checkoutReference: reference }, include: { attendees: true }, orderBy: { id: "asc" } });
const sold = async (ticketId: string) => (await prisma.eventTicket.findUniqueOrThrow({ where: { id: ticketId } })).quantitySold;
const scan = (who: Who, code: string, eventId?: string) => call(scanApi.POST, "POST", "/api/admin/check-in/scan", who, { code, eventId });
const decide = (who: Who, id: string, status: string) => call(decideApi.PUT, "PUT", `/api/admin/event-orders/${id}/status`, who, { status }, { id });
const alerts = (companyId: string, eventType: string) => prisma.notification.findMany({ where: { companyId, eventType }, include: { recipients: true } });
/** Messages and alerts are sent after the response. */
async function until(what: string, ready: () => Promise<boolean> | boolean) {
  for (let i = 0; i < 60; i++) {
    if (await ready()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`never happened: ${what}`);
}
async function paidOrder(event: { id: string; tickets: string[] }, options: any = {}) {
  const b = await buy(event, options);
  assert.equal(b.status, 201, b.text);
  assert.equal((await hook("charge.success", charge(b.reference, b.json.data.totalAmount))).status, 200);
  return { ...b, purchases: await order(b.reference) };
}

const only = new RegExp(process.argv.slice(2).find((a) => !a.startsWith("-")) || ".");
let passed = 0;
let failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  if (!only.test(name)) return;
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${String(e?.message || e).slice(0, 400)} ${String(e?.stack).split("\n").find((l) => l.includes("workflows.test")) || ""}`);
  }
}

async function main() {
  // Loaded on first use by the handlers. Compiling them inside a request would run into its time limit.
  await Promise.all([import("../lib/company-fetcher"), import("../lib/route-access"), import("../lib/email/emailService")]);
  const s = await store();
  const other = await store();
  await call(eventsApi.GET, "GET", "/api/admin/events", s.owner);
  await call(eventsApi.POST, "POST", "/api/admin/events", s.owner, { title: "Warm-up", startDateTime: new Date() });

  // WORKFLOW 1: publication
  await check("publish: only published, public events without the joining link reach customers", async () => {
    const shop = await store();
    const live = await newEvent(shop, { title: "Live", onlineMeetingLink: "https://meet.test/secret" });
    await newEvent(shop, { title: "Draft", eventStatus: "DRAFT" });
    await newEvent(shop, { title: "Staff only", audience: "STAFF" });
    await newEvent(shop, { title: "Over", startDateTime: new Date(Date.now() - 5 * DAY) });
    const shown = await prisma.event.findMany({ where: upcomingEventWhere(shop.id) });
    assert.deepEqual(shown.map((e) => e.id), [live.id]);
    assert.ok(!JSON.stringify(shown.map(toPublicEvent)).includes("meet.test"));
    const home = await prisma.company.findUniqueOrThrow({ where: { id: shop.id }, include: pageDataInclude() });
    assert.ok(!JSON.stringify((home as any).events).match(/meet\.test|Draft|Staff only/), "home page data");
  });
  await check("publish: an event that asks for registration gets a ticket to register with", async () => {
    const e = await newEvent(s, { isRegistrationRequired: true, maxCapacity: 40 }, []);
    const tiers = await prisma.eventTicket.findMany({ where: { eventId: e.id } });
    assert.deepEqual(tiers.map((t) => [t.price, t.quantityTotal]), [[0, 40]]);
    const draft = await newEvent(s, { isPaid: true, price: 500, maxCapacity: 5, eventStatus: "DRAFT" }, []);
    assert.equal(await prisma.eventTicket.count({ where: { eventId: draft.id } }), 0);
    await call(eventApi.PATCH, "PATCH", `/api/admin/events/${draft.id}`, s.manager, { eventStatus: "SCHEDULED" }, { id: draft.id });
    assert.equal((await prisma.eventTicket.findFirstOrThrow({ where: { eventId: draft.id } })).price, 500);
  });
  await check("publish: terms, refund policy, programme and edits are saved", async () => {
    const e = await newEvent(s, { terms: "Be kind", refundPolicy: "Up to a day before", schedule: [{ time: "18:00", title: "Doors", speaker: "" }, { time: "1", title: " " }] });
    const saved = await prisma.event.findUniqueOrThrow({ where: { id: e.id } });
    assert.deepEqual([saved.terms, saved.refundPolicy, (saved.schedule as any[]).length], ["Be kind", "Up to a day before", 1]);
    const bad = await call(tierApi.PATCH, "PATCH", `/api/admin/tickets/${e.tickets[0]}`, s.manager, { minPerOrder: 5, maxPerOrder: 2 }, { id: e.tickets[0] });
    assert.equal(bad.status, 400);
  });

  // WORKFLOW 2: buying and paying
  await check("buy: drafts, ended, cancelled, staff-only and hidden tickets are not for sale", async () => {
    const refused = async (fields: any, tier: any = {}) => (await buy(await newEvent(s, fields, [{ price: 100, quantityTotal: 5, ...tier }]))).status;
    assert.equal(await refused({ eventStatus: "DRAFT" }), 404);
    assert.equal(await refused({ audience: "STAFF" }), 404);
    assert.equal(await refused({ eventStatus: "CANCELLED" }), 400);
    assert.equal(await refused({ startDateTime: new Date(Date.now() - 3 * DAY) }), 400);
    assert.equal(await refused({}, { isVisible: false }), 400);
    assert.equal(await refused({}, { isActive: false }), 400);
    assert.equal(await refused({}, { salesStartDate: new Date(Date.now() + DAY) }), 400);
    assert.equal(await refused({}, { salesEndDate: new Date(Date.now() - DAY) }), 400);
    assert.equal(await refused({}, { minPerOrder: 2 }), 400);
  });
  await check("buy: limits hold, also when a ticket type is listed twice", async () => {
    const e = await newEvent(s, {}, [{ price: 100, quantityTotal: 50, maxPerOrder: 2 }]);
    assert.equal((await buy(e, { quantity: 3 })).status, 400);
    const line = { ticketId: e.tickets[0], quantity: 2 };
    assert.equal((await buy(e, { tickets: [line, line] })).status, 400);
    assert.equal(await sold(e.tickets[0]), 0);
  });
  await check("buy: many people wanting the last tickets never oversell", async () => {
    const e = await newEvent(s, {}, [{ price: 0, ticketType: "FREE", quantityTotal: 5 }]);
    const results = await Promise.all(Array.from({ length: 15 }, () => buy(e)));
    assert.equal(results.filter((r) => r.status === 201).length, 5, results.map((r) => r.status).join());
    assert.equal(await sold(e.tickets[0]), 5);
    assert.equal(await prisma.eventTicketAttendee.count({ where: { eventId: e.id } }), 5);
  });
  await check("buy: the event's own capacity counts across ticket types", async () => {
    const e = await newEvent(s, { isRegistrationRequired: true, maxCapacity: 3 }, []);
    const vip = await call(tiersApi.POST, "POST", "/x", s.manager, { name: "VIP", ticketType: "VIP", price: 0, quantityTotal: 3 }, { id: e.id });
    const [first] = await prisma.eventTicket.findMany({ where: { eventId: e.id, name: "General Admission" } });
    assert.equal((await buy({ id: e.id, tickets: [first.id] }, { quantity: 2 })).status, 201);
    assert.equal((await buy({ id: e.id, tickets: [vip.json.data.data.id] }, { quantity: 2 })).status, 409);
    assert.equal((await buy({ id: e.id, tickets: [vip.json.data.data.id] }, { quantity: 1 })).status, 201);
  });
  await check("buy: customers cannot claim a counter payment, hold seats on a promise, or name another buyer", async () => {
    const e = await newEvent(s);
    const customer = await person(s.id, "CONSUMER");
    for (const method of ["cash", "card", "pos", "cod", "pickupatshop"]) {
      assert.equal((await buy(e, { method })).status, 401, method);
      assert.equal((await buy(e, { method, who: customer })).status, 403, method);
      assert.equal((await buy(e, { method, who: other.till })).status, 403, method);
    }
    assert.equal((await buy(e, { method: "made-up" })).status, 400);
    assert.equal(await sold(e.tickets[0]), 0);
    const mine = await buy(e, { who: customer, buyer: { id: s.owner.user, name: "Jane", email: customer.email } });
    assert.equal((await order(mine.reference))[0].buyerId, customer.user);
  });
  await check("buy: the counter sells valid tickets and records who sold them", async () => {
    const e = await newEvent(s);
    const b = await buy(e, { method: "cash", who: s.till, quantity: 2 });
    assert.equal(b.status, 201, b.text);
    const [p] = await order(b.reference);
    assert.deepEqual([p.paymentStatus, p.operatorId, p.collectedBy, p.attendees.length], ["PAID", s.till.user, "STORE", 2]);
  });
  await check("buy: a gateway that cannot start the payment gives the seats back", async () => {
    const e = await newEvent(s);
    gatewayDown = true;
    const b = await buy(e, { quantity: 4 }).finally(() => { gatewayDown = false; });
    assert.equal(b.status, 502, b.text);
    assert.equal(await sold(e.tickets[0]), 0);
  });

  await check("pay: a paid order issues tickets once, tells the buyer once and the store once", async () => {
    const e = await newEvent(s, {}, [{ price: 1000, quantityTotal: 10 }, { name: "VIP", ticketType: "VIP", price: 3000, quantityTotal: 5 }]);
    const email = `${oid()}@example.com`;
    const b = await buy(e, { email, tickets: [{ ticketId: e.tickets[0], quantity: 2 }, { ticketId: e.tickets[1], quantity: 1 }] });
    assert.equal(b.json.data.totalAmount, 5000);
    const before = await look(b.token);
    assert.deepEqual([before.json.data.status, before.json.data.tickets.length], ["PENDING", 0], "no codes before payment");
    await Promise.all([1, 2, 3].map(() => hook("charge.success", charge(b.reference, 5000))));
    const rows = await order(b.reference);
    assert.deepEqual(rows.map((p) => p.paymentStatus), ["PAID", "PAID"]);
    assert.deepEqual([await sold(e.tickets[0]), await sold(e.tickets[1])], [2, 1]);
    const after = await look(b.token);
    assert.equal(after.json.data.tickets.length, 3);
    assert.equal(new Set(after.json.data.tickets.map((t: any) => t.code)).size, 3);
    await until("the buyer's message", () => sent.some((m) => m.to === email));
    await until("the store's alert", async () => (await alerts(s.id, "EVENT_TICKETS_SOLD")).some((a) => a.message.includes(b.reference)));
    await new Promise((r) => setTimeout(r, 300));
    const mail = sent.filter((m) => m.to === email);
    assert.equal(mail.length, 1);
    assert.ok(mail[0].text.includes("/events/trackorder?token="));
    assert.equal((await alerts(s.id, "EVENT_TICKETS_SOLD")).filter((a) => a.message.includes(b.reference)).length, 1);
  });
  await check("pay: M-Pesa is settled on Safaricom's answer, and a refusal gives the seats back", async () => {
    const shop = await store({ isMpesaEnabled: true, isGhubaEnabled: false, mpesaConsumerKey: "k", mpesaConsumerSecret: "c", mpesaShortcode: "test", mpesaPasskey: "p" });
    const e = await newEvent(shop);
    const say = (id: string) => processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: id, ResultCode: 0, CallbackMetadata: { Item: [{ Name: "MpesaReceiptNumber", Value: "R1" }] } } } }, { attempts: 1 });
    const good = await buy(e, { method: "mpesa", quantity: 2 });
    assert.equal(good.status, 201, good.text);
    const prompt = lastPrompt;
    await say(prompt);
    assert.equal((await order(good.reference))[0].paymentStatus, "PENDING", "a callback alone proves nothing");
    safaricom.set(prompt, "0");
    await say(prompt);
    const [p] = await order(good.reference);
    assert.deepEqual([p.paymentStatus, p.collectedBy, p.transactionId], ["PAID", "STORE", "R1"]);
    const bad = await buy(e, { method: "mpesa" });
    safaricom.set(lastPrompt, "1032");
    await say(lastPrompt);
    assert.equal((await order(bad.reference))[0].paymentStatus, "CANCELLED");
    assert.equal(await sold(e.tickets[0]), 2);
  });
  await check("pay: opening the ticket page confirms a payment whose webhook never came", async () => {
    const e = await newEvent(s);
    const b = await buy(e);
    paid.set(b.reference, 1000);
    assert.equal((await look(b.token)).json.data.status, "PAID");
  });
  await check("pay: a late payment gets its seats back, or a person is told when they are gone", async () => {
    const e = await newEvent(s, {}, [{ price: 1000, quantityTotal: 2 }]);
    const late = async () => {
      const b = await buy(e, { quantity: 2 });
      assert.equal(b.status, 201, b.text);
      await prisma.eventTicketPurchase.updateMany({ where: { checkoutReference: b.reference }, data: { createdAt: new Date(Date.now() - 3600_000) } });
      await releaseExpiredPendingEventPurchases({ companyId: s.id });
      assert.deepEqual([(await order(b.reference))[0].paymentStatus, await sold(e.tickets[0])], ["CANCELLED", 0]);
      return b;
    };
    const first = await late();
    await hook("charge.success", charge(first.reference, 2000));
    const [p] = await order(first.reference);
    assert.deepEqual([p.paymentStatus, p.attendees[0].checkInStatus, await sold(e.tickets[0])], ["PAID", "PENDING", 2]);
    await decide(s.finance, p.id, "REFUNDED");
    const second = await late();
    await paidOrder(e, { quantity: 2 });
    await hook("charge.success", charge(second.reference, 2000));
    const [q] = await order(second.reference);
    assert.equal(q.paymentStatus, "CANCELLED");
    assert.ok(q.needsAttention);
    assert.equal(await sold(e.tickets[0]), 2, "not oversold");
    assert.ok((await alerts(s.id, "EVENT_PAYMENT_ATTENTION")).some((a) => a.message.includes(second.reference)));
    assert.equal((await decide(s.finance, q.id, "PAID")).status, 409, "no room yet");
    await call(tierApi.PATCH, "PATCH", "/x", s.manager, { quantityTotal: 4 }, { id: e.tickets[0] });
    assert.equal((await decide(s.finance, q.id, "PAID")).status, 200, "room was made");
    assert.equal(await sold(e.tickets[0]), 4);
  });
  await check("pay: too little money issues nothing and tells the store", async () => {
    const e = await newEvent(s);
    const b = await buy(e, { quantity: 2 });
    await hook("charge.success", charge(b.reference, 500));
    const [p] = await order(b.reference);
    assert.equal(p.paymentStatus, "PENDING");
    assert.ok(p.needsAttention?.includes("500"));
  });
  await check("pay: a store's own Paystack account settles its orders and nobody else's", async () => {
    const mine = { isPaystackEnabled: true, isGhubaEnabled: false };
    const a = await store({ ...mine, paystackSecretKey: "secret-a" });
    const b = await store({ ...mine, paystackSecretKey: "secret-b" });
    const forA = await buy(await newEvent(a), { method: "paystack" });
    const forB = await buy(await newEvent(b), { method: "paystack" });
    const forged = await hook("charge.success", charge(forB.reference, 1000, { metadata: { companyId: a.id } }), "secret-a");
    assert.equal(forged.status, 200);
    assert.equal((await order(forB.reference))[0].paymentStatus, "PENDING", "signed by another store");
    await hook("charge.success", charge(forA.reference, 1000, { metadata: { companyId: a.id } }), "secret-a");
    assert.equal((await order(forA.reference))[0].paymentStatus, "PAID");
    assert.equal((await hook("charge.success", charge(forB.reference, 1000), "nonsense")).status, 400);
    // Orders from before the field existed do not have it at all, which is not the same as null.
    await prisma.$runCommandRaw({ update: "EventTicketPurchase", updates: [{ q: { checkoutReference: forB.reference }, u: { $unset: { collectedBy: "" } }, multi: true }] });
    await hook("charge.success", charge(forB.reference, 1000, { metadata: { companyId: b.id } }), "secret-b");
    assert.equal((await order(forB.reference))[0].paymentStatus, "PAID", "an older order still settles");
  });

  // WORKFLOW 3: at the event
  await check("gate: a ticket admits once, however many people scan it", async () => {
    const e = await newEvent(s);
    const { purchases } = await paidOrder(e);
    const code = purchases[0].attendees[0].ticketCode;
    const results = await Promise.all([s.gate, s.manager, s.owner, s.gate, s.manager].map((who) => scan(who, code, e.id)));
    assert.equal(results.filter((r) => r.status === 200).length, 1, results.map((r) => r.status).join());
    const list = await call(attendeesApi.PATCH, "PATCH", "/x", s.manager, { attendeeId: purchases[0].attendees[0].id, checkInStatus: "CHECKED_IN" });
    assert.equal(list.status, 409);
    const board = await getEventDashboardData(s.id, "all");
    assert.ok(board.kpis.checkedInCount >= 1);
  });
  await check("gate: unpaid, wrong-event, other-store and cancelled-event tickets are refused", async () => {
    const e = await newEvent(s);
    const elsewhere = await newEvent(s);
    const unpaid = await buy(e);
    const code = (await order(unpaid.reference))[0].attendees[0].ticketCode;
    assert.equal((await scan(s.gate, code, e.id)).status, 402);
    const good = (await paidOrder(e)).purchases[0].attendees[0].ticketCode;
    assert.equal((await scan(s.gate, good, elsewhere.id)).status, 400);
    assert.equal((await scan(other.gate, good)).status, 404);
    await call(eventApi.PATCH, "PATCH", "/x", s.manager, { eventStatus: "CANCELLED" }, { id: e.id });
    assert.equal((await scan(s.gate, good, e.id)).status, 400);
  });
  await check("gate: only a manager can undo a check-in", async () => {
    const { purchases } = await paidOrder(await newEvent(s));
    const registrationId = purchases[0].attendees[0].id;
    const set = (who: Who, status: string) => call(manualApi.PUT, "PUT", "/api/admin/check-in", who, { registrationId, status });
    assert.equal((await set(s.gate, "CHECKED_IN")).status, 200);
    assert.equal((await set(s.gate, "PENDING")).status, 403);
    assert.equal((await set(s.manager, "PENDING")).status, 200);
    assert.equal((await set(other.manager, "CHECKED_IN")).status, 404);
  });
  await check("staff: assignments, progress and problems reach the right person", async () => {
    const e = await newEvent(s);
    const work = (who: Who, method: "GET" | "POST" | "PATCH", body?: any) => call((staffApi as any)[method], method, `/api/admin/events/${e.id}/staff`, who, body, { id: e.id });
    const duty = { kind: "ASSIGNMENT", userId: s.gate.user, duty: "Main gate", instructions: "Check IDs", time: "17:00" };
    assert.equal((await work(s.gate, "POST", duty)).status, 403);
    assert.equal((await work(s.manager, "POST", { ...duty, userId: other.gate.user })).status, 404);
    const task = await work(s.manager, "POST", duty);
    assert.equal(task.status, 201, task.text);
    const told = (await alerts(s.id, "EVENT_STAFF_ASSIGNED")).find((a) => a.resourceId === e.id)!;
    assert.deepEqual(told.recipients.map((r) => r.userId), [s.gate.user]);
    assert.equal((await work(s.gate, "GET")).json.data.assignments.length, 1);
    assert.equal((await work(s.gate, "PATCH", { taskId: task.json.data.id, status: "COMPLETED" })).status, 200);
    assert.ok((await alerts(s.id, "EVENT_TASK_UPDATED")).some((a) => a.resourceId === e.id));
    assert.equal((await work(s.gate, "POST", { kind: "ISSUE", title: "Scanner broken", urgent: true })).status, 201);
    const issue = (await alerts(s.id, "EVENT_ISSUE_REPORTED")).find((a) => a.resourceId === e.id)!;
    assert.ok(issue.recipients.some((r) => r.userId === s.owner.user));
    const seen = await work(s.manager, "GET");
    assert.equal(seen.json.data.issues.length, 1);
    assert.equal((await work(s.gate, "PATCH", { taskId: seen.json.data.issues[0].id, status: "COMPLETED" })).status, 403);
    assert.equal((await work(other.manager, "GET")).status, 404);
  });

  // WORKFLOW 4: changes
  await check("change: a new time or place reaches ticket holders and staff, other edits do not", async () => {
    const e = await newEvent(s);
    const email = `${oid()}@example.com`;
    await paidOrder(e, { email });
    await until("the ticket message", () => sent.some((m) => m.to === email));
    await call(staffApi.POST, "POST", "/x", s.manager, { kind: "ASSIGNMENT", userId: s.gate.user, duty: "Gate" }, { id: e.id });
    const edit = (body: any) => call(eventApi.PATCH, "PATCH", "/x", s.manager, body, { id: e.id });
    await edit({ description: "New words" });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(sent.filter((m) => m.to === email).length, 1);
    await edit({ location: "Stadium" });
    await until("the change message", () => sent.some((m) => m.to === email && m.text.includes("Stadium")));
    assert.ok((await alerts(s.id, "EVENT_UPDATED")).some((a) => a.resourceId === e.id && a.recipients.some((r) => r.userId === s.gate.user)));
    await call(eventApi.DELETE, "DELETE", "/x", s.manager, undefined, { id: e.id });
    assert.equal((await prisma.event.findUniqueOrThrow({ where: { id: e.id } })).eventStatus, "CANCELLED", "orders are kept");
    await until("the cancellation message", () => sent.some((m) => m.to === email && m.text.includes("has been cancelled")));
  });
  await check("change: buyers are reminded once, and a refused message is retried", async () => {
    const e = await newEvent(s, { startDateTime: new Date(Date.now() + DAY / 2) });
    const email = `bounce${oid()}@example.com`;
    const { reference } = await paidOrder(e, { email });
    await until("a failed attempt", async () => ((await order(reference))[0].customerUpdates as any[])[0].status === "FAILED");
    await queueEventReminders();
    await queueEventReminders();
    const updates = (await order(reference))[0].customerUpdates as any[];
    assert.deepEqual(updates.map((u) => u.event), ["ISSUED", "REMINDER"]);
    await retryTicketUpdates();
    assert.ok(((await order(reference))[0].customerUpdates as any[])[0].attempts >= 2);
  });

  // WORKFLOW 5: refunds
  await check("refund: asked for, decided, and the ticket stops working", async () => {
    const e = await newEvent(s);
    const { token, purchases, reference } = await paidOrder(e, { quantity: 2 });
    const ask = () => call(orderApi.POST, "POST", "/api/events/orders", null, { token, action: "requestRefund", reason: "Ill" });
    assert.equal((await ask()).status, 200);
    assert.equal((await ask()).status, 409);
    assert.ok((await alerts(s.id, "EVENT_REFUND_REQUESTED")).some((a) => a.message.includes(reference)));
    const open = await call(ordersApi.GET, "GET", "/api/admin/event-orders?status=REFUND_REQUESTED", s.finance);
    assert.ok(open.json.data.orders.some((o: any) => o.checkoutReference === reference && o.refundReason === "Ill"));
    assert.equal((await decide(s.gate, purchases[0].id, "REFUNDED")).status, 403);
    assert.equal((await decide(s.finance, purchases[0].id, "DECLINE_REFUND")).status, 200);
    assert.equal((await scan(s.gate, purchases[0].attendees[0].ticketCode)).status, 200, "still valid");
    const revenue = async () => (await getEventDashboardData(s.id, "all")).kpis;
    const before = await revenue();
    const results = await Promise.all([1, 2, 3].map(() => decide(s.finance, purchases[0].id, "REFUNDED")));
    assert.ok(results.every((r) => r.status === 200), results.map((r) => r.text).join());
    const after = await revenue();
    assert.equal(before.netTicketRevenue - after.netTicketRevenue, 2000);
    assert.equal(after.refundedAmount - before.refundedAmount, 2000);
    assert.equal(await sold(e.tickets[0]), 0, "seats given back once");
    assert.equal((await scan(s.gate, purchases[0].attendees[1].ticketCode)).status, 400);
    assert.equal((await decide(s.finance, purchases[0].id, "PAID")).status, 409);
    assert.equal((await look(token)).json.data.tickets.length, 0);
  });
  await check("refund: one made at the gateway is followed, a part refund is not", async () => {
    const e = await newEvent(s);
    const { reference } = await paidOrder(e, { quantity: 2 });
    await hook("refund.processed", { transaction_reference: reference, amount: 50000, id: 1 });
    let [p] = await order(reference);
    assert.deepEqual([p.paymentStatus, Boolean(p.needsAttention)], ["PAID", true]);
    await hook("refund.processed", { transaction_reference: reference, amount: 200000, id: 2 });
    [p] = await order(reference);
    assert.deepEqual([p.paymentStatus, await sold(e.tickets[0])], ["REFUNDED", 0]);
  });

  await check("refund: ticket money reaches the store's balance less 5%, and a gateway refund takes it back", async () => {
    const shop = await store();
    const e = await newEvent(shop);
    const balance = async () => (await prisma.storeSettlementBalance.findUnique({ where: { companyId: shop.id } }))?.availableBalance ?? 0;
    const refund = (reference: string, amount: number, id: string) => reconcileEventTicketRefund({ references: [reference], amount, refundId: id });

    const a = await buy(e, { quantity: 2 });
    await Promise.all([1, 2, 3].map(() => hook("charge.success", charge(a.reference, 2000))));
    assert.equal(await balance(), 1900, "credited once");

    const b = await buy(e);
    const [marked] = await order(b.reference);
    assert.equal((await decide(shop.finance, marked.id, "PAID")).status, 200);
    assert.equal(await balance(), 1900, "marking an order paid creates no money");
    await reconcileEventTicketPayment({ references: [b.reference], status: "PAID", paidAmount: 1000, companyId: shop.id });
    assert.equal(await balance(), 1900, "nor does the store's own account");
    await hook("charge.success", charge(b.reference, 1000));
    await hook("charge.success", charge(b.reference, 1000));
    assert.equal(await balance(), 2850, "the real payment does, once");

    const short = await buy(e, { quantity: 2 });
    await hook("charge.success", charge(short.reference, 500));
    assert.equal(await balance(), 2850, "nothing before tickets are issued");
    assert.equal((await decide(shop.finance, (await order(short.reference))[0].id, "PAID")).status, 200);
    assert.equal(await balance(), 3325, "then only what was received");

    await refund(a.reference, 500, "r1");
    await refund(a.reference, 500, "r1");
    assert.deepEqual([await balance(), (await order(a.reference))[0].paymentStatus], [2850, "PAID"], "a part, once");
    await refund(a.reference, 1500, "r2");
    assert.deepEqual([await balance(), (await order(a.reference))[0].paymentStatus], [1425, "REFUNDED"]);
    assert.equal((await decide(shop.finance, marked.id, "REFUNDED")).status, 200);
    assert.equal(await balance(), 1425, "a refund staff record is paid by the store");
    await refund(b.reference, 1000, "r3");
    assert.equal(await balance(), 475, "unless the gateway sends it back");
  });

  // WORKFLOW 6: access
  await check("access: each role reaches its own work, and no store another's", async () => {
    const e = await newEvent(s);
    const { purchases, reference } = await paidOrder(e);
    const list = (who: Who | null) => call(ordersApi.GET, "GET", "/api/admin/event-orders", who);
    assert.equal((await list(null)).status, 401);
    assert.equal((await list(s.gate)).status, 403);
    assert.equal((await list(s.finance)).status, 200);
    assert.ok(!(await list(other.finance)).text.includes(reference));
    assert.equal((await decide(other.finance, purchases[0].id, "REFUNDED")).status, 404);
    const create = { title: "X", startDateTime: new Date(Date.now() + DAY) };
    assert.equal((await call(eventsApi.POST, "POST", "/api/admin/events", s.gate, create)).status, 403);
    assert.equal((await call(eventsApi.POST, "POST", "/api/admin/events", await person(s.id, "CONSUMER"), create)).status, 403);
    assert.equal((await call(eventApi.PATCH, "PATCH", "/x", other.manager, { title: "Mine" }, { id: e.id })).status, 404);
    assert.equal((await call(tiersApi.POST, "POST", "/x", other.manager, { name: "T", ticketType: "VIP", price: 1, quantityTotal: 1 }, { id: e.id })).status, 404);
  });
  await check("access: a ticket link cannot be guessed, changed or used for another order", async () => {
    const b = await buy(await newEvent(s));
    assert.equal((await look("")).status, 401);
    assert.equal((await look(b.token.slice(0, -2) + "xx")).status, 401);
    const [payload, sig] = b.token.split(".");
    const changed = Buffer.from(Buffer.from(payload, "base64url").toString().replace(/EVT-./, "EVT-Z")).toString("base64url");
    assert.equal((await look(`${changed}.${sig}`)).status, 401);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed || passed === 0 ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
