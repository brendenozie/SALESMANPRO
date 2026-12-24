/**
 * lib/healthcare/appointmentNotifier.ts
 *
 * Tells the patient, the doctor and the clinic what happened to an appointment.
 *
 * Works like lib/services/bookingNotifier.ts: the message is saved on the appointment in the same
 * transaction as the change, then sent, and the cron worker retries what a gateway refused.
 *
 * Messages to patients and alerts to staff never name the service: "HIV test" on a lock screen is a disclosure.
 */
import { randomBytes } from "crypto";
import prisma from "@/server/db/prismadb";
import { NotificationService } from "@/lib/notifications/notificationService";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { businessNow, normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import { isGuestEmail } from "@/lib/healthcare/patients";

export type AppointmentEvent = "RECEIVED" | "CONFIRMED" | "RESCHEDULED" | "RESCHEDULE_RECEIVED" | "CANCELLED";

interface PatientUpdate {
  id: string;
  message: string;
  status: "PENDING" | "SENT" | "FAILED" | "NO_CHANNEL";
  attempts: number;
  at: string;
  channel?: string;
  error?: string;
  sentAt?: string;
}

const MAX_ATTEMPTS = 5;
const RETRY_MINUTES = [2, 10, 30, 120];

export const whenText = (date: Date) =>
  `${new Date(date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} at ${new Date(date).toISOString().slice(11, 16)}`;

function describe(event: AppointmentEvent, a: any): string {
  const when = whenText(a.date);
  const text: Record<AppointmentEvent, string> = {
    RECEIVED: `we have received your appointment request for ${when}. We will let you know once it is confirmed.`,
    CONFIRMED: `your appointment on ${when} is confirmed.`,
    RESCHEDULED: `your appointment has moved to ${when}.`,
    RESCHEDULE_RECEIVED: `we have received your request to move your appointment to ${when}. We will confirm the new time shortly.`,
    CANCELLED: `your appointment on ${when} has been cancelled.`,
  };
  return `Hello ${a.contactName || a.user?.name || "there"}, ${text[event]}\n\nRef: ${String(a.id).slice(-8).toUpperCase()} - ${a.company?.name || "Your clinic"}`;
}

/** Fields to merge into the write that makes the change. */
export function queueAppointmentUpdate(appointment: any, event: AppointmentEvent) {
  const previous: PatientUpdate[] = Array.isArray(appointment.customerUpdates) ? appointment.customerUpdates : [];
  const update: PatientUpdate = {
    id: randomBytes(8).toString("hex"),
    message: describe(event, appointment),
    status: "PENDING",
    attempts: 0,
    at: new Date().toISOString(),
  };
  return { customerUpdates: [...previous, update].slice(-20) as any, customerUpdateDueAt: new Date() };
}

const contactOf = (a: any) => ({
  companyId: a.companyId as string,
  name: a.contactName || a.user?.name,
  phone: a.contactPhone || a.user?.phone,
  email: a.contactEmail || (isGuestEmail(a.user?.email) ? null : a.user?.email),
});

const FOR_UPDATE = {
  id: true, companyId: true, contactName: true, contactEmail: true, contactPhone: true, customerUpdates: true,
  user: { select: { name: true, email: true, phone: true } },
  company: { select: { name: true } },
};

/** Sends what is outstanding on one appointment and records the real result. */
export async function sendAppointmentUpdates(id: string): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  // Claimed first, so the request that queued it and the cron sweep never both send it.
  const claimed = await prisma.appointment.updateMany({
    where: { id, customerUpdateDueAt: { lte: new Date() } },
    data: { customerUpdateDueAt: new Date(Date.now() + 2 * 60_000) },
  });
  if (claimed.count === 0) return result;
  const appointment = await prisma.appointment.findUnique({ where: { id }, select: FOR_UPDATE });
  if (!appointment?.companyId) return result;

  const done = new Map<string, PatientUpdate>();
  for (const update of ((appointment.customerUpdates as any) || []) as PatientUpdate[]) {
    if (!["PENDING", "FAILED"].includes(update.status) || update.attempts >= MAX_ATTEMPTS) continue;
    const delivery = await deliverToCustomer({
      ...contactOf(appointment),
      subject: `${appointment.company?.name || "Your clinic"}: your appointment`,
      text: update.message,
      idempotencyKey: `appointment-update-${id}-${update.id}-${update.attempts}`,
    });
    if (delivery.status === "SENT") result.sent++;
    if (delivery.status === "FAILED") result.failed++;
    done.set(update.id, {
      ...update,
      status: delivery.status,
      channel: delivery.channel,
      error: delivery.error,
      attempts: update.attempts + 1,
      ...(delivery.status === "SENT" ? { sentAt: new Date().toISOString() } : {}),
    });
  }

  // The appointment may have changed while messages went out, so merge into the latest copy.
  await prisma.$transaction(async (tx) => {
    const latest = await tx.appointment.findUnique({ where: { id }, select: { customerUpdates: true } });
    if (!latest) return;
    const merged = (((latest.customerUpdates as any) || []) as PatientUpdate[]).map((u) => done.get(u.id) || u);
    const open = merged.filter((u) => u.status === "PENDING" || (u.status === "FAILED" && u.attempts < MAX_ATTEMPTS));
    const wait = open.some((u) => u.status === "PENDING")
      ? 0
      : RETRY_MINUTES[Math.min(RETRY_MINUTES.length, Math.max(1, ...open.map((u) => u.attempts))) - 1];
    await tx.appointment.update({
      where: { id },
      data: { customerUpdates: merged as any, customerUpdateDueAt: open.length ? new Date(Date.now() + wait * 60_000) : null },
    });
  });
  return result;
}

