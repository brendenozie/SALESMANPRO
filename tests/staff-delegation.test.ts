/**
 * tests/staff-delegation.test.ts
 *
 * A staff member with staff, role or payroll permissions must not use them to gain rights, and one with
 * finance permissions must not skip the approval rules. Riders see only their own deliveries, and only
 * clinical staff read clinical notes. Through the real handlers and a real database. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/delegation_test?replicaSet=rs0" npm run test:staff-delegation
 *
 * Pass a pattern to run some groups only, e.g. "^(roles|staff)", so they can run side by side on separate databases.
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
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import { EmailService } from "../lib/email/emailService";
import * as staffApi from "../app/api/admin/staff/route";
import * as memberApi from "../app/api/admin/staff/[id]/route";
import * as inviteApi from "../app/api/admin/staff/invite/route";
import * as rolesApi from "../app/api/admin/roles/route";
import * as roleApi from "../app/api/admin/roles/[id]/route";
import * as pinApi from "../app/api/admin/share-login-code/route";
import * as salaryApi from "../app/api/admin/payroll/update-salary/route";
import * as leaveApi from "../app/api/admin/leave/route";
import * as expensesApi from "../app/api/admin/expenses/route";
import * as expenseApi from "../app/api/admin/expenses/[id]/route";
import * as journalsApi from "../app/api/admin/finance/journals/route";
import * as billsApi from "../app/api/admin/procurement/bills/route";
import * as invoiceApi from "../app/api/admin/invoices/[id]/route";
import * as batchApi from "../app/api/admin/fees/batch-apply/route";
import * as contentApi from "../app/api/admin/[slug]/content-finance/route";
import * as deliveriesApi from "../app/api/admin/deliveries/route";
import * as deliveryApi from "../app/api/admin/deliveries/[deliveryId]/route";
import * as handoverApi from "../app/api/admin/deliveries/[deliveryId]/verify-handover/route";
import * as deliveryStatusApi from "../app/api/admin/deliveries/[deliveryId]/status/route";
import * as emrApi from "../app/api/admin/health-emr/route";
import * as rxApi from "../app/api/admin/prescriptions/route";
import * as patientsApi from "../app/api/admin/patients/route";
import * as clinicSettingsApi from "../app/api/admin/health-settings/route";
import * as threadsApi from "../app/api/admin/email/threads/route";
import * as clientsApi from "../app/api/admin/clients/route";
import * as contactsApi from "../app/api/admin/contacts/search/route";
import * as consumerApi from "../app/api/admin/consumers/[consumerId]/route";
import * as broadcastApi from "../app/api/admin/marketing/email/broadcast/route";
import * as offersApi from "../app/api/admin/offers/route";
import * as nextAuth from "next-auth/next";
import * as grantApi from "../app/api/admin/entitlements/grant/route";
import * as assetsApi from "../app/api/admin/digital-assets/route";
import * as locationApi from "../app/api/admin/locations/[id]/route";
import * as siteCategoriesApi from "../app/api/admin/site-categories/route";
import * as attendeesApi from "../app/api/admin/attendees/route";
import * as eventAttendeesApi from "../app/api/admin/event-attendees/route";
import * as scanApi from "../app/api/admin/check-in/scan/route";
import * as ticketOrderApi from "../app/api/admin/event-orders/[id]/status/route";
import * as travelUserApi from "../app/api/admin/travel-users/[userId]/route";
import * as travelBookingApi from "../app/api/admin/travel-bookings/[bookingId]/route";
import * as travelBoardApi from "../app/api/admin/dashboard/travel/[slug]/route";
import * as shopBoardApi from "../app/api/admin/dashboard/ecommerce/[slug]/route";
import * as projectsApi from "../app/api/admin/projects/route";
import * as projectApi from "../app/api/admin/projects/[id]/route";
import * as projectBulkApi from "../app/api/admin/projects/bulk/route";
import * as projectMemberApi from "../app/api/admin/project-members/[id]/route";
import * as impactApi from "../app/api/admin/nonprofit/impact/route";
import * as orgProfileApi from "../app/api/admin/nonprofit/profile/route";
import * as orgReportsApi from "../app/api/admin/nonprofit/reports/route";
import * as volunteersApi from "../app/api/admin/nonprofit/volunteers/route";
import * as listingApi from "../app/api/admin/my-market-place/[id]/route";
import * as ghubaListingApi from "../app/api/admin/marketplace-gh/[id]/route";
import * as calendarApi from "../app/api/admin/calendar-services/route";
import * as storeAnalyticsApi from "../app/api/admin/[slug]/analytics/route";
import * as myCoursesApi from "../app/api/member/my-courses/route";
import * as myProgramsApi from "../app/api/member/my-programs/route";
import * as subApproveApi from "../app/api/admin/subscriptions-payments/[id]/approve/route";
import * as subRejectApi from "../app/api/admin/subscriptions-payments/[id]/reject/route";
import * as subActionsApi from "../app/api/admin/subscriptions-companies/[id]/actions/route";
import * as subCreateApi from "../app/api/admin/subscriptions-companies/route";
import * as storePaymentApi from "../app/api/admin/checkout-store-payments/[id]/route";
import { TillPaymentService } from "../lib/payments/tillService";
import { PLATFORM_COMPANY_ID } from "../lib/subscriptions/approval";
import { settleMpesaPayment, recheckPendingMpesaPayments } from "../lib/subscriptions/settleMpesaPayment";
import { recordMpesaPrompt } from "../lib/payments/mpesaPrompt";
import { handleDarajaWebhookCallback, getStkTransactionStatus } from "../lib/pos/mpesaService";
import { processMpesaCallback, recheckOpenMpesaPrompts } from "../lib/whatsapp/payments/mpesaCallbackHandler";
import { startPlatformPurchase } from "../lib/subscriptions/platformPurchase";
import * as subCallbackApi from "../app/api/subscriptions/mpesa/callback/route";
import * as plansApi from "../app/api/plans/route";
import * as rosterApi from "../app/api/admin/departments/roster/route";

// Plan limits are not under test.
Object.assign(require("../lib/subscriptions/enforce-limits"), {
  enforceStaffLimit: async () => ({ allowed: true }),
  enforceSalesAgentLimit: async () => ({ allowed: true }),
});
(EmailService as any).sendEmail = async () => ({ success: true });
const oid = () => randomBytes(12).toString("hex");

async function person(company: string, role: string) {
  const user = oid();
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name: role, email: `${user}@example.com`, role, isActive: true, authVersion: 1, companyId: { $oid: company } }],
  });
  const token = await encode({ token: { id: user, sub: user, role, companyId: company, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token, email: `${user}@example.com` };
}
async function role(company: string, permissions: string[]) {
  return (await prisma.role.create({ data: { name: oid(), companyId: company, permissions } as any })).id;
}
async function member(company: string, permissions: string[] | null, userRole = "STAFF") {
  const p = await person(company, userRole);
  const roleId = permissions ? await role(company, permissions) : undefined;
  const profile = await prisma.staffProfile.create({
    data: { userId: p.user, companyId: company, jobTitle: "Clerk", department: "Ops", loginCode: oid().slice(0, 8), salary: 100, ...(roleId ? { roleId } : {}) } as any,
  });
  return { ...p, id: profile.id, pin: profile.loginCode!, roleId: roleId! };
}
async function store() {
  const id = oid();
  const owner = await person(id, "ADMIN");
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: id }, name: "S", slug: `s${id}`, category: "Retail", contactEmail: "s@example.com", userId: { $oid: owner.user } }],
  });
  const ownerProfile = await prisma.staffProfile.create({ data: { userId: owner.user, companyId: id, jobTitle: "Owner", department: "Ops", loginCode: oid().slice(0, 8) } as any });
  return {
    id,
    owner: { ...owner, id: ownerProfile.id },
    admin: await member(id, null, "ADMIN"),
    hr: await member(id, ["staff.view", "staff.create", "staff.edit", "staff.delete", "staff.assign_roles", "roles.manage", "payroll.view", "payroll.manage"]),
    accountant: await member(id, ["finance.view", "finance.approve"]),
    clerk: await member(id, ["staff.view"]),
  };
}

async function call(handler: any, method: string, path: string, who: { token: string }, body?: any, id?: string) {
  const req = new NextRequest(`http://localhost/api/admin/${path}`, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
    headers: { "Content-Type": "application/json", authorization: `Bearer ${who.token}` },
  });
  const res = await handler(req, { params: Promise.resolve(id ? { id } : {}) }, { params: Promise.resolve(id ? { id } : {}) });
  const text = await res.text();
  return { status: res.status as number, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
}
const put = (who: any, target: { id: string }, body: any) => call(memberApi.PUT, "PUT", `staff/${target.id}`, who, body, target.id);

let failed = 0;
let passed = 0;
/** Stands in for Safaricom: checkout id to result code ("code@shortcode" when one account only may ask), "error" for an API error, "down" when unreachable. */
const safaricom = new Map<string, string>();
for (const key of ["CONSUMER_KEY", "CONSUMER_SECRET", "SHORTCODE", "PASSKEY"]) process.env[`MPESA_${key}`] = process.env[`MPESA_LIVE_${key}`] = "test";
process.env.MPESA_BASE_URL = process.env.MPESA_LIVE_BASE_URL = "https://api.safaricom.co.ke";
const realFetch = global.fetch;
global.fetch = (async (input: any, init?: any) => {
  const url = String(input?.url || input);
  if (!url.includes("safaricom")) return realFetch(input, init);
  if (url.includes("/oauth/")) return Response.json({ access_token: "t" });
  const asked = JSON.parse(init.body);
  const [answer, account] = (safaricom.get(asked.CheckoutRequestID) ?? "error").split("@");
  const says = account && account !== asked.BusinessShortCode ? "error" : answer;
  if (says === "down") throw new Error("unreachable");
  return says === "error" ? Response.json({ errorCode: "500.001.1001", errorMessage: "Processing" }, { status: 500 }) : Response.json({ ResultCode: says, ResultDesc: "answer" });
}) as any;

