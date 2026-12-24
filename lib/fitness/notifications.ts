/**
 * lib/fitness/notifications.ts
 *
 * Tells members, the gym and its trainers what happened to a membership or a booking.
 *
 * A message to a member is written on the record in the same write as the change (`queueFitnessUpdate`), then sent.
 * A crash or a gateway failure leaves it there for the cron worker. SENT means a channel accepted it.
 */
import { randomBytes } from "crypto";
import prisma from "@/server/db/prismadb";
import { resolveStoreBaseUrl } from "@/lib/blog/links";
import { NotificationService } from "@/lib/notifications/notificationService";
import type { NotificationEventType, NotificationSeverity } from "@/lib/notifications/types";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { contactOf } from "./members";
import { FITNESS_BOOKING } from "./rules";

export type FitnessRecord = "membership" | "booking";
export interface FitnessUpdate {
  id: string;
  event: string;
  message: string;
  status: "PENDING" | "SENT" | "FAILED" | "NO_CHANNEL";
  channel?: string;
  attempts: number;
  error?: string;
  at: string;
  sentAt?: string;
}
const MAX_ATTEMPTS = 5;
const RETRY_MINUTES = [2, 10, 30, 120];

const updatesOf = (r: { customerUpdates?: unknown }): FitnessUpdate[] => (Array.isArray(r.customerUpdates) ? (r.customerUpdates as FitnessUpdate[]) : []);

/** The fields to merge into a write so its member is told. `event` with a key after a colon is said once. */
export function queueFitnessUpdate(record: { customerUpdates?: unknown }, event: string, message: string): Record<string, any> {
  const previous = updatesOf(record);
  if (event.includes(":") && previous.some((u) => u.event === event)) return {};
  const update: FitnessUpdate = { id: randomBytes(8).toString("hex"), event, message, status: "PENDING", attempts: 0, at: new Date().toISOString() };
  return { customerUpdates: [...previous, update].slice(-40), customerUpdateDueAt: new Date() };
}

const table = (kind: FitnessRecord) => (kind === "membership" ? prisma.fitnessMembership : prisma.booking) as any;

export async function sendFitnessUpdates(kind: FitnessRecord, id: string) {
  const result = { sent: 0, failed: 0 };
  // Claim first, so the request that queued it and the cron sweep never both send it.
  const claimed = await table(kind).updateMany({ where: { id, customerUpdateDueAt: { lte: new Date() } }, data: { customerUpdateDueAt: new Date(Date.now() + 120_000) } });
  if (claimed.count === 0) return result;
  const record = await table(kind).findUnique({
    where: { id },
    include: { company: { select: { id: true, name: true, slug: true, domain: true } }, consumer: { select: { userId: true } }, ...(kind === "membership" ? { plan: { select: { name: true } } } : {}) },
  });
  if (!record?.company) return result;
  const person = await contactOf(record.consumer?.userId);
  const subject = `${kind === "membership" ? `${record.plan?.name || "Your"} membership` : record.title || "Your session"} at ${record.company.name}`;
  const actionUrl = `${resolveStoreBaseUrl(record.company)}/fitness/profile`;

  const done = new Map<string, FitnessUpdate>();
  for (const update of updatesOf(record)) {
    if ((update.status !== "PENDING" && update.status !== "FAILED") || update.attempts >= MAX_ATTEMPTS) continue;
    const text = `Hello ${String(person?.name || "there").trim().split(/\s+/)[0]}, ${update.message}\n\n${record.company.name}`;
    const key = `fitness-${kind}-${id}-${update.id}`;
    if (person?.id) {
      // Shown in the member's account whatever happens to the other channels. Its key makes a retry harmless.
      await NotificationService.publishEvent({
        companyId: record.companyId, eventType: "ORDER_UPDATED", severity: "INFO", title: subject, message: update.message.slice(0, 300), actionUrl,
        resourceType: "order", resourceId: id, recipientPolicy: { type: "SPECIFIC_USERS", userIds: [person.id] }, channels: ["IN_APP"], idempotencyKey: `${key}-app`,
      } as any).catch(() => null);
    }
    const message = { companyId: record.companyId, name: person?.name, subject, text, actionUrl, idempotencyKey: `${key}-${update.attempts}` };
    // Email first: WhatsApp accepts a message to someone who has not written lately, but does not deliver it.
    let delivery = await deliverToCustomer({ ...message, email: person?.email });
    if (delivery.status !== "SENT" && person?.phone) {
      const byPhone = await deliverToCustomer({ ...message, phone: person.phone });
      if (byPhone.status !== "NO_CHANNEL") delivery = byPhone;
    }
    if (delivery.status === "SENT") result.sent++;
    if (delivery.status === "FAILED") result.failed++;
    done.set(update.id, {
      ...update, status: delivery.status, channel: delivery.channel, error: delivery.error, attempts: update.attempts + 1,
      ...(delivery.status === "SENT" ? { sentAt: new Date().toISOString() } : {}),
    });
  }

  // The record may have changed while messages were going out, so merge into the latest copy.
  for (let tries = 0; tries < 5; tries++) {
    const latest = await table(kind).findUnique({ where: { id }, select: { customerUpdates: true, updatedAt: true } });
    if (!latest) return result;
    const merged = updatesOf(latest).map((u) => done.get(u.id) || u);
    const open = merged.filter((u) => u.status === "PENDING" || (u.status === "FAILED" && u.attempts < MAX_ATTEMPTS));
    const wait = open.some((u) => u.status === "PENDING") ? 0 : RETRY_MINUTES[Math.min(RETRY_MINUTES.length, Math.max(1, ...open.map((u) => u.attempts))) - 1];
    const saved = await table(kind).updateMany({
      where: { id, updatedAt: latest.updatedAt },
      data: { customerUpdates: merged as any, customerUpdateDueAt: open.length ? new Date(Date.now() + wait * 60_000) : null },
    });
    if (saved.count > 0) break;
  }
  return result;
}

