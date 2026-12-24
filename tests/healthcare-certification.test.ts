/**
 * tests/healthcare-certification.test.ts
 *
 * The clinic lifecycle, website to reception to doctor and back, through the real API routes and a real
 * database. Synthetic patients only. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/clinic_test?replicaSet=rs0" npm run test:healthcare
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
for (const key of ["WHATSAPP_API_URL", "SMS_API_KEY", "CRON_SECRET"]) process.env[key] = "";

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { businessNow, DEFAULT_BOOKING_POLICIES } from "../lib/services/bookingPolicies";
import { retryAppointmentUpdates, sendAppointmentReminders, sendFollowUpReminders } from "../lib/healthcare/appointmentNotifier";
import { readOpeningHours } from "../lib/healthcare/openingHours";
import { getHealthcareDashboardData } from "../lib/multi-vertical-dashboard-service";
import { canAccessRoute, resolveAuthorizationContext } from "../lib/rbac";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreContextProvider } from "../contexts/StoreContext";
import { EditableContentProvider } from "../contexts/EditableContentContext";
import { HEALTHCARE_SECTIONS } from "../lib/website-builder/registry/professional";
import HealthCareSite from "../components/site/layouts/HealthcareLayout/body/HealthCareSite";
import { BillingManagerClient } from "../app/admin/[slug]/health-billing/BillingManagerClient";
import { PrescriptionManager } from "../app/admin/[slug]/health-prescriptions/PrescriptionManager";
import AppointmentsScreen from "../app/admin/[slug]/health-appointments/AdminAppointmentsClient";
import SettingsScreen from "../app/admin/[slug]/health-settings/HealthSettingsClient";
import { getClinicAppointments, getClinicInvoices, getClinicPrescriptions } from "../lib/healthcare/server-loaders";
import * as publicApi from "../app/api/site/[slug]/healthcare/booking/route";
import * as mineApi from "../app/api/site/[slug]/me/healthcare/route";
import * as apptsApi from "../app/api/admin/appointments/route";
import * as apptApi from "../app/api/admin/appointments/[id]/route";
import * as queueApi from "../app/api/admin/health-queue/route";
import * as doctorsApi from "../app/api/admin/doctors/route";
import * as doctorApi from "../app/api/admin/doctors/[id]/route";
import * as patientsApi from "../app/api/admin/patients/route";
import * as patientApi from "../app/api/admin/patients/[id]/route";
import * as emrApi from "../app/api/admin/health-emr/route";
import * as labApi from "../app/api/admin/health-lab/route";
import * as rxListApi from "../app/api/admin/prescriptions/route";
import * as rxApi from "../app/api/admin/prescriptions/[id]/route";
import * as dispenseApi from "../app/api/admin/prescriptions/[id]/dispense/route";
import * as billsApi from "../app/api/admin/health-billing/route";
import * as billApi from "../app/api/admin/health-billing/[id]/route";
import * as payApi from "../app/api/admin/health-billing/[id]/payments/route";
import * as salesApi from "../app/api/admin/health-reports/sales/route";
import * as servicesApi from "../app/api/admin/health-services/route";
import * as serviceApi from "../app/api/admin/health-services/[id]/route";
import * as settingsApi from "../app/api/admin/health-settings/route";
import * as doctorApptsApi from "../app/api/doctor/profile/appointments/route";
import * as doctorApptApi from "../app/api/doctor/profile/appointments/[id]/route";
import * as doctorRxApi from "../app/api/doctor/profile/prescriptions/route";
import * as patientApptsApi from "../app/api/patient/appointments/route";
import * as patientApptApi from "../app/api/patient/appointments/[id]/route";
import * as patientLabApi from "../app/api/patient/lab-results/route";
import * as patientProfileApi from "../app/api/patient/profile/route";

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

const id = () => randomBytes(12).toString("hex");
async function until<T>(what: string, probe: () => T | null | undefined | false | Promise<T | null | undefined | false>): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const v = await probe();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}
/** A weekday date a few days ahead on the clinic's calendar. */
function openDay(from = 3): string {
  for (let n = from; ; n++) {
    const d = businessNow(DEFAULT_BOOKING_POLICIES, Date.now() + n * 86_400_000).date;
    if (![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) return d;
  }
}
const DAY = openDay();
const HOURS = {
  mon: { open: "09:00", close: "12:00" }, tue: { open: "09:00", close: "12:00" }, wed: { open: "09:00", close: "12:00" },
  thu: { open: "09:00", close: "12:00" }, fri: { open: "09:00", close: "12:00" }, sat: "", sun: "",
};

async function person(role: string, companyId: string | null, extra: Record<string, any> = {}) {
  const user = id();
  const email = extra.email || `${user}@example.com`;
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name: extra.name || role, email, role, status: "ACTIVE", isActive: true, authVersion: 1, ...(extra.verified ? { emailVerified: true } : {}), ...(companyId ? { companyId: { $oid: companyId } } : {}) }],
  });
  const token = await encode({ token: { id: user, sub: user, name: extra.name || role, email, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token, email };
}

async function staff(companyId: string, name: string, permissions: string[]) {
  const p = await person("STAFF", companyId, { name });
  const role = await prisma.role.create({ data: { name: `${name}-${id()}`, companyId, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: p.user, companyId, jobTitle: name, department: "Clinic", roleId: role.id, accessScope: "COMPANY" } as any });
  return p;
}

async function doctor(companyId: string, name: string) {
  const p = await person("DOCTOR", companyId, { name });
  const d = await prisma.doctor.create({ data: { userId: p.user, companyId, loginCode: id(), specialty: "GP" } });
  const profile = await prisma.staffProfile.create({ data: { userId: p.user, companyId, jobTitle: "Doctor", department: "Medical", doctorId: d.id } });
  return { ...p, doctor: d.id, profile: profile.id };
}

async function clinic(opts: { policies?: any; doctors?: number } = {}) {
  const store = id();
  const owner = await person("ADMIN", store, { name: "Owner" });
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: store }, name: "Test Clinic", slug: `c${store}`, category: "Healthcare & Clinics", currency: "KES", contactEmail: "clinic@example.com", userId: { $oid: owner.user }, openingHours: HOURS, serviceBookingPolicies: opts.policies || {} }] as any,
  });
  const service = await prisma.service.create({ data: { companyId: store, name: "HIV Test", price: 1500, duration: "30 min" } });
  const doctors = [];
  for (let n = 0; n < (opts.doctors ?? 1); n++) doctors.push(await doctor(store, `Doctor ${n + 1}`));
  return { store, slug: `c${store}`, owner, service, doctors, dr: doctors[0] };
}
type Clinic = Awaited<ReturnType<typeof clinic>>;