/** Cron: messages that never went out, and those a gateway refused. */
export async function retryAppointmentUpdates(limit = 100) {
  const due = await prisma.appointment.findMany({
    where: { customerUpdateDueAt: { lte: new Date() } },
    select: { id: true },
    orderBy: { customerUpdateDueAt: "asc" },
    take: limit,
  });
  const report = { scanned: due.length, sent: 0, failed: 0 };
  for (const { id } of due) {
    const r = await sendAppointmentUpdates(id).catch(() => ({ sent: 0, failed: 1 }));
    report.sent += r.sent;
    report.failed += r.failed;
  }
  return report;
}

/** Notices for a committed change. Never fails the change. */
export function notifyAppointmentChange(change: { before: any | null; after: any; by: "STAFF" | "PATIENT" }) {
  const { before, after, by } = change;
  const when = whenText(after.date);
  const who = after.contactName || after.user?.name || "A patient";
  const moved = Boolean(before) && +before.date !== +after.date;
  const cancelled = after.status === "CANCELED" && before?.status !== "CANCELED";
  const arrived = ["CHECKED_IN", "WAITING"].includes(after.status) && !["CHECKED_IN", "WAITING"].includes(before?.status);
  const stamp = `${after.status}-${+after.date}-${after.doctorId || "none"}`;

  const publish = (key: string, title: string, message: string, recipientPolicy: any) =>
    void NotificationService.publishEvent({
      companyId: after.companyId,
      eventType: cancelled ? "ORDER_CANCELLED" : before ? "ORDER_UPDATED" : "ORDER_CREATED",
      scope: "STORE",
      severity: cancelled ? "WARNING" : "INFO",
      title,
      message,
      resourceType: "appointment",
      resourceId: after.id,
      actionUrl: `/admin/${after.company?.slug || after.companyId}/health-appointments`,
      channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
      recipientPolicy,
      idempotencyKey: `appointment-${after.id}-${key}-${stamp}`,
    } as any).catch((err) => console.warn("[APPOINTMENT_NOTIFY]", err));

  if (by === "PATIENT") {
    const title = !before ? "New appointment request" : cancelled ? "Patient cancelled an appointment" : "Patient asked to move an appointment";
    publish("clinic", title, `${who}, ${when}`, { type: "COMPANY_ADMINS" });
  }
  const tell = (doctor: any, key: string, title: string) =>
    doctor?.userId && publish(key, title, `${who}, ${when}`, { type: "SPECIFIC_USERS", userIds: [doctor.userId] });
  if (before?.doctorId && before.doctorId !== after.doctorId) tell(before.doctor, "unassigned", "Appointment given to someone else");
  if (after.doctorId && before?.doctorId !== after.doctorId) tell(after.doctor, "assigned", "New appointment for you");
  else if (cancelled) tell(after.doctor, "cancelled", "Appointment cancelled");
  else if (moved) tell(after.doctor, "moved", "Appointment moved");
  else if (arrived) tell(after.doctor, "arrived", "Your patient has arrived");

  if (after.customerUpdateDueAt) void sendAppointmentUpdates(after.id).catch((err) => console.warn("[APPOINTMENT_UPDATE]", err));
}