/** Sends without holding up the request. What does not go out is retried by the cron worker. */
export function sendSoon(kind: FitnessRecord, id: string) {
  void sendFitnessUpdates(kind, id).catch((err) => console.warn("[fitnessNotifications]", err?.message || err));
}

/** Cron: sends messages that never went out and retries the ones a gateway refused. */
export async function retryFitnessUpdates(limit = 100) {
  const report = { scanned: 0, sent: 0, failed: 0 };
  for (const kind of ["membership", "booking"] as const) {
    const due = await table(kind).findMany({
      where: { customerUpdateDueAt: { lte: new Date() }, ...(kind === "booking" ? FITNESS_BOOKING : {}) },
      select: { id: true }, orderBy: { customerUpdateDueAt: "asc" }, take: limit,
    });
    report.scanned += due.length;
    for (const { id } of due) {
      const r = await sendFitnessUpdates(kind, id).catch(() => ({ sent: 0, failed: 1 }));
      report.sent += r.sent;
      report.failed += r.failed;
    }
  }
  return report;
}

/** Tells the owner and admins, and the people named (a trainer). `only` leaves the admins out. */
export async function notifyFitnessTeam(input: {
  companyId: string; title: string; message: string; key: string; page: string; id?: string;
  eventType?: NotificationEventType; severity?: NotificationSeverity; userIds?: Array<string | null | undefined>; only?: boolean; excludeUserId?: string | null;
}) {
  const userIds = (input.userIds || []).filter((id): id is string => Boolean(id));
  if (input.only && userIds.length === 0) return;
  await NotificationService.publishEvent({
    companyId: input.companyId, eventType: input.eventType || "ORDER_UPDATED", severity: input.severity || "INFO", title: input.title, message: input.message.slice(0, 300),
    actionUrl: `/admin/${input.page}`, resourceType: "order", resourceId: input.id,
    recipientPolicy: { type: input.only ? "SPECIFIC_USERS" : "COMPANY_ADMINS", userIds, ...(input.excludeUserId ? { excludeUserIds: [input.excludeUserId] } : {}) },
    channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"], idempotencyKey: input.key,
  } as any).catch((err) => console.warn("[fitnessNotifications]", err?.message || err));
}