const ADMIN = new Set(
  [salesApi, doctorsApi, doctorApi, apptsApi, apptApi, queueApi, patientsApi, patientApi, emrApi, labApi, rxListApi, rxApi, dispenseApi, billsApi, billApi, payApi, servicesApi, serviceApi, settingsApi]
    .flatMap((m) => Object.values(m as Record<string, any>)),
);
async function call(handler: any, method: string, opts: { token?: string; body?: any; query?: Record<string, string>; params?: any } = {}) {
  const qs = opts.query ? `?${new URLSearchParams(opts.query)}` : "";
  // The wrapper applies the company check by path, as it does in production.
  const req = new NextRequest(`http://localhost/api/${ADMIN.has(handler) ? "admin/" : ""}test${qs}`, {
    method,
    ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
    headers: { "Content-Type": "application/json", "x-forwarded-for": id(), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
  });
  const res = await handler(req as any, { params: opts.params || {} } as any);
  return { status: res.status, json: await res.json() };
}
const slots = async (c: Clinic, query: any = {}) =>
  (await call(publicApi.GET, "GET", { params: { slug: c.slug }, query: { date: DAY, ...query } })).json.data;
const book = (c: Clinic, body: any = {}, token?: string) =>
  call(publicApi.POST, "POST", {
    token, params: { slug: c.slug },
    body: { name: "Asha Test", email: `${id()}@example.com`, phone: "", serviceId: c.service.id, date: DAY, timeSlot: "09:00", ...body },
  });
const patientOf = async (appointmentId: string) => (await prisma.appointment.findUnique({ where: { id: appointmentId } }))!;

const tests: Array<[string, () => Promise<void>]> = [];
const test = (name: string, run: () => Promise<void>) => tests.push([name, run]);

// ---------- A: website booking
test("A1 slots follow opening hours, closed days and service length", async () => {
  const c = await clinic();
  assert.deepEqual((await slots(c)).availableSlots, ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"]);
  const long = await prisma.service.create({ data: { companyId: c.store, name: "Long", price: 1, duration: "1 hour" } });
  assert.equal((await slots(c, { serviceId: long.id })).availableSlots.at(-1), "11:00");
  const d = new Date(`${DAY}T00:00:00Z`);
  while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1);
  const sunday = await slots(c, { date: d.toISOString().slice(0, 10) });
  assert.deepEqual(sunday.availableSlots, []);
  assert.match(sunday.closedReason, /closed/i);
});
test("A2 a booking is saved, holds its slot, and reaches reception and the doctor", async () => {
  const c = await clinic();
  const res = await book(c, { doctorId: c.dr.doctor, notes: "First visit" });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  assert.equal(res.json.data.appointment.status, "PENDING");
  assert.ok(!(await slots(c, { doctorId: c.dr.doctor })).availableSlots.includes("09:00"));
  const apptId = res.json.data.appointment.id;
  const queue = await call(queueApi.GET, "GET", { token: c.owner.token, query: { date: DAY } });
  assert.equal(queue.json.data[0].patientName, "Asha Test");
  assert.equal(queue.json.data[0].time, "09:00");
  const mine = await call(doctorApptsApi.GET, "GET", { token: c.dr.token });
  assert.deepEqual(mine.json.data.map((a: any) => [a.id, a.timeSlot, a.notes]), [[apptId, "09:00", "First visit"]]);
  const admin = await call(apptsApi.GET, "GET", { token: c.dr.token });
  assert.equal(admin.json.data.data.length, 1, "a doctor sees their own appointments in the admin list");
  assert.ok(notices.some((n) => n.resourceId === apptId && n.recipientPolicy.type === "COMPANY_ADMINS"));
  assert.ok(notices.some((n) => n.resourceId === apptId && n.recipientPolicy.userIds?.includes(c.dr.user)));
});
test("A3 ten people racing for one slot: exactly one gets it", async () => {
  const c = await clinic();
  const all = await Promise.all(Array.from({ length: 10 }, (_, n) => book(c, { name: `Racer ${n}`, doctorId: n % 2 ? c.dr.doctor : undefined })));
  assert.equal(all.filter((r) => r.status === 201).length, 1, all.map((r) => r.status).join());
  assert.equal(await prisma.appointment.count({ where: { companyId: c.store } }), 1);
});
test("A4 bad requests are refused", async () => {
  const c = await clinic();
  const other = await clinic();
  await prisma.service.create({ data: { companyId: c.store, name: "Off", price: 1, duration: "30 min", status: "INACTIVE" } });
  for (const [why, body] of Object.entries({
    past: { date: "2020-01-06" }, "31 Feb": { date: "2027-02-31" }, closed: { timeSlot: "20:00" }, "bad time": { timeSlot: "99:99" },
    "inactive service": { serviceId: undefined, service: "Off" }, "unknown service": { serviceId: other.service.id },
    "other clinic's doctor": { doctorId: other.dr.doctor }, email: { email: "nope" }, name: { name: "" },
  })) {
    const r = await book(c, body);
    assert.ok(r.status >= 400 && r.status < 500, `${why}: ${r.status} ${JSON.stringify(r.json)}`);
  }
  assert.equal(await prisma.appointment.count({ where: { companyId: c.store } }), 0);
});
test("A5 a stranger's email never links or reveals their account", async () => {
  const c = await clinic();
  const victim = await person("CONSUMER", (await clinic()).store, { name: "Victim Realname", email: `${id()}@example.com` });
  const r = await book(c, { name: "Typed Name", email: victim.email });
  assert.equal(r.status, 201);
  const a = await patientOf(r.json.data.appointment.id);
  assert.notEqual(a.userId, victim.user);
  assert.equal(a.contactEmail, victim.email);
  const list = await call(patientsApi.GET, "GET", { token: c.owner.token });
  assert.ok(!JSON.stringify(list.json).includes("Victim Realname"));
  assert.equal(list.json.data[0].email, victim.email, "reception still sees the address that was typed");
  // Staff who share the clinic are not turned into patients either.
  const s = await book(c, { email: c.owner.email, timeSlot: "10:00" });
  assert.notEqual((await patientOf(s.json.data.appointment.id)).userId, c.owner.user);
  // The same person coming back is filed together.
  const again = await book(c, { name: "Typed Name", email: victim.email, timeSlot: "11:00" });
  assert.equal((await patientOf(again.json.data.appointment.id)).userId, a.userId);
});
test("A6 leave, shifts and double requests", async () => {
  const c = await clinic({ doctors: 2 });
  await prisma.staffSchedule.create({ data: { companyId: c.store, staffId: c.doctors[1].profile, dayOfWeek: new Date(`${DAY}T00:00:00Z`).getUTCDay(), startTime: "10:00", endTime: "12:00" } });
  assert.equal((await slots(c, { doctorId: c.doctors[1].doctor })).availableSlots[0], "10:00");
  await prisma.staffLeave.create({ data: { companyId: c.store, userId: c.dr.user, leaveType: "ANNUAL", startDate: new Date(`${DAY}T00:00:00Z`), endDate: new Date(`${DAY}T00:00:00Z`), status: "APPROVED", reason: "x" } as any });
  assert.deepEqual((await slots(c, { doctorId: c.dr.doctor })).availableSlots, []);
  assert.equal((await slots(c)).availableSlots[0], "10:00");
  const email = `${id()}@example.com`;
  assert.equal((await book(c, { email, timeSlot: "10:00" })).status, 201);
  assert.equal((await book(c, { email, timeSlot: "10:00" })).status, 409);
});
test("A7 automatic confirmation gives the patient a doctor", async () => {
  const c = await clinic({ policies: { confirmationMode: "AUTO" } });
  const r = await book(c);
  assert.equal(r.json.data.appointment.status, "CONFIRMED");
  assert.equal(r.json.data.appointment.doctorName, "Doctor 1");
});

// ---------- B: messages
test("B1 the patient is told, without naming the service", async () => {
  const c = await clinic();
  const email = `${id()}@example.com`;
  const r = await book(c, { email });
  const first = await until("the received message", () => mail.find((m) => m.recipient === email));
  assert.match(first.data.message, /received your appointment request/);
  const apptId = r.json.data.appointment.id;
  const put = (body: any) => call(apptApi.PUT, "PUT", { token: c.owner.token, params: { id: apptId }, body });
  assert.equal((await put({ status: "CONFIRMED", doctorId: c.dr.doctor })).status, 200);
  await until("the confirmation", () => mail.find((m) => m.recipient === email && /is confirmed/.test(m.data.message)));
  assert.equal((await put({ time: "10:00" })).status, 200);
  await until("the move", () => mail.find((m) => m.recipient === email && /has moved to .* 10:00/.test(m.data.message)));
  assert.equal((await put({ status: "CANCELED", reason: "Doctor unwell" })).status, 200);
  await until("the cancellation", () => mail.find((m) => m.recipient === email && /cancelled/.test(m.data.message)));
  assert.ok(!JSON.stringify([...mail, ...notices]).includes("HIV"));
  assert.equal(mail.filter((m) => m.recipient === email).length, 4, "one message per change");
});
test("B2 a failed message is retried, once", async () => {
  const c = await clinic();
  const email = `${id()}@example.com`;
  mailWorks = false;
  const r = await book(c, { email });
  const apptId = r.json.data.appointment.id;
  await until("the failure", async () => ((await patientOf(apptId)).customerUpdates as any)?.[0]?.status === "FAILED");
  mailWorks = true;
  await prisma.appointment.update({ where: { id: apptId }, data: { customerUpdateDueAt: new Date(0) } });
  await Promise.all([retryAppointmentUpdates(), retryAppointmentUpdates()]);
  assert.equal(mail.filter((m) => m.recipient === email).length, 1);
  assert.equal((await patientOf(apptId)).customerUpdateDueAt, null);
});
test("B3 reminders go out once, and only for confirmed visits", async () => {
  const c = await clinic();
  const email = `${id()}@example.com`;
  const r = await book(c, { email });
  const due = Date.parse(`${DAY}T09:00:00Z`) - DEFAULT_BOOKING_POLICIES.timezoneOffsetMinutes * 60_000 - 5 * 3_600_000;
  const reminders = () => mail.filter((m) => m.recipient === email && /reminder/.test(m.data.message)).length;
  await sendAppointmentReminders(due);
  assert.equal(reminders(), 0, "a pending request is not reminded");
  await call(queueApi.PATCH, "PATCH", { token: c.owner.token, body: { appointmentId: r.json.data.appointment.id, status: "CONFIRMED" } });
  await sendAppointmentReminders(due - 3 * 86_400_000);
  assert.equal(reminders(), 0, "too early");
  await Promise.all([sendAppointmentReminders(due), sendAppointmentReminders(due)]);
  await sendAppointmentReminders(due);
  assert.equal(reminders(), 1);
  const a = await patientOf(r.json.data.appointment.id);
  await prisma.referral.create({ data: { companyId: c.store, patientId: a.patientId!, createdByUserId: c.owner.user, targetDepartmentOrFacility: "Oncology", reason: "Biopsy", followUpDate: new Date(Date.now() + 3_600_000) } });
  await sendFollowUpReminders();
  await sendFollowUpReminders();
  const follow = mail.filter((m) => m.recipient === email && /follow-up is due/.test(m.data.message));
  assert.equal(follow.length, 1);
  assert.ok(!/Oncology|Biopsy/.test(JSON.stringify(follow)));
});

// ---------- C: reception, queue, doctor
test("C1 the visit moves through the queue in order", async () => {
  const c = await clinic();
  const r = await book(c, { doctorId: c.dr.doctor });
  const appointmentId = r.json.data.appointment.id;
  const move = async (status: string) => (await call(queueApi.PATCH, "PATCH", { token: c.owner.token, body: { appointmentId, status } })).status;
  assert.equal(await move("COMPLETED"), 409);
  for (const s of ["CONFIRMED", "CHECKED_IN", "WAITING", "IN_CONSULTATION", "COMPLETED"]) assert.equal(await move(s), 200, s);
  assert.equal(await move("PENDING"), 409);
  assert.ok(notices.some((n) => n.resourceId === appointmentId && /arrived/.test(n.title) && n.recipientPolicy.userIds[0] === c.dr.user));
});
test("C2 reception cannot double-book a doctor, or use another clinic's people", async () => {
  const c = await clinic();
  const other = await clinic();
  const made = await call(patientsApi.POST, "POST", { token: c.owner.token, body: { name: "Walk In", email: `${id()}@example.com` } });
  assert.equal(made.status, 201, JSON.stringify(made.json));
  const at = (body: any) => call(apptsApi.POST, "POST", { token: c.owner.token, body: { userId: made.json.data.userId, doctorId: c.dr.doctor, service: "HIV Test", date: DAY, time: "09:00", status: "CONFIRMED", ...body } });
  assert.equal((await at({})).status, 201);
  assert.equal((await at({ time: "09:15" })).status, 409, "overlap");
  assert.equal((await at({ time: "09:30" })).status, 201);
  assert.equal((await at({ time: "10:30", doctorId: undefined })).status, 201, "a doctor can be chosen later");
  assert.equal((await at({ time: "11:00", doctorId: other.dr.doctor })).status, 404);
  assert.equal((await at({ time: "11:00", userId: other.dr.user })).status, 404);
  assert.equal((await at({ time: "11:00", status: "COMPLETED" })).status, 400);
});
test("C3 a doctor manages their own visits only", async () => {
  const c = await clinic({ doctors: 2 });
  const r = await book(c, { doctorId: c.dr.doctor });
  const p = { id: r.json.data.appointment.id };
  assert.equal((await call(doctorApptApi.PUT, "PUT", { token: c.doctors[1].token, params: p, body: { status: "CONFIRMED" } })).status, 404);
  assert.equal((await call(doctorApptApi.PUT, "PUT", { token: c.dr.token, params: p, body: { status: "CONFIRMED", notes: "Fasting" } })).status, 200);
  assert.equal((await patientOf(p.id)).notes, "Fasting");
  await prisma.doctor.update({ where: { id: c.dr.doctor }, data: { status: "INACTIVE" } });
  assert.equal((await call(doctorApptsApi.GET, "GET", { token: c.dr.token })).status, 403);
});
test("C4 deleting an appointment cancels it and keeps the history", async () => {
  const c = await clinic();
  const r = await book(c);
  const p = { id: r.json.data.appointment.id };
  assert.equal((await call(apptApi.DELETE, "DELETE", { token: c.owner.token, params: p })).status, 200);
  assert.equal((await patientOf(p.id)).status, "CANCELED");
  assert.ok((await slots(c)).availableSlots.includes("09:00"));
});

// ---------- D: patient's own access
test("D1 a signed-in patient sees, moves and cancels their visit", async () => {
  const c = await clinic();
  const me = await person("PATIENT", null, { name: "Me" });
  const r = await book(c, {}, me.token);
  const apptId = r.json.data.appointment.id;
  const params = { slug: c.slug };
  const home = await call(mineApi.GET, "GET", { token: me.token, params });
  assert.deepEqual(home.json.data.appointments.map((a: any) => [a.id, a.time]), [[apptId, "09:00"]]);
  const change = (body: any, token = me.token) => call(mineApi.PATCH, "PATCH", { token, params, body: { id: apptId, ...body } });
  assert.equal((await change({ action: "cancel" }, (await person("PATIENT", null)).token)).status, 404, "someone else's");
  assert.equal((await change({ action: "reschedule", date: DAY, time: "20:00" })).status, 409);
  assert.equal((await change({ action: "reschedule", date: DAY, time: "11:00" })).json.data.time, "11:00");
  const portal = await call(patientApptsApi.GET, "GET", { token: me.token });
  assert.equal(portal.json.data[0].timeSlot, "11:00");
  assert.equal((await call(patientApptApi.PUT, "PUT", { token: me.token, params: { id: apptId }, body: { status: "COMPLETED" } })).status, 403);
  assert.equal((await call(patientApptApi.PUT, "PUT", { token: me.token, params: { id: apptId }, body: { status: "CANCELED", notes: "Travelling" } })).status, 200);
  assert.equal((await patientOf(apptId)).cancellationReason, "Travelling");
});
test("D2 earlier bookings appear only once the email is proved", async () => {
  const c = await clinic();
  const verified = await person("USER", null, { verified: true });
  const unverified = await person("USER", null);
  await book(c, { email: verified.email });
  await book(c, { email: unverified.email, timeSlot: "10:00" });
  const count = async (token: string) => (await call(mineApi.GET, "GET", { token, params: { slug: c.slug } })).json.data.appointments.length;
  assert.equal(await count(verified.token), 1);
  assert.equal(await count(unverified.token), 0);
  const r = await call(patientProfileApi.PUT, "PUT", { token: verified.token, body: { email: unverified.email } });
  assert.equal(r.status, 400, "taking someone's address must not open their bookings");
});
test("D3 the portal shows a person their own records only", async () => {
  const c = await clinic();
  const me = await person("PATIENT", c.store);
  for (const token of [c.owner.token, c.dr.token, (await person("ADMIN", null)).token]) {
    assert.equal((await call(patientLabApi.GET, "GET", { token, query: { patientId: me.user } })).status, 403);
  }
  assert.equal((await call(patientLabApi.GET, "GET", { token: me.token, query: { patientId: me.user } })).status, 200);
});
test("D4 the change cut-off holds", async () => {
  const c = await clinic({ policies: { changeCutoffHours: 720 } });
  const me = await person("PATIENT", null);
  const r = await book(c, {}, me.token);
  const x = await call(mineApi.PATCH, "PATCH", { token: me.token, params: { slug: c.slug }, body: { id: r.json.data.appointment.id, action: "cancel" } });
  assert.equal(x.status, 409);
});

// ---------- E: clinical records and roles
async function withPatient(c: Clinic) {
  const r = await book(c, { doctorId: c.dr.doctor });
  const a = await patientOf(r.json.data.appointment.id);
  return { patientId: a.patientId!, userId: a.userId, appointmentId: a.id };
}
test("E1 consultation, prescription, lab and dispensing connect", async () => {
  const c = await clinic();
  const p = await withPatient(c);
  const enc = await call(emrApi.POST, "POST", { token: c.dr.token, body: { patientId: p.patientId, appointmentId: p.appointmentId, clinicalNotes: "Cough", bloodPressure: "120/80" } });
  assert.equal(enc.status, 201, JSON.stringify(enc.json));
  const rx = await call(doctorRxApi.POST, "POST", { token: c.dr.token, body: { patientId: p.patientId, medication: "Amoxicillin", dosage: "500mg" } });
  assert.equal(rx.status, 201, JSON.stringify(rx.json));
  const params = { id: rx.json.data.id };
  const edited = await call(rxApi.PUT, "PUT", { token: c.dr.token, params, body: { dosage: "250mg", notes: "N/A" } });
  assert.equal(edited.status, 200, JSON.stringify(edited.json));
  const saved = await prisma.prescription.findUnique({ where: { id: params.id } });
  assert.equal(saved?.dosage, "250mg", "editing a prescription must not delete it");
  assert.equal((await call(rxApi.PUT, "PUT", { token: c.dr.token, params, body: { status: "DISPENSED" } })).status, 400);

  const product = await prisma.product.create({ data: { name: "Amoxicillin 250mg", companyId: c.store } as any });
  const item = await prisma.inventoryItem.create({ data: { companyId: c.store, productId: product.id, quantity: 5 } });
  const pharmacist = await staff(c.store, "Pharmacist", ["healthcare.view", "healthcare.pharmacy"]);
  const dispense = (quantity: number) => call(dispenseApi.POST, "POST", { token: pharmacist.token, params, body: { inventoryItemId: item.id, quantity, generateInvoice: true, amount: 300 } });
  assert.equal((await dispense(9)).status, 409, "not enough stock");
  const both = await Promise.all([dispense(2), dispense(2)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await prisma.inventoryItem.findUnique({ where: { id: item.id } }))?.quantity, 3);
  assert.equal(await prisma.patientInvoices.count({ where: { companyId: c.store, patientId: p.userId } }), 1);
  assert.equal((await call(rxApi.DELETE, "DELETE", { token: c.dr.token, params })).status, 409);

  const lab = await call(labApi.POST, "POST", { token: c.dr.token, body: { patientId: p.patientId, testName: "FBC" } });
  const tech = await staff(c.store, "Lab", ["healthcare.view", "healthcare.lab"]);
  const patch = (body: any) => call(labApi.PATCH, "PATCH", { token: tech.token, body: { id: lab.json.data.id, ...body } });
  assert.equal((await patch({ status: "VERIFIED" })).status, 400, "nothing to verify yet");
  assert.equal((await patch({ status: "COMPLETED", results: { hb: 13 } })).status, 200);
  assert.equal((await patch({ status: "VERIFIED" })).status, 200);
  assert.equal((await patch({ results: { hb: 2 } })).status, 409, "a verified result is fixed");
  assert.ok((await prisma.auditLog.count({ where: { userId: c.dr.user, action: "CLINIC_ENCOUNTER_RECORDED" } })) > 0);
});
test("E2 each role reaches its own work and no further", async () => {
  const c = await clinic();
  const p = await withPatient(c);
  await call(emrApi.POST, "POST", { token: c.dr.token, body: { patientId: p.patientId, clinicalNotes: "Private note", pulseRate: 70 } });
  const nurse = await staff(c.store, "Nurse", ["healthcare.view", "healthcare.triage"]);
  const desk = await staff(c.store, "Desk", ["healthcare.view", "customers.create", "customers.edit", "pos.create_sale"]);
  const pharmacist = await staff(c.store, "Pharm", ["healthcare.view", "healthcare.pharmacy"]);
  const seller = await staff(c.store, "Seller", ["orders.view"]);
  const emr = (token: string) => call(emrApi.GET, "GET", { token, query: { patientId: p.patientId } });
  const vitals = await emr(nurse.token);
  assert.equal(vitals.status, 200);
  assert.equal(vitals.json.data.encounters[0].pulseRate, 70);
  assert.ok(!JSON.stringify(vitals.json).includes("Private note"));
  assert.equal((await call(emrApi.POST, "POST", { token: nurse.token, body: { patientId: p.patientId, temperature: 37 } })).status, 201);
  assert.equal((await call(emrApi.POST, "POST", { token: nurse.token, body: { patientId: p.patientId, assessment: "Flu" } })).status, 403);
  for (const t of [desk, pharmacist, seller]) assert.equal((await emr(t.token)).status, 403);
  assert.equal((await call(rxListApi.GET, "GET", { token: pharmacist.token })).status, 200);
  assert.equal((await call(rxListApi.GET, "GET", { token: desk.token })).status, 403);
  assert.equal((await call(queueApi.GET, "GET", { token: desk.token, query: { date: DAY } })).status, 200);
  assert.equal((await call(queueApi.GET, "GET", { token: seller.token, query: { date: DAY } })).status, 403);
  assert.equal((await call(billsApi.GET, "GET", { token: seller.token })).status, 403);

  const pages = async (s: any) => {
    const ctx = await resolveAuthorizationContext({ id: s.user, role: "STAFF", companyId: c.store } as any, c.store);
    return ["health-queue", "health-prescriptions", "health-lab", "health-billing", "health-referrals"].filter((x) => canAccessRoute(ctx, `/admin/${c.slug}/${x}`).allowed);
  };
  assert.deepEqual(await pages(nurse), ["health-queue"]);
  assert.deepEqual(await pages(pharmacist), ["health-queue", "health-prescriptions"]);
  assert.deepEqual(await pages(desk), ["health-queue", "health-billing"]);
});
test("E3 one clinic cannot reach another's records", async () => {
  const c = await clinic();
  const other = await clinic();
  const p = await withPatient(c);
  const rx = await prisma.prescription.create({ data: { companyId: c.store, patientId: p.patientId, doctorId: c.dr.doctor, medication: "X", dosage: "1" } });
  const bill = await prisma.patientInvoices.create({ data: { companyId: c.store, patientId: p.userId, amount: 10, items: [] } });
  const token = other.owner.token;
  const tries: Record<string, Promise<{ status: number }>> = {
    emr: call(emrApi.GET, "GET", { token, query: { patientId: p.patientId } }),
    patient: call(patientApi.GET, "GET", { token, params: { id: p.patientId } }),
    "patient edit": call(patientApi.PUT, "PUT", { token, params: { id: p.patientId }, body: { name: "x" } }),
    rx: call(rxApi.GET, "GET", { token, params: { id: rx.id } }),
    "rx edit": call(rxApi.PUT, "PUT", { token, params: { id: rx.id }, body: { dosage: "9" } }),
    "rx delete": call(rxApi.DELETE, "DELETE", { token, params: { id: rx.id } }),
    bill: call(billApi.GET, "GET", { token, params: { id: bill.id } }),
    pay: call(payApi.POST, "POST", { token, params: { id: bill.id }, body: { amount: 1, method: "CASH" } }),
    appointment: call(apptApi.PUT, "PUT", { token, params: { id: p.appointmentId }, body: { status: "CONFIRMED" } }),
    queue: call(queueApi.PATCH, "PATCH", { token, body: { appointmentId: p.appointmentId, status: "CONFIRMED" } }),
    "by companyId": call(patientsApi.GET, "GET", { token, query: { companyId: c.store } }),
  };
  for (const [what, r] of Object.entries(tries)) assert.ok([403, 404].includes((await r).status), `${what}: ${(await r).status}`);
  assert.equal((await prisma.prescription.findUnique({ where: { id: rx.id } }))?.dosage, "1");
});
test("E4 patient files: no login takeover, no lost history", async () => {
  const c = await clinic();
  const desk = await staff(c.store, "Desk", ["healthcare.view", "healthcare.manage"]);
  const file = await prisma.patient.create({ data: { userId: c.owner.user } });
  const steal = await call(patientApi.PUT, "PUT", { token: desk.token, params: { id: file.id }, body: { email: "attacker@example.com" } });
  assert.equal(steal.status, 403);
  assert.equal((await prisma.user.findUnique({ where: { id: c.owner.user } }))?.email, c.owner.email);
  const p = await withPatient(c);
  assert.equal((await call(patientApi.PUT, "PUT", { token: desk.token, params: { id: p.patientId }, body: { phone: "0700000001" } })).status, 200);
  assert.equal((await prisma.user.findUnique({ where: { id: p.userId } }))?.name, "Asha Test", "unsent fields stay");
  assert.equal((await call(patientApi.DELETE, "DELETE", { token: desk.token, params: { id: p.patientId } })).status, 409);
  const elsewhere = await person("CONSUMER", (await clinic()).store, { name: "Elsewhere Name" });
  const add = () => call(patientsApi.POST, "POST", { token: c.owner.token, body: { name: "At The Desk", email: elsewhere.email } });
  const added = await add();
  assert.deepEqual([added.status, added.json.data.name, added.json.data.email], [201, "At The Desk", elsewhere.email], "an account at another store is no obstacle");
  assert.notEqual(added.json.data.userId, elsewhere.user);
});

// ---------- F: billing, settings, services
test("F1 invoices are paid in parts, never twice", async () => {
  const c = await clinic();
  const p = await withPatient(c);
  const made = await call(billsApi.POST, "POST", { token: c.owner.token, body: { patientId: p.userId, amount: 1000, invoiceDate: DAY, items: ["Consultation"], status: "PAID" } });
  assert.equal(made.status, 201, JSON.stringify(made.json));
  assert.equal(made.json.data.status, "PENDING", "paid only through a payment");
  const params = { id: made.json.data.id };
  const pay = (amount: number, reference?: string) => call(payApi.POST, "POST", { token: c.owner.token, params, body: { amount, method: "MPESA", reference } });
  const first = await pay(400, "QX1");
  assert.deepEqual([first.json.data.status, first.json.data.balance], ["PARTIALLY_PAID", 600]);
  assert.equal((await pay(100, "QX1")).status, 409, "same receipt");
  assert.equal((await pay(601)).status, 400, "more than is owed");
  const dash = await getHealthcareDashboardData(c.store);
  assert.equal(dash.metrics.outstandingBalance, 600);
  const report = await call(salesApi.GET, "GET", { token: c.owner.token });
  assert.deepEqual([report.json.data.totalSales, report.json.data.billed, report.json.data.outstanding], [400, 1000, 600]);
  const race = await Promise.all([pay(600), pay(600)]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  const done = await prisma.patientInvoices.findUnique({ where: params });
  assert.deepEqual([done?.status, done?.amountPaid, done?.payments.length], ["PAID", 1000, 2]);
  assert.equal((await call(billApi.PUT, "PUT", { token: c.owner.token, params, body: { amount: 5 } })).status, 409);
  assert.equal((await call(billApi.DELETE, "DELETE", { token: c.owner.token, params })).status, 409);
});
test("F2 settings change what patients are offered", async () => {
  const c = await clinic({ policies: { propertySettings: { keep: 1 } } });
  const save = (body: any) => call(settingsApi.PUT, "PUT", { token: c.owner.token, body });
  assert.equal((await save({ openingHours: { mon: { open: "17:00", close: "09:00" } } })).status, 400);
  const week = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, { open: "14:00", close: "16:00" }]));
  const r = await save({ clinicName: "Renamed", openingHours: week, booking: { confirmationMode: "AUTO", slotIntervalMinutes: 60 } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual((await slots(c)).availableSlots, ["14:00", "15:00"]);
  const saved = (await prisma.company.findUnique({ where: { id: c.store } }))!.serviceBookingPolicies as any;
  assert.equal(saved.propertySettings.keep, 1);
  await save({ booking: { closedDates: [DAY] } });
  assert.match((await slots(c)).closedReason, /closed/);
});
test("F3 a service switched off leaves the booking page at once", async () => {
  const c = await clinic();
  const made = await call(servicesApi.POST, "POST", { token: c.owner.token, body: { name: "Dental", price: 500, duration: "45 min" } });
  const names = async () => (await slots(c)).services.map((s: any) => s.name);
  assert.deepEqual(await names(), ["Dental", "HIV Test"]);
  assert.equal((await call(serviceApi.PUT, "PUT", { token: c.owner.token, params: { id: made.json.data.id }, body: { status: "INACTIVE" } })).status, 200);
  assert.deepEqual(await names(), ["HIV Test"]);
  const shown = JSON.stringify(await slots(c));
  assert.ok(!/loginCode|@example\.com/.test(shown), "no private doctor details");
});
test("F5 a doctor added in the dashboard can work, and appears on the website", async () => {
  const c = await clinic({ doctors: 0 });
  const made = await call(doctorsApi.POST, "POST", { token: c.owner.token, body: { name: "New Doctor", email: `${id()}@example.com`, specialty: "ENT", bio: "Speaks Swahili" } });
  assert.equal(made.status, 201, JSON.stringify(made.json));
  const d = made.json.data.data;
  const ctx = await resolveAuthorizationContext({ id: d.userId, role: "DOCTOR", companyId: c.store } as any, c.store);
  assert.ok(ctx.permissions.includes("healthcare.manage") && !ctx.permissions.includes("pos.create_sale"));
  // The form sends the list's placeholders back.
  const saved = await call(doctorApi.PUT, "PUT", { token: c.owner.token, params: { id: d.id }, body: { ...d, name: "New Doctor", specialty: "ENT surgery" } });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  const row = await prisma.doctor.findUnique({ where: { id: d.id }, include: { User: true } });
  assert.deepEqual([row?.phone, row?.profilePicture, row?.User?.phone, row?.bio], [null, null, null, "Speaks Swahili"]);
  const shown = (await slots(c)).doctors[0];
  assert.deepEqual([shown.name, shown.specialty, shown.bio], ["New Doctor", "ENT surgery", "Speaks Swahili"]);
  // An owner who also sees patients keeps their sign-in.
  const own = await prisma.doctor.create({ data: { userId: c.owner.user, companyId: c.store, loginCode: id() } });
  const hr = await staff(c.store, "HR", ["staff.edit"]);
  assert.equal((await call(doctorApi.PUT, "PUT", { token: hr.token, params: { id: own.id }, body: { email: "attacker@example.com" } })).status, 403);
});
test("F4 opening hours are read in every saved form", async () => {
  assert.deepEqual(readOpeningHours({ monday: "8:00 AM - 5:30 PM" }).mon, { open: "08:00", close: "17:30" });
  assert.equal(readOpeningHours('{"sun":""}').sun, "closed");
  assert.equal(readOpeningHours("Mon-Fri 8-5").mon, null);
});

// ---------- G: what people see
(globalThis as any).React = React;
const quiet = { AppRouter: { push() {}, replace() {}, refresh() {}, prefetch() {}, back() {}, forward() {} } };
function site(data: any, editor: any = {}) {
  const { AppRouterContext } = require("next/dist/shared/lib/app-router-context.shared-runtime");
  const store = { id: id(), name: "Test Clinic", slug: "test-clinic", ...data };
  return renderToStaticMarkup(
    createElement(AppRouterContext.Provider, { value: quiet.AppRouter },
      createElement(EditableContentProvider as any, { tenantSlug: "test-clinic", componentOverrides: {}, ...editor },
        createElement(StoreContextProvider as any, { initialStore: store, userRole: "USER", userId: "" },
          createElement(HealthCareSite as any, { pageData: store, companyId: store.id })))),
  );
}
const sections = HEALTHCARE_SECTIONS.map((s: any) => ({ ...s, visible: true, content: JSON.parse(JSON.stringify(s.defaultContent || {})) }));
const FULL = {
  currency: "KES", contactPhone: "+254700000001", openingHours: HOURS,
  services: [{ id: id(), name: "Dental", price: 3500, duration: "45 min" }],
  Doctor: [{ id: id(), name: "Grace Wanjiru", subtitle: "GP" }],
  testimonials: [{ author: "Asha", quote: "They listened to me.", rating: 4 }],
  faqs: [{ question: "Parking?", answer: "Behind the clinic." }],
};
test("G1 a clinic with nothing added makes no claims", async () => {
  for (const html of [site({}), site({ sections })]) {
    // Text only: styles and picture addresses are full of digits.
    const words = html.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " ");
    assert.equal(words.match(/certified|satisfaction|24\/7|10k|4\.9|insurance|NHIF|telehealth|Alice Smith|Jane Doe|harmonyhealth|\b555\b/i)?.[0], undefined);
    assert.equal(html.match(/<section id="(doctors|services|testimonials|faqs|news)"/)?.[0], undefined, "empty sections are hidden");
  }
  assert.match(site({ sections }, { isEditorMode: true }), /add them under Doctors/);
});
test("G2 the home page shows the clinic's records, and its links work", async () => {
  const html = site({ ...FULL, sections });
  for (const text of ["Dental", "KES 3,500", "45 min", "Grace Wanjiru", "They listened to me.", "Asha", "Behind the clinic.", "09:00 to 12:00", "+254700000001"]) assert.ok(html.includes(text), text);
  assert.ok(html.indexOf('id="services"') < html.indexOf('id="about"'), "services come before the story");
  const links = [...html.matchAll(/href="([^"#]+)"/g)].map((m) => m[1]).filter((h) => !/^(https?:\/\/www\.google|tel:|mailto:)/.test(h));
  assert.ok(links.some((l) => l.includes("/healthcare/booking?serviceId=" + FULL.services[0].id)));
  assert.ok(links.some((l) => l.includes("doctorId=" + FULL.Doctor[0].id)));
  const { existsSync } = await import("fs");
  for (const l of links) {
    const page = l.replace(/^https?:\/\/[^/]+/, "").replace(/\?.*/, "").replace(/^\/site\/test-clinic/, "");
    assert.ok(existsSync(`app/site/[slug]${page}/page.tsx`), `no page for ${l}`);
  }
});
test("G3 builder edits change the wording, not the records", async () => {
  const html = site({ ...FULL, sections }, { componentOverrides: { "healthcare.home.doctors.title": "Our caring team", "healthcare.home.doctors.doctor0.name": "Somebody Else" } });
  assert.ok(html.includes("Our caring team") && html.includes("Grace Wanjiru") && !html.includes("Somebody Else"));
});
test("G4 clinic screens show live records and the right actions", async () => {
  const c = await clinic();
  const p = await withPatient(c);
  await prisma.patientInvoices.create({ data: { companyId: c.store, patientId: p.userId, amount: 900, amountPaid: 400, status: "PARTIALLY_PAID", items: ["Visit"] } });
  await prisma.prescription.create({ data: { companyId: c.store, patientId: p.patientId, doctorId: c.dr.doctor, medication: "Ibuprofen", dosage: "200mg" } });
  const show = (C: any, props: any) => renderToStaticMarkup(createElement(C, { companyId: c.store, initialPatients: [], initialDoctors: [], ...props }));
  const bills = show(BillingManagerClient, { currency: "KES", initialInvoices: await getClinicInvoices(c.store, "KES") });
  assert.ok(bills.includes("KES 900.00") && bills.includes("KES 500.00 left") && bills.includes("Record a payment for Asha Test"));
  assert.ok(!bills.includes("Delete invoice"), "a part-paid invoice cannot be deleted");
  const rx = await getClinicPrescriptions(c.store);
  const pharmacy = show(PrescriptionManager, { initialPrescriptions: rx, canPrescribe: false });
  assert.ok(pharmacy.includes("Dispense Ibuprofen") && !pharmacy.includes("Edit prescription") && !pharmacy.includes("Add New Prescription"));
  assert.ok(show(PrescriptionManager, { initialPrescriptions: rx, canPrescribe: true }).includes("Edit prescription"));
  const visits = show(AppointmentsScreen, { initialAppointments: await getClinicAppointments(c.store) });
  assert.ok(visits.includes("Asha Test") && visits.includes("09:00 AM") && visits.includes("Pending"));
  const day = { isOpen: true, open: "09:00", close: "12:00" };
  const settings = show(SettingsScreen, { slug: c.slug, initialSettings: { clinicName: "T", clinicAddress: "", clinicEmail: "", contactPhone: "", mpesaShortcode: "", hours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: { ...day, isOpen: false } }, booking: { confirmationMode: "MANUAL", slotIntervalMinutes: 30, minNoticeMinutes: 60, changeCutoffHours: 0, allowCustomerCancel: true, allowCustomerReschedule: true, closedDates: ["2026-12-25"] } } });
  assert.ok(settings.includes("Sunday") && settings.includes("2026-12-25"));
});

(async () => {
  const pattern = process.argv[2] ? new RegExp(process.argv[2]) : null;
  let failed = 0;
  let passed = 0;
  // The race tests rely on the same unique indexes as production.
  await prisma.$runCommandRaw({ createIndexes: "User", indexes: [{ key: { email: 1 }, name: "User_email_key", unique: true }] });
  for (const [name, run] of tests) {
    if (pattern && !pattern.test(name)) continue;
    try {
      await run();
      passed++;
      console.log(`  ok   ${name}`);
    } catch (error: any) {
      failed++;
      console.error(`  FAIL ${name}\n       ${String(error?.stack || error).split("\n").slice(0, 6).join("\n       ")}`);
    }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
})();