const DAY_MS = 86_400_000;

/** Cron: one reminder in the day before a confirmed appointment. */
export async function sendAppointmentReminders(now = Date.now(), limit = 200) {
  const report = { scanned: 0, sent: 0, failed: 0 };
  // Wall-clock dates sit up to 14 hours either side of the real instant.
  const upcoming = await prisma.appointment.findMany({
    where: {
      status: { in: ["CONFIRMED", "SCHEDULED"] },
      date: { gte: new Date(now - DAY_MS), lte: new Date(now + 2 * DAY_MS) },
      companyId: { not: null },
      NOT: { remindersSent: { has: "24h" } },
    },
    orderBy: { date: "asc" },
    take: limit,
    select: { ...FOR_UPDATE, date: true, company: { select: { name: true, serviceBookingPolicies: true } } },
  });
  for (const a of upcoming) {
    const clock = businessNow(normalizeBookingPolicies(a.company?.serviceBookingPolicies), now);
    const left = +a.date - Date.parse(`${clock.date}T${clock.time}:00.000Z`);
    if (left <= 0 || left > DAY_MS) continue;
    report.scanned++;
    const claimed = await prisma.appointment.updateMany({
      where: { id: a.id, NOT: { remindersSent: { has: "24h" } } },
      data: { remindersSent: { push: "24h" } },
    });
    if (claimed.count === 0) continue;
    const delivery = await deliverToCustomer({
      ...contactOf(a),
      subject: `${a.company?.name || "Your clinic"}: appointment reminder`,
      text: `Hello ${a.contactName || a.user?.name || "there"}, this is a reminder of your appointment on ${whenText(a.date)}. Please call us if you can no longer come.\n\n${a.company?.name || "Your clinic"}`,
      idempotencyKey: `appointment-reminder-${a.id}-${+a.date}`,
    });
    if (delivery.status === "SENT") report.sent++;
    if (delivery.status === "FAILED") {
      report.failed++;
      // Released, so the next run tries again while the visit is still ahead.
      const kept = await prisma.appointment.findUnique({ where: { id: a.id }, select: { remindersSent: true } });
      await prisma.appointment.updateMany({ where: { id: a.id }, data: { remindersSent: { set: (kept?.remindersSent || []).filter((r) => r !== "24h") } } });
    }
  }
  return report;
}

/** Cron: follow-up visits due by tomorrow that nobody has been reminded of. */
export async function sendFollowUpReminders(now = Date.now(), limit = 100) {
  const report = { scanned: 0, sent: 0, failed: 0 };
  const due = await prisma.referral.findMany({
    where: { reminderSent: false, status: { in: ["PENDING", "ACCEPTED"] }, followUpDate: { gte: new Date(now - DAY_MS), lte: new Date(now + DAY_MS) } },
    take: limit,
    select: { id: true, companyId: true, followUpDate: true, patient: { select: { contactInfo: true, user: { select: { name: true, email: true, phone: true } } } } },
  });
  const names = new Map((await prisma.company.findMany({ where: { id: { in: due.map((r) => r.companyId) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  for (const r of due) {
    report.scanned++;
    const claimed = await prisma.referral.updateMany({ where: { id: r.id, reminderSent: false }, data: { reminderSent: true } });
    if (claimed.count === 0) continue;
    const info = (r.patient.contactInfo as any) || {};
    const clinic = names.get(r.companyId) || "Your clinic";
    const delivery = await deliverToCustomer({
      companyId: r.companyId,
      name: r.patient.user.name,
      phone: info.phone || r.patient.user.phone,
      email: info.email || (isGuestEmail(r.patient.user.email) ? null : r.patient.user.email),
      subject: `${clinic}: follow-up reminder`,
      text: `Hello ${r.patient.user.name || "there"}, your follow-up is due on ${new Date(r.followUpDate!).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}. Please contact us to arrange a visit.\n\n${clinic}`,
      idempotencyKey: `follow-up-${r.id}-${+r.followUpDate!}`,
    });
    if (delivery.status === "SENT") report.sent++;
    if (delivery.status === "FAILED") {
      report.failed++;
      await prisma.referral.updateMany({ where: { id: r.id }, data: { reminderSent: false } });
    }
  }
  return report;
}