const only = new RegExp(process.argv.slice(2).find((a) => !a.startsWith("-")) || ".");
async function check(name: string, fn: () => Promise<void>) {
  if (!only.test(name)) return;
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${String(e?.message || e).slice(0, 300)}`);
  }
}

async function main() {
  const s = await store();
  const other = await store();
  const powerful = await role(s.id, ["finance.approve", "settings.company"]);

  await check("roles: only permissions you hold can be put in a role", async () => {
    assert.equal((await call(rolesApi.POST, "POST", "roles", s.hr, { name: oid(), permissions: ["finance.approve"] })).status, 403);
    assert.equal((await call(rolesApi.POST, "POST", "roles", s.hr, { name: oid(), templateKey: "accountant", permissions: [] })).status, 403);
    assert.equal((await call(rolesApi.POST, "POST", "roles", s.hr, { name: oid(), permissions: ["staff.view"] })).status, 201);
    assert.equal((await call(rolesApi.POST, "POST", "roles", s.admin, { name: oid(), permissions: ["finance.approve"] })).status, 201);
  });
  await check("roles: your own role cannot be widened, nor a stronger one edited or deleted", async () => {
    const patch = (id: string, body: any, who: any = s.hr) => call(roleApi.PATCH, "PATCH", `roles/${id}`, who, body, id);
    assert.equal((await patch(s.hr.roleId, { permissions: ["staff.view", "settings.company"] })).status, 403);
    assert.equal((await patch(powerful, { name: "X" })).status, 403);
    assert.equal((await call(roleApi.DELETE, "DELETE", `roles/${powerful}`, s.hr, undefined, powerful)).status, 403);
    assert.equal((await patch(powerful, { description: "ok" }, s.owner)).status, 200);
  });
  await check("staff: nobody gets more than the person assigning has", async () => {
    assert.equal((await put(s.hr, s.clerk, { roleId: powerful })).status, 403);
    assert.equal((await put(s.hr, s.clerk, { grantedPermissions: ["finance.approve"] })).status, 403);
    assert.equal((await put(s.hr, s.clerk, { grantedPermissions: ["payroll.view"] })).status, 200);
    assert.equal((await put(s.hr, s.hr, { grantedPermissions: ["staff.view"] })).status, 403, "own access");
    assert.equal((await put(s.admin, s.clerk, { grantedPermissions: ["finance.approve"] })).status, 200);
  });
  await check("staff: a job title or POS role cannot bring rights in by the back door", async () => {
    const plain = await member(s.id, null);
    assert.equal((await put(s.hr, plain, { jobTitle: "Accountant", posRole: "NONE" })).status, 403);
    assert.equal((await put(s.hr, plain, { posRole: "MANAGER" })).status, 403);
    assert.equal((await put(s.hr, plain, { jobTitle: "Clerk 2" })).status, 200);
  });
  await check("staff: new accounts and invitations follow the same rule", async () => {
    const add = (body: any, who: any = s.hr) => call(staffApi.POST, "POST", "staff", who, { name: "N", email: `${oid()}@example.com`, jobTitle: "Clerk", department: "Ops", ...body });
    const email = `${oid()}@example.com`;
    assert.equal((await add({ role: "ADMIN", email })).status, 403);
    assert.equal(await prisma.user.count({ where: { email } }), 0, "no account is left behind");
    assert.equal((await add({ roleId: powerful })).status, 403);
    assert.equal((await add({ jobTitle: "Store Manager", posRole: "MANAGER" })).status, 403);
    assert.equal((await add({ email: other.clerk.email })).status, 403, "another company's person");
    const fine = await add({});
    assert.equal(fine.status, 201, fine.text);
    const invite = (body: any) => call(inviteApi.POST, "POST", "staff/invite", s.hr, { email: `${oid()}@example.com`, name: "N", jobTitle: "Clerk", department: "Ops", ...body });
    assert.equal((await invite({ grantedPermissions: ["settings.company"] })).status, 403);
    assert.equal((await invite({ roleId: powerful })).status, 403);
    const sent = await invite({});
    assert.equal(sent.status, 201, sent.text);
  });
  await check("accounts: a stronger person's email and PIN are out of reach", async () => {
    for (const target of [s.accountant, s.admin, s.owner]) {
      assert.equal((await put(s.hr, target, { email: `${oid()}@example.com` })).status, 403);
      const pin = await call(pinApi.POST, "POST", "share-login-code", s.hr, { targetType: "STAFF", targetId: target.id, email: "me@example.com" });
      assert.equal(pin.status, 403, pin.text);
    }
    const junior = await member(s.id, ["staff.view"]);
    assert.equal((await put(s.hr, junior, { email: `${oid()}@example.com` })).status, 200);
    assert.equal((await put(s.admin, s.owner, { email: `${oid()}@example.com` })).status, 403, "the owner's email");
    const list = await call(staffApi.GET, "GET", "staff", s.hr);
    assert.equal(list.status, 200);
    assert.ok(!list.text.includes(s.accountant.pin), "the list hides PINs");
    assert.ok((await call(staffApi.GET, "GET", "staff", s.owner)).text.includes(s.accountant.pin));
  });
  await check("status: admins cannot be suspended or deleted by staff, nor can you act on yourself", async () => {
    assert.equal((await put(s.hr, s.admin, { suspend: true })).status, 403);
    assert.equal((await call(memberApi.DELETE, "DELETE", `staff/${s.owner.id}`, s.admin, undefined, s.owner.id)).status, 403);
    assert.equal((await call(memberApi.DELETE, "DELETE", `staff/${s.hr.id}`, s.hr, undefined, s.hr.id)).status, 403);
    assert.equal((await put(s.hr, s.accountant, { suspend: true, suspendedReason: "R" })).status, 200);
  });
  await check("status: deleting works, and payroll history survives it", async () => {
    const remove = (t: any) => call(memberApi.DELETE, "DELETE", `staff/${t.id}`, s.hr, undefined, t.id);
    const [leaver, paid] = [await member(s.id, ["staff.view"]), await member(s.id, ["staff.view"])];
    await prisma.payrollRecord.create({ data: { companyId: s.id, staffId: paid.id, month: 1, year: 2026, baseSalary: 1, taxAmount: 0, netPayable: 1 } as any });
    assert.equal((await remove(leaver)).status, 200);
    assert.equal((await remove(paid)).status, 200);
    assert.equal(await prisma.staffProfile.count({ where: { id: leaver.id } }), 0);
    assert.equal((await prisma.staffProfile.findUniqueOrThrow({ where: { id: paid.id } })).employmentStatus, "TERMINATED");
  });
  await check("pay and leave: not your own", async () => {
    const pay = (target: any) => call(salaryApi.POST, "POST", "payroll/update-salary", s.hr, { staffId: target.id, salary: 999 });
    assert.equal((await pay(s.hr)).status, 403);
    assert.equal((await put(s.hr, s.hr, { salary: 999 })).status, 403);
    const paid = await pay(s.clerk);
    assert.equal(paid.status, 200, paid.text);
    assert.ok(!paid.text.includes(s.clerk.pin));
    const leave = await prisma.leaveRequest.create({ data: { companyId: s.id, userId: s.hr.user, type: "ANNUAL", startDate: new Date(), endDate: new Date(), daysRequested: 1, status: "PENDING" } as any });
    assert.equal((await call(leaveApi.PATCH, "PATCH", "leave", s.hr, { requestId: leave.id, status: "APPROVED" })).status, 403);
  });
  await check("roster: only your company, and no PINs, pay or bank details", async () => {
    assert.equal((await call(rosterApi.GET, "GET", `departments/roster?companyId=${other.id}&department=Ops`, s.hr)).status, 403);
    const mine = await call(rosterApi.GET, "GET", `departments/roster?companyId=${s.id}&department=Ops`, s.hr);
    assert.equal(mine.status, 200);
    assert.ok(mine.json.data.length > 0 && !/loginCode|salary|bankAccount/.test(mine.text));
  });

  const books = await member(s.id, ["finance.view", "finance.transactions"]);
  const viewer = await member(s.id, ["finance.view"]);
  await check("finance: a large expense waits for someone who can approve it", async () => {
    const spend = (body: any, who: any = books) => call(expensesApi.POST, "POST", "expenses", who, { category: "Rent", description: "D", ...body });
    const edit = (id: string, body: any, who: any = books) => call(expenseApi.PATCH, "PATCH", `expenses/${id}`, who, body, id);
    const saved = async (text: string) => prisma.expense.findFirstOrThrow({ where: { companyId: s.id, description: text } });
    assert.equal((await spend({ description: "small", amount: 100, status: "Paid" })).status, 201);
    assert.equal((await saved("small")).status, "Paid");
    assert.equal((await spend({ description: "large", amount: 900000, status: "Paid", approvedBy: "The boss" })).status, 201);
    const large = await saved("large");
    assert.deepEqual([large.status, large.approvedBy], ["Pending Approval", null]);
    assert.equal((await edit(large.id, { status: "Approved" })).status, 403);
    const small = await saved("small");
    assert.equal((await edit(small.id, { amount: 900000 })).status, 403, "raising a paid expense");
    assert.equal((await spend({ description: "by owner", amount: 900000, status: "Paid" }, s.owner)).status, 201);
    assert.equal((await saved("by owner")).status, "Paid");
    const taken = await prisma.expense.create({ data: { expenseId: oid(), companyId: other.id, category: "X", description: "theirs", amount: 1, date: new Date(), vendor: "V", paymentMethod: "CASH" } as any });
    const clash = await spend({ amount: 1, expenseId: taken.expenseId });
    assert.equal(clash.status, 409);
    assert.ok(!clash.text.includes("theirs"));
  });
  await check("finance: a journal is a draft until someone who can approve posts it", async () => {
    const accounts = await Promise.all(["1", "2"].map((code) => prisma.chartOfAccount.create({ data: { companyId: s.id, code, name: code, type: "ASSET", category: "C", isActive: true } as any })));
    const lines = [{ accountId: accounts[0].id, debit: 5, credit: 0 }, { accountId: accounts[1].id, debit: 0, credit: 5 }];
    const write = (who: any, body: any) => call(journalsApi.POST, "POST", "finance/journals", who, body);
    const mine = oid();
    const r = await write(books, { description: mine, lines, postImmediately: true });
    assert.ok(r.status < 300, r.text);
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { companyId: s.id, description: mine } });
    assert.deepEqual([entry.status, entry.approvedById], ["DRAFT", null]);
    assert.equal((await call(journalsApi.PATCH, "PATCH", "finance/journals", books, { id: entry.id, action: "POST" })).status, 403, "your own");
    assert.equal((await write(books, { action: "REVERSE", journalEntryId: entry.id })).status, 403);
  });
  await check("finance: looking is not changing, and bills cannot be overpaid", async () => {
    const supplier = await prisma.supplier.create({ data: { companyId: s.id, name: "S" } as any });
    const bill = await prisma.supplierBill.create({ data: { companyId: s.id, supplierId: supplier.id, billNumber: oid(), amount: 100, amountPaid: 0, amountDue: 100, issueDate: new Date(), dueDate: new Date() } as any });
    const pay = (who: any, amount: number) => call(billsApi.POST, "POST", "procurement/bills", who, { billId: bill.id, amount });
    assert.equal((await pay(viewer, 10)).status, 403);
    assert.equal((await pay(books, 101)).status, 400);
    assert.equal((await pay(books, 100)).status, 201);
    const invoice = await prisma.invoice.create({ data: { companyId: s.id, invoiceNumber: oid(), amount: 100, amountDue: 100, subtotal: 100, issueDate: new Date(), dueDate: new Date(), status: "PENDING", currency: "KES" } as any });
    assert.equal((await call(invoiceApi.PATCH, "PATCH", `invoices/${invoice.id}`, viewer, { action: "RECORD_PAYMENT", amountPaid: 100 }, invoice.id)).status, 403);
    const opened = await call(invoiceApi.GET, "GET", `invoices/${invoice.id}`, viewer, undefined, invoice.id);
    assert.equal(opened.status, 200, opened.text);
  });
  await check("finance: another school's students and another store's content sales are closed", async () => {
    const bill = (body: any) => call(batchApi.POST, "POST", "fees/batch-apply", books, { targetType: "ALL", academicYear: "2026", term: "1", feeItemIds: [], ...body });
    assert.equal((await bill({ schoolId: other.id })).status, 404);
    assert.equal((await bill({ companyId: other.id })).status, 403);
    const sales = async (who: any, slug: string) => {
      const req = new NextRequest(`http://localhost/api/admin/${slug}/content-finance`, { headers: { authorization: `Bearer ${who.token}` } });
      return (await contentApi.GET(req as any, { params: Promise.resolve({ slug }) } as any)).status;
    };
    assert.equal(await sales(viewer, `s${s.id}`), 200);
    assert.equal(await sales(viewer, `s${other.id}`), 403);
    assert.equal(await sales(s.hr, `s${s.id}`), 403);
  });

  await check("deliveries: a rider sees and moves only their own, and never the handover PIN", async () => {
    const rider = await member(s.id, ["logistics.view", "orders.process"], "RIDER");
    await prisma.staffProfile.update({ where: { id: rider.id }, data: { accessScope: "OWN_RECORDS" } });
    const dispatcher = await member(s.id, ["logistics.view", "logistics.manage"]);
    const drop = async (riderId: string | null, customerName: string) => {
      const d = await prisma.delivery.create({ data: { companyId: s.id, trackingNumber: oid(), customerName, pickupAddress: "A", deliveryAddress: "B", status: "IN_TRANSIT", ...(riderId ? { riderId } : {}) } as any });
      await prisma.deliveryProof.create({ data: { deliveryId: d.id, type: "OTP", otpCode: "PIN7391" } as any });
      return d.id;
    };
    const [mine, notMine] = [await drop(rider.user, "Asha"), await drop(null, "Baraka")];
    const at = (handler: any, method: string, id: string, who: any, path = "", body?: any) => {
      const req = new NextRequest(`http://localhost/api/admin/deliveries/${id}${path}`, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
        headers: { "Content-Type": "application/json", authorization: `Bearer ${who.token}` },
      });
      return handler(req, { params: Promise.resolve({ deliveryId: id }) }).then(async (r: Response) => ({ status: r.status, text: await r.text() }));
    };
    const list = await call(deliveriesApi.GET, "GET", "deliveries", rider);
    assert.equal(list.status, 200, list.text);
    assert.ok(list.text.includes("Asha") && !list.text.includes("Baraka"));
    assert.ok(!list.text.includes("PIN7391") && list.json.data[0].handoverOtp === null);
    const one = await at(deliveryApi.GET, "GET", mine, rider);
    assert.ok(one.status === 200 && !one.text.includes("PIN7391"), one.text);
    assert.equal((await at(deliveryApi.GET, "GET", notMine, rider)).status, 404);
    assert.equal((await at(deliveryStatusApi.POST, "POST", notMine, rider, "/status", { status: "DELIVERED" })).status, 404);
    const handOver = (body: any) => at(handoverApi.POST, "POST", mine, rider, "/verify-handover", body);
    assert.equal((await handOver({ overrideReason: "customer away" })).status, 403);
    assert.equal((await handOver({ otpCode: "0000" })).status, 400);
    const all = await call(deliveriesApi.GET, "GET", "deliveries", dispatcher);
    assert.ok(all.text.includes("Baraka") && all.text.includes("PIN7391"));
  });
  await check("clinic: the front desk sees patients but not clinical notes or payment settings", async () => {
    const desk = await member(s.id, ["healthcare.view", "customers.view", "customers.create"]);
    const nurse = await member(s.id, ["healthcare.view", "healthcare.manage"]);
    const person1 = await person(s.id, "PATIENT");
    const patient = await prisma.patient.create({ data: { userId: person1.user } as any });
    const notes = `health-emr?patientId=${patient.id}`;
    assert.equal((await call(patientsApi.GET, "GET", "patients", desk)).status, 200);
    assert.equal((await call(emrApi.GET, "GET", notes, desk)).status, 403);
    assert.equal((await call(rxApi.GET, "GET", "prescriptions", desk)).status, 403);
    assert.equal((await call(emrApi.GET, "GET", notes, nurse)).status, 200);
    assert.equal((await call(clinicSettingsApi.PUT, "PUT", "health-settings", nurse, { paymentSettings: { mpesaShortcode: "1" } })).status, 403);
  });

  await check("customers: forms cannot rename or take over an account that is not only a customer", async () => {
    const seller = await member(s.id, ["customers.view", "customers.create", "customers.edit", "customers.delete"]);
    const before = await prisma.user.findUniqueOrThrow({ where: { id: other.owner.user } });
    const added = await call(clientsApi.POST, "POST", "clients", seller, { name: "Renamed", email: before.email, phone: "0799999999" });
    assert.ok(added.status < 300, added.text);
    const found = await call(contactsApi.POST, "POST", "contacts/search", seller, { name: "Renamed", email: before.email, phone: "0799999999" });
    assert.ok(found.status < 300, found.text);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: other.owner.user } });
    assert.deepEqual([after.name, after.phone], [before.name, before.phone], "another store's owner is untouched");
    assert.equal((await call(clientsApi.PUT, "PUT", "clients", seller, { clientId: added.json.data.id, email: `${oid()}@example.com` })).status, 403);
    const consumer = await prisma.consumer.create({ data: { userId: s.admin.user, companyId: s.id, loginCode: oid() } as any });
    const at = (handler: any, method: string, body?: any) => {
      const req = new NextRequest(`http://localhost/api/admin/consumers/${consumer.id}`, { method, ...(body ? { body: JSON.stringify(body) } : {}), headers: { "Content-Type": "application/json", authorization: `Bearer ${seller.token}` } });
      const params = Promise.resolve({ consumerId: consumer.id });
      return handler(req, { params }, { params }).then((r: Response) => r.status);
    };
    assert.equal(await at(consumerApi.PUT, "PUT", { email: `${oid()}@example.com` }), 403);
    assert.equal(await at(consumerApi.DELETE, "DELETE"), 200);
    assert.equal(await prisma.user.count({ where: { id: s.admin.user } }), 1, "deleting the customer keeps the admin's login");
  });
  await check("marketing: the inbox and mass email need their own permission", async () => {
    const cashier = await member(s.id, ["pos.access", "customers.view", "customers.create"]);
    const support = await member(s.id, ["customers.view", "customers.edit"]);
    assert.equal((await call(threadsApi.GET, "GET", "email/threads", cashier)).status, 403);
    assert.equal((await call(threadsApi.GET, "GET", "email/threads", support)).status, 200);
    assert.equal((await call(broadcastApi.POST, "POST", "marketing/email/broadcast", support, { subject: "S", bodyText: "B", filter: "CUSTOM", customEmails: ["x@example.com"] })).status, 403);
  });
  await check("offers: anyone may make one, but only this store's staff set its status", async () => {
    const listing = await prisma.marketplaceListings.create({ data: { companyId: s.id, name: "Car", subCategory: {}, sellingPrice: 1, finalPrice: 1 } as any });
    const send = await call(offersApi.POST, "POST", "offers", { token: "none" }, { companyId: s.id, propertyId: listing.id, offerAmount: 5, status: "Accepted", clientName: "V", clientEmail: `${oid()}@example.com` });
    assert.ok(send.status < 300, send.text);
    assert.equal((await prisma.offerContract.findFirstOrThrow({ where: { companyId: s.id, propertyId: listing.id } })).status, "Pending");
  });

  await check("media: giving away paid content and reading files needs a permission", async () => {
    const publisher = await member(s.id, ["products.view", "products.edit"]);
    const as = async (who: any, handler: any, path: string) => {
      (nextAuth as any).getServerSession = async () => ({ user: { id: who.user, role: "STAFF", companyId: s.id, isActive: true } });
      return (await handler(new NextRequest(`http://localhost/api/admin/${path}?companyId=${s.id}`))).status;
    };
    for (const [handler, path] of [[grantApi.GET, "entitlements/grant"], [assetsApi.GET, "digital-assets"]] as const) {
      assert.equal(await as(s.hr, handler, path), 403, path);
      assert.equal(await as(publisher, handler, path), 200, path);
    }
  });
  await check("settings: shared places and the industry list are not a store's to change", async () => {
    const country = await prisma.location.create({ data: { name: "Kenya", slug: oid() } as any });
    await prisma.location.create({ data: { name: "Nairobi", slug: oid(), parentId: country.id } as any });
    const branch = await prisma.location.create({ data: { name: "Branch", slug: oid(), companyId: s.id } as any });
    const rename = (id: string, who: any) => call(locationApi.PATCH, "PATCH", `locations/${id}`, who, { name: "Changed" }, id);
    assert.equal((await rename(country.id, s.owner)).status, 403);
    assert.equal((await rename(branch.id, s.owner)).status, 200);
    assert.equal((await rename(branch.id, other.owner)).status, 404);
    assert.equal((await call(siteCategoriesApi.POST, "POST", "site-categories", s.owner, { name: oid() })).status, 403);
  });

  /** Calls a route whose path parameter is not called `id`. */
  const withParam = async (handler: any, method: string, path: string, who: any, params: Record<string, string>, body?: any) => {
    const req = new NextRequest(`http://localhost/api/admin/${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}), headers: { "Content-Type": "application/json", authorization: `Bearer ${who.token}` } });
    const r: Response = await handler(req, { params: Promise.resolve(params) }, { params: Promise.resolve(params) });
    return { status: r.status, text: await r.text() };
  };
  await check("events: an unpaid or cancelled ticket is not admitted by any route, and helpers cannot mark it paid", async () => {
    const door = await member(s.id, ["services.view", "services.manage"]);
    const event = await prisma.event.create({ data: { companyId: s.id, title: "Gig", startDateTime: new Date(), organizerId: s.owner.user } as any });
    const ticket = await prisma.eventTicket.create({ data: { eventId: event.id, companyId: s.id, name: "T", price: 10, quantityTotal: 5, quantitySold: 1 } as any });
    const order = await prisma.eventTicketPurchase.create({ data: { eventId: event.id, ticketId: ticket.id, companyId: s.id, buyerName: "B", buyerEmail: "b@example.com", quantity: 1, unitPrice: 10, totalAmount: 10, paymentStatus: "PENDING" } as any });
    const guest = await prisma.eventTicketAttendee.create({ data: { eventId: event.id, ticketId: ticket.id, purchaseId: order.id, fullName: "Guest", email: "g@example.com", ticketCode: oid(), checkInStatus: "PENDING" } as any });
    const admit = [
      () => call(attendeesApi.PATCH, "PATCH", "attendees", door, { attendeeId: guest.id, checkInStatus: "CHECKED_IN" }),
      () => call(eventAttendeesApi.PATCH, "PATCH", "event-attendees", door, { attendeeId: guest.id, checkInStatus: "CHECKED_IN" }),
      () => call(scanApi.POST, "POST", "check-in/scan", door, { code: guest.ticketCode }),
    ];
    for (const go of admit) assert.ok((await go()).status >= 400);
    const set = (who: any, status: string) => call(ticketOrderApi.PATCH, "PATCH", `event-orders/${order.id}/status`, who, { status }, order.id);
    assert.equal((await set(door, "PAID")).status, 403);
    assert.equal((await set(door, "REFUNDED")).status, 403);
    assert.equal((await set(books, "PAID")).status, 200);
    assert.equal((await admit[0]()).status, 200);
    assert.equal((await call(scanApi.POST, "POST", "check-in/scan", other.owner, { code: guest.ticketCode })).status, 404);
    assert.equal((await set(books, "REFUNDED")).status, 200);
    assert.equal((await set(books, "PAID")).status, 409, "its place may be sold again");
  });
  await check("travel: figures, payments and accounts stay within bounds", async () => {
    const guide = await member(s.id, ["services.view", "services.manage", "customers.delete"]);
    for (const [handler, path] of [[travelBoardApi.GET, "travel"], [shopBoardApi.GET, "ecommerce"]] as const) {
      const look = (slug: string) => withParam(handler, "GET", `dashboard/${path}/${slug}`, s.owner, { slug });
      assert.equal((await look(`s${s.id}`)).status, 200, path);
      assert.equal((await look(`s${other.id}`)).status, 403, path);
      assert.equal((await look(other.id)).status, 403, path);
    }
    const remove = (userId: string) => withParam(travelUserApi.DELETE, "DELETE", `travel-users/${userId}`, guide, { userId });
    assert.equal((await remove(s.owner.user)).status, 403);
    assert.equal((await remove((await person(s.id, "CLIENT")).user)).status, 200);
    const trip = await prisma.booking.create({ data: { companyId: s.id, title: "Trip", bookingType: "CLASS", startTime: new Date(), endTime: new Date(), startDate: new Date(), endDate: new Date(), totalPrice: 100, amountPaid: 40, status: "CONFIRMED" } as any });
    const change = (who: any, body: any) => withParam(travelBookingApi.PUT, "PUT", `travel-bookings/${trip.id}`, who, { bookingId: trip.id }, body);
    assert.equal((await change(guide, { recordPaymentAmount: 60 })).status, 403);
    assert.equal((await change(guide, { refundAmount: 10 })).status, 403);
    assert.equal((await change(s.owner, { refundAmount: 50 })).status, 400, "more than was paid");
    const paid = await change(s.owner, { recordPaymentAmount: 60 });
    assert.equal(paid.status, 200, paid.text);
  });

  await check("projects: people who may only look cannot change anything, and members' logins stay private", async () => {
    const looker = await member(s.id, ["services.view", "reports.sales", "staff.view"]);
    const lead = await member(s.id, ["services.view", "services.manage"]);
    const made = await call(projectsApi.POST, "POST", "projects", lead, { name: "Wells" });
    assert.equal(made.status, 201, made.text);
    const id = JSON.parse(made.text).data.id;
    const link = await prisma.projectMember.create({ data: { projectId: id, userId: lead.user, role: "LEAD" } as any });
    assert.equal((await call(projectApi.GET, "GET", `projects/${id}`, looker, undefined, id)).status, 200);
    assert.equal((await call(orgReportsApi.GET, "GET", "nonprofit/reports", looker)).status, 200);
    assert.equal((await call(volunteersApi.GET, "GET", "nonprofit/volunteers", looker)).status, 200);
    const refused: [string, Promise<{ status: number; text: string }>][] = [
      ["create", call(projectsApi.POST, "POST", "projects", looker, { name: "Mine" })],
      ["edit", call(projectApi.PUT, "PUT", `projects/${id}`, looker, { name: "Mine" }, id)],
      ["delete", call(projectApi.DELETE, "DELETE", `projects/${id}`, looker, undefined, id)],
      ["bulk", call(projectBulkApi.POST, "POST", "projects/bulk", looker, { ids: [id], action: "DELETE" })],
      ["impact", call(impactApi.POST, "POST", "nonprofit/impact", looker, { name: "Wells dug", isVerified: true })],
      ["volunteers", call(volunteersApi.POST, "POST", "nonprofit/volunteers", looker, { action: "CREATE_OPPORTUNITY", title: "Dig" })],
      ["organisation", call(orgProfileApi.PUT, "PUT", "nonprofit/profile", lead, { legalName: "Mine" })],
    ];
    for (const [what, r] of refused) assert.equal((await r).status, 403, what);
    for (const seen of [await call(projectApi.GET, "GET", `projects/${id}`, lead, undefined, id), await call(projectMemberApi.GET, "GET", `project-members/${link.id}`, lead, undefined, link.id)]) {
      assert.equal(seen.status, 200, seen.text);
      assert.ok(!/"password"|"pin"/i.test(seen.text), "sign-in details must not be sent");
    }
    for (const [handler, method] of [[projectMemberApi.GET, "GET"], [projectMemberApi.PUT, "PUT"], [projectMemberApi.DELETE, "DELETE"]] as const) {
      const r = await call(handler, method, `project-members/${link.id}`, other.owner, method === "PUT" ? { role: "X" } : undefined, link.id);
      assert.equal(r.status, 404, method);
    }
    assert.equal((await call(impactApi.POST, "POST", "nonprofit/impact", other.owner, { name: "Taken", projectId: id })).status, 404);
    assert.equal((await call(projectBulkApi.POST, "POST", "projects/bulk", other.owner, { ids: [id], action: "DELETE" })).status, 404);
    assert.ok(await prisma.project.findUnique({ where: { id } }));
  });

  await check("listings: staff change only the kind they look after, and never another store's", async () => {
    const agent = await member(s.id, ["property.view", "property.manage"]);
    const seller = await member(s.id, ["products.view", "products.edit"]);
    const add = (extra: any) => prisma.marketplaceListings.create({ data: { companyId: s.id, name: "L", subCategory: {}, sellingPrice: 10, finalPrice: 10, ...extra } as any });
    const product = await add({ itemType: "PRODUCT" });
    const house = await add({ propertyTypeId: oid() });
    const stray = await add({ companyId: undefined });
    const edit = (who: any, id: string) => call(listingApi.PATCH, "PATCH", `my-market-place/${id}`, who, { description: "New" }, id);
    const show = (who: any, id: string, body: any = { showOnGhuba: false }) => call(ghubaListingApi.PATCH, "PATCH", `marketplace-gh/${id}`, who, body, id);
    assert.equal((await edit(agent, product.id)).status, 403);
    assert.equal((await edit(seller, house.id)).status, 403);
    assert.equal((await show(agent, product.id)).status, 403);
    const shown = await show(seller, product.id);
    assert.equal(shown.status, 200, shown.text);
    assert.equal((await show(seller, product.id, { ghubaStatus: "APPROVED" })).status, 403, "approval is Ghuba's");
    assert.equal((await call(listingApi.DELETE, "DELETE", `my-market-place/${product.id}`, seller, undefined, product.id)).status, 403, "editing is not deleting");
    for (const who of [other.owner, s.owner]) {
      assert.ok((await edit(who, stray.id)).status >= 403, "a listing without a store belongs to nobody here");
      assert.ok((await show(who, stray.id)).status >= 403);
    }
    assert.ok((await edit(other.owner, product.id)).status >= 403);
    assert.ok((await show(other.owner, product.id)).status >= 403);
  });
  await check("calendar: moving a booking never records a payment, and cancelling is final", async () => {
    const desk = await member(s.id, ["services.view", "services.manage"]);
    const packer = await member(s.id, ["orders.process"]);
    const order = await prisma.customerOrder.create({ data: { Company: { connect: { id: s.id } }, status: "PENDING" } as any });
    const move = (who: any, status: string) => call(calendarApi.PATCH, "PATCH", "calendar-services", who, { orderId: order.id, status });
    assert.equal((await move(desk, "PAID")).status, 400);
    assert.equal((await move(packer, "CANCELLED")).status, 403);
    assert.equal((await move(other.owner, "PROCESSING")).status, 404);
    const ok = await move(packer, "PROCESSING");
    assert.equal(ok.status, 200, ok.text);
    const done = await move(desk, "CANCELLED");
    assert.equal(done.status, 200, done.text);
    assert.equal((await move(desk, "PROCESSING")).status, 409);
  });
  await check("analytics: the store in the address is the one that is checked", async () => {
    const look = (who: any, slug: string) => withParam(storeAnalyticsApi.GET, "GET", `${slug}/analytics`, who, { slug });
    assert.equal((await look(s.owner, `s${s.id}`)).status, 200);
    assert.equal((await look(s.owner, `s${other.id}`)).status, 403);
  });

  await check("my courses: a member sees their own list and nobody else's", async () => {
    const [ann, ben] = [await person(s.id, "CLIENT"), await person(s.id, "CLIENT")];
    const mine = await prisma.course.create({ data: { companyId: s.id, title: "Ann's course", code: oid(), description: "D" } as any });
    await prisma.courseEnrollment.create({ data: { userId: ann.user, courseId: mine.id, companyId: s.id } as any });
    const ask = async (token: string | null, query = "") => {
      const req = new NextRequest(`http://localhost/api/member/my-courses${query}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      const r: Response = await (myCoursesApi.GET as any)(req, { params: Promise.resolve({}) });
      return { status: r.status, text: await r.text() };
    };
    for (const query of ["", `?userId=${ann.user}`, `?studentId=${ann.user}`, `?consumerId=${ann.user}`]) {
      assert.equal((await ask(null, query)).status, 401, query);
      const theirs = await ask(ben.token, query);
      assert.equal(theirs.status, 200, theirs.text);
      assert.ok(!theirs.text.includes(mine.id), query);
      assert.ok((await ask(ann.token, query)).text.includes(mine.id), query);
    }
  });

  await check("my programs: a member sees their own purchases and nobody else's", async () => {
    const [ann, ben] = [await person(s.id, "CLIENT"), await person(s.id, "CLIENT")];
    const customer = oid();
    await prisma.$runCommandRaw({ insert: "Consumer", documents: [{ _id: { $oid: customer }, userId: { $oid: ann.user }, companyId: { $oid: s.id }, name: "Ann" }] } as any);
    for (const [consumerId, trackingNumber] of [[customer, "TRACK-CUSTOMER"], [ann.user, "TRACK-ACCOUNT"]]) {
      await prisma.customerOrder.create({ data: { Company: { connect: { id: s.id } }, consumerId, trackingNumber, status: "PAID", items: { create: [{ quantity: 1, price: 10 }] } } as any });
    }
    const ask = async (token: string | null, query: string) => {
      const req = new NextRequest(`http://localhost/api/member/my-programs${query}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      const r: Response = await (myProgramsApi.GET as any)(req, { params: Promise.resolve({}) });
      return { status: r.status, text: await r.text() };
    };
    for (const query of ["", `?consumerId=${customer}`, `?consumerId=${ann.user}`]) {
      assert.equal((await ask(null, query)).status, 401, query);
      const theirs = await ask(ben.token, query);
      assert.equal(theirs.status, 200, theirs.text);
      assert.ok(!theirs.text.includes("TRACK-"), query);
      const own = await ask(ann.token, query);
      assert.ok(own.text.includes("TRACK-CUSTOMER") && own.text.includes("TRACK-ACCOUNT"), own.text);
    }
  });

  await check("subscriptions: only a super admin activates a store, and a store still runs its own customers", async () => {
    const boss = await person(s.id, "SUPER_ADMIN");
    const admin = await person(s.id, "ADMIN");
    const buyer = await person(s.id, "CLIENT");
    await prisma.$runCommandRaw({ update: "Company", updates: [{ q: { _id: { $oid: PLATFORM_COMPANY_ID } }, u: { $set: { name: "Platform", slug: "platform", category: "Software" } }, upsert: true }] } as any);
    const plan = async (companyId: string) => (await prisma.plan.create({ data: { name: `Plan ${oid()}`, description: "D", features: [], currency: "KES", priceMonthly: 100, companyId } as any })).id;
    const [platform, own] = [await plan(PLATFORM_COMPANY_ID), await plan(s.id)];
    const pending = async (planId: string | null, userId = admin.user) => {
      const sub = await prisma.subscriptionCompany.create({ data: { companyId: s.id, userId, planId, status: "PENDING", amountPaid: 100 } as any });
      await prisma.subscriptionPayment.create({ data: { subscriptionId: sub.id, amount: 100, status: "PENDING", type: "INITIAL", gateway: "MPESA_TILL" } });
      return sub.id;
    };
    const status = async (id: string) => (await prisma.subscriptionCompany.findUnique({ where: { id } }))!.status;
    const approve = (who: any, id: string) => call(subApproveApi.POST, "POST", `subscriptions-payments/${id}/approve`, who, {}, id);
    const reject = (who: any, id: string) => call(subRejectApi.POST, "POST", `subscriptions-payments/${id}/reject`, who, {}, id);
    const act = (who: any, id: string, body: any) => call(subActionsApi.POST, "POST", `subscriptions-companies/${id}/actions`, who, body, id);
    const put = (who: any, id: string, body: any) => call(storePaymentApi.PUT, "PUT", `checkout-store-payments/${id}`, who, body, id);
    const create = (who: any, planId: string) => call(subCreateApi.POST, "POST", "subscriptions-companies", who, { userId: buyer.user, planId, amountPaid: 100, status: "ACTIVE" });

    for (const id of [await pending(platform), await pending(null)]) {
      for (const who of [admin, s.owner]) {
        assert.equal((await approve(who, id)).status, 403);
        assert.equal((await reject(who, id)).status, 403);
        for (const body of [{ action: "REACTIVATE" }, { action: "RESUME" }, { action: "EXTEND_TRIAL" }, { action: "UPGRADE_DOWNGRADE", targetPlanId: platform }]) {
          assert.equal((await act(who, id, body)).status, 403, body.action);
        }
        assert.equal((await put(who, id, { status: "ACTIVE" })).status, 403);
        assert.equal((await put(who, id, { renewalDate: "2099-01-01" })).status, 403);
      }
      for (const review of ["adminConfirmPayment", "rejectPayment"] as const) {
        await assert.rejects((TillPaymentService as any)[review]({ subscriptionId: id, adminUserId: admin.user, reviewerUserId: admin.user, reason: "No", expectedCompanyId: s.id }), /FORBIDDEN_PLATFORM/);
      }
      assert.equal(await status(id), "PENDING");
      const done = await approve(boss, id);
      assert.equal(done.status, 200, done.text);
      assert.equal(await status(id), "ACTIVE");
    }
    assert.equal((await create(admin, platform)).status, 403);

    // The store's own customers
    const customer = await pending(own, buyer.user);
    assert.equal((await act(admin, customer, { action: "UPGRADE_DOWNGRADE", targetPlanId: platform })).status, 403, "a customer cannot be moved to a platform plan");
    assert.equal((await put(admin, customer, { status: "ACTIVE", planId: platform })).status, 403);
    assert.equal((await approve(other.owner, customer)).status, 403, "another store");
    await assert.rejects(TillPaymentService.rejectPayment({ subscriptionId: customer, reviewerUserId: other.owner.user, reason: "No", expectedCompanyId: other.id } as any), /FORBIDDEN_PLATFORM/);
    const ok = await approve(admin, customer);
    assert.equal(ok.status, 200, ok.text);
    assert.equal((await act(admin, customer, { action: "EXTEND_TRIAL" })).status, 200);
    assert.equal((await reject(admin, await pending(own, buyer.user))).status, 200);
    const made = await create(admin, own);
    assert.equal(made.status, 201, made.text);

    // Stopping its own platform subscription stays with the store
    assert.equal((await act(admin, await pending(platform), { action: "CANCEL" })).status, 200);
    assert.equal((await put(admin, await pending(platform), { status: "CANCELLED" })).status, 200);
  });

  await check("upgrades: a plan changes when it is paid for, not when payment starts", async () => {
    const admin = await person(s.id, "ADMIN");
    const plan = async (companyId: string) => (await prisma.plan.create({ data: { name: `Plan ${oid()}`, description: "D", features: [], currency: "KES", priceMonthly: 100, companyId } as any })).id;
    const [small, big, own] = [await plan(PLATFORM_COMPANY_ID), await plan(PLATFORM_COMPANY_ID), await plan(other.id)];
    const mine = await prisma.subscriptionCompany.create({ data: { companyId: other.id, userId: admin.user, planId: small, status: "ACTIVE", billingCycle: "MONTHLY", amountPaid: 100 } as any });
    const customer = await prisma.subscriptionCompany.create({ data: { companyId: other.id, userId: admin.user, planId: own, status: "ACTIVE", amountPaid: 5 } as any });
    const load = async (id: string) => (await prisma.subscriptionCompany.findUnique({ where: { id } }))!;
    const buy = () => startPlatformPurchase({ companyId: other.id, userId: admin.user, planId: big, billingCycle: "ANNUALLY", price: 900, gateway: "MPESA", gatewayRef: `ws_${oid()}`, gatewayMessage: "Sent" });
    const notify = async (ref: string, ResultCode = 0) => {
      const body = { Body: { stkCallback: { CheckoutRequestID: ref, ResultCode, ResultDesc: "x", CallbackMetadata: { Item: [{ Name: "Amount", Value: 900 }, { Name: "MpesaReceiptNumber", Value: `R${oid()}` }] } } } };
      const r: Response = await subCallbackApi.POST(new Request("http://localhost/api/subscriptions/mpesa/callback", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }));
      assert.equal(r.status, 200);
      return body;
    };
    const answer = async (ref: string, code: number) => { safaricom.set(ref, String(code)); await notify(ref, code); };
    const first = await buy();
    assert.equal(first.subscription.id, mine.id, "the store's own platform subscription, not a customer's");
    assert.equal((await load(mine.id)).planId, small);
    await answer(first.payment.gatewayRef!, 1032);
    const refused = await load(mine.id);
    assert.deepEqual([refused.planId, refused.billingCycle, refused.status, refused.amountPaid], [small, "MONTHLY", "ACTIVE", 100]);
    const second = await buy();
    await answer(second.payment.gatewayRef!, 0);
    const paid = await load(mine.id);
    assert.deepEqual([paid.planId, paid.billingCycle, paid.status, paid.amountPaid], [big, "ANNUALLY", "ACTIVE", 900]);
    assert.ok(paid.renewalDate!.getTime() > Date.now() + 300 * 86400_000);
    assert.deepEqual([(await load(customer.id)).planId, (await load(customer.id)).amountPaid], [own, 5]);
  });
  await check("mpesa: a store is activated on Safaricom's answer, whatever the message says", async () => {
    const admin = await person(s.id, "ADMIN");
    const planId = (await prisma.plan.create({ data: { name: `Plan ${oid()}`, description: "D", features: [], currency: "KES", priceMonthly: 100, companyId: PLATFORM_COMPANY_ID } as any })).id;
    const start = async (gateway = "MPESA") => {
      const company = oid();
      await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: company }, name: "New", slug: `n${company}`, category: "Shop", contactEmail: "n@example.com", userId: { $oid: admin.user } }] } as any);
      const { subscription, payment } = await startPlatformPurchase({ companyId: company, userId: admin.user, planId, billingCycle: "MONTHLY", price: 100, gateway, gatewayRef: `ws_${oid()}`, gatewayMessage: "Sent" });
      const state = async () => [(await prisma.subscriptionCompany.findUnique({ where: { id: subscription.id } }))!.status, (await prisma.subscriptionPayment.findUnique({ where: { id: payment.id } }))!.status];
      return { id: payment.id, ref: payment.gatewayRef!, state };
    };
    const message = (ref: string, ResultCode = 0) => ({ Body: { stkCallback: { CheckoutRequestID: ref, ResultCode, ResultDesc: "x", CallbackMetadata: { Item: [{ Name: "Amount", Value: 1 }, { Name: "MpesaReceiptNumber", Value: `R${oid()}` }] } } } });
    const viaRoute = async (body: any) => void (await subCallbackApi.POST(new Request("http://localhost/x", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } })));
    const viaHandler = async (body: any) => void (await processMpesaCallback(body));

    for (const send of [viaRoute, viaHandler]) {
      for (const says of ["1032", "4999", "error", "down"]) {
        const p = await start();
        safaricom.set(p.ref, says);
        await send(message(p.ref));
        assert.deepEqual(await p.state(), ["PENDING", says === "1032" ? "FAILED" : "PENDING"], says);
      }
      const p = await start();
      safaricom.set(p.ref, "0");
      await send(message(p.ref, 1032));
      assert.deepEqual(await p.state(), ["ACTIVE", "SUCCESS"], "a forged failure does not lose a real payment");
    }
    const till = await start("MPESA_TILL");
    safaricom.set(till.ref, "0");
    await viaRoute(message(till.ref));
    assert.deepEqual(await till.state(), ["PENDING", "PENDING"], "a reference typed by the payer is not a prompt");

    const twice = await start();
    safaricom.set(twice.ref, "0");
    assert.deepEqual((await Promise.all([settleMpesaPayment(twice.id), settleMpesaPayment(twice.id)].map((x) => x.catch(() => "RETRY")))).filter((x) => x === "PAID").length, 1);

    const late = await start();
    safaricom.set(late.ref, "down");
    await viaRoute(message(late.ref));
    safaricom.set(late.ref, "0");
    await prisma.subscriptionPayment.update({ where: { id: late.id }, data: { createdAt: new Date(Date.now() - 3600_000) } });
    await recheckPendingMpesaPayments(1000);
    assert.deepEqual(await late.state(), ["ACTIVE", "SUCCESS"], "confirmed later");
  });
  /** A prompt we sent: its id, our record of it, and what Safaricom will say. */
  const prompt = async (amount: number, says: string, shortcode = "test") => {
    const ids = { ResponseCode: "0", CheckoutRequestID: `ws_${oid()}`, MerchantRequestID: `mr_${oid()}` };
    await recordMpesaPrompt(ids, { shortcode, amount });
    safaricom.set(ids.CheckoutRequestID, says);
    return ids;
  };
  /** A callback anyone could write. */
  const claims = (CheckoutRequestID: string, extra: any = {}, amount = 999999) =>
    processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID, ResultCode: 0, ResultDesc: "x", CallbackMetadata: { Item: [{ Name: "Amount", Value: amount }, { Name: "MpesaReceiptNumber", Value: `R${oid()}` }] }, ...extra } } } as any, { attempts: 1 });
  await check("mpesa: orders are paid by what Safaricom confirms, for the amount we asked", async () => {
    const order = async (transactionReference: string, total = 500) =>
      (await prisma.customerOrder.create({ data: { Company: { connect: { id: s.id } }, status: "PENDING", paymentStatus: "INITIATED", totalFinalPrice: total, transactionReference } as any })).id;
    const paid = async (id: string) => (await prisma.customerOrder.findUnique({ where: { id } }))!.paymentStatus;

    const real = await prompt(500, "0");
    const a = await order(real.CheckoutRequestID);
    const done = await claims(real.CheckoutRequestID, { ResultCode: 1032 });
    assert.ok(done.success, done.message);
    assert.equal(await paid(a), "COMPLETED");
    assert.equal((await prisma.payment.count({ where: { orderId: a, status: "COMPLETED" } })), 1);
    await claims(real.CheckoutRequestID);
    assert.equal((await prisma.payment.count({ where: { orderId: a, status: "COMPLETED" } })), 1, "a repeat changes nothing");

    for (const says of ["error", "down", "4999"]) {
      const p = await prompt(500, says);
      const id = await order(p.CheckoutRequestID);
      await claims(p.CheckoutRequestID);
      assert.equal(await paid(id), "INITIATED", says);
    }
    const refused = await prompt(500, "1032");
    const b = await order(refused.CheckoutRequestID);
    await claims(refused.CheckoutRequestID);
    assert.equal(await paid(b), "CANCELLED");

    const small = await prompt(1, "0");
    const underpaid = await order(small.CheckoutRequestID);
    await claims(small.CheckoutRequestID);
    assert.notEqual(await paid(underpaid), "COMPLETED", "one shilling does not pay for it, whatever the message says");

    const cheap = await prompt(1, "0");
    const victim = await prompt(500, "error");
    const target = await order(victim.CheckoutRequestID);
    await claims(cheap.CheckoutRequestID, { MerchantRequestID: victim.CheckoutRequestID });
    assert.equal(await paid(target), "INITIATED", "a real payment cannot be pointed at another order");

    const invented = `ws_${oid()}`;
    safaricom.set(invented, "0");
    const c = await order(invented);
    assert.equal((await claims(invented)).success, false);
    assert.equal(await paid(c), "INITIATED", "we never sent that prompt");
  });
  await check("mpesa: a store's own account is asked with its own keys, and late answers still count", async () => {
    const shortcode = String(Date.now()).slice(-9);
    await prisma.paymentSettings.create({ data: { isMpesaEnabled: true, mpesaShortcode: shortcode, mpesaConsumerKey: `key${shortcode}`, mpesaConsumerSecret: "s", mpesaPasskey: "p" } as any });
    const p = await prompt(70, `0@${shortcode}`, shortcode);
    const { id } = await prisma.customerOrder.create({ data: { Company: { connect: { id: s.id } }, status: "PENDING", paymentStatus: "INITIATED", totalFinalPrice: 70, transactionReference: p.CheckoutRequestID } as any });
    assert.ok((await claims(p.CheckoutRequestID)).success);
    assert.equal((await prisma.customerOrder.findUnique({ where: { id } }))!.paymentStatus, "COMPLETED");

    const late = await prompt(40, "down");
    const order = await prisma.customerOrder.create({ data: { Company: { connect: { id: s.id } }, status: "PENDING", paymentStatus: "INITIATED", totalFinalPrice: 40, transactionReference: late.CheckoutRequestID } as any });
    await claims(late.CheckoutRequestID);
    safaricom.set(late.CheckoutRequestID, "0");
    await prisma.mpesaPrompt.updateMany({ where: { settledAt: null }, data: { createdAt: new Date(Date.now() - 90 * 3600_000) } });
    await prisma.mpesaPrompt.updateMany({ where: { checkoutRequestId: late.CheckoutRequestID }, data: { createdAt: new Date(Date.now() - 600_000) } });
    await recheckOpenMpesaPrompts();
    assert.equal((await prisma.customerOrder.findUnique({ where: { id: order.id } }))!.paymentStatus, "COMPLETED");
  });
  await check("mpesa: credits are added once, and the register believes Safaricom only", async () => {
    const credits = async (says: string) => {
      const p = await prompt(100, says);
      const row = await prisma.aICreditTransaction.create({ data: { companyId: s.id, amount: 50, type: "PURCHASE", status: "PENDING", description: "D", referenceId: p.CheckoutRequestID, idempotencyKey: p.CheckoutRequestID } as any });
      return { p, state: async () => (await prisma.aICreditTransaction.findUnique({ where: { id: row.id } }))!.status };
    };
    const balance = async () => (await prisma.company.findUnique({ where: { id: s.id }, select: { aiCreditBalance: true } }))!.aiCreditBalance || 0;
    await prisma.company.update({ where: { id: s.id }, data: { aiCreditBalance: 0 }, select: { id: true } });
    const before = await balance();
    const fake = await credits("error");
    await claims(fake.p.CheckoutRequestID);
    assert.deepEqual([await fake.state(), await balance()], ["PENDING", before]);
    const real = await credits("0");
    await Promise.all([1, 2, 3].map(() => claims(real.p.CheckoutRequestID).catch(() => null)));
    await claims(real.p.CheckoutRequestID);
    assert.deepEqual([await real.state(), await balance()], ["COMPLETED", before + 50]);

    const till = async (says: string, age = 0) => {
      const p = await prompt(30, says);
      await prisma.posMpesaTransaction.create({ data: { checkoutRequestId: p.CheckoutRequestID, companyId: s.id, phone: "254700000000", amount: 30, accountReference: "POS", createdAt: new Date(Date.now() - age) } });
      return p.CheckoutRequestID;
    };
    const say = (id: string) => handleDarajaWebhookCallback({ Body: { stkCallback: { CheckoutRequestID: id, ResultCode: 0, CallbackMetadata: { Item: [{ Name: "MpesaReceiptNumber", Value: "R1" }] } } } }, { attempts: 1 });
    const forged = await till("error");
    await say(forged);
    assert.equal((await getStkTransactionStatus(forged))!.status, "PENDING");
    const genuine = await till("0");
    await say(genuine);
    assert.equal((await getStkTransactionStatus(genuine))!.status, "COMPLETED");
    assert.equal((await getStkTransactionStatus(await till("0", 120_000)))!.status, "COMPLETED", "paid, but the callback was lost");
    assert.equal((await getStkTransactionStatus(await till("error", 120_000)))!.status, "TIMEOUT");
  });
  await check("upgrades: only an admin creates plans, and only for their own store", async () => {
    const admin = await person(s.id, "ADMIN");
    const make = (who: any, body: any = {}) => call(plansApi.POST, "POST", "plans", who, { name: `Plan ${oid()}`, description: "D", features: ["A"], priceMonthly: 5, ...body });
    assert.equal((await make(await person(s.id, "CLIENT"))).status, 403);
    assert.equal((await make(await member(s.id, ["services.manage"]))).status, 403);
    assert.equal((await make(admin, { companyId: PLATFORM_COMPANY_ID })).status, 403);
    assert.equal((await make(admin, { name: `Ghuba Growth ${oid()}` })).status, 403);
    const ok = await make(admin);
    assert.equal(ok.status, 201, ok.text);
    assert.equal(JSON.parse(ok.text).companyId, s.id);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
