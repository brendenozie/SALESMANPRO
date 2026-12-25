/**
 * lib/logistics/shipmentNotifier.ts
 *
 * Who hears about a shipment, and when. Customer updates are written on the delivery together with the change
 * (`queueShipmentUpdate`) and then sent, so a gateway failure leaves a record that the cron worker retries.
 * An update is SENT only once a channel has accepted it.
 */
import { randomBytes } from "crypto";
import type { DeliveryStatus, Prisma } from "@prisma/client";
import prisma from "@/server/db/prismadb";
import { retryOnConflict } from "@/lib/retryOnConflict";
import { normalizePermissions } from "@/lib/rbac";
import { NotificationService } from "@/lib/notifications/notificationService";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";
import { failureReason, money, PIN_PENDING } from "./shipmentView";

export type ShipmentEvent = DeliveryStatus | "PAYMENT_RECEIVED" | "PAYMENT_REFUNDED" | "MESSAGE" | "INSTRUCTION_SEEN" | "MOVED" | "PIN";

export interface ShipmentUpdate {
  id: string;
  event: ShipmentEvent;
  to: "CUSTOMER" | "RECIPIENT";
  /** `{PIN}` stands for the handover PIN. It is filled in when sending and never stored here. */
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

type Company = { id: string; name?: string | null; slug?: string | null; category?: string | null; variant?: string | null; currency?: string | null };
type Shipment = {
  id: string;
  companyId: string;
  trackingNumber: string;
  customerName?: string | null;
  customerContact?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  deliveryAddress?: string | null;
  riderName?: string | null;
  totalAmount?: number | null;
  scheduledFor?: Date | null;
  serviceType?: string | null;
  customerUpdates?: unknown;
};

export const isLogisticsCompany = (c?: { category?: string | null; variant?: string | null } | null) => {
  const kind = `${c?.category || ""} ${c?.variant || ""}`;
  return /logistics|courier/i.test(kind) && !/restaurant|food delivery/i.test(kind);
};
/** Shop and restaurant deliveries have their own messages. These are for businesses whose product is the delivery. */
export const isShipment = (d: { serviceType?: string | null }, c?: Company | null) => Boolean(d.serviceType) || isLogisticsCompany(c);

export function shipmentUrl(company: { id: string; slug?: string | null }, trackingNumber: string, manage = true): string | null {
  if (!company.slug) return null;
  const base = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  const site = base ? `${base.replace(/\/+$/, "")}/site/${company.slug}` : `https://${company.slug}.${process.env.PLATFORM_BASE_DOMAIN || "salesmanpro.store"}`;
  const query = `tracking=${encodeURIComponent(trackingNumber)}`;
  return `${site}/logistics/trackorder?${query}${manage ? `&token=${encodeURIComponent(buildSignedTrackingToken(company.id, trackingNumber))}` : ""}`;
}

function describe(event: ShipmentEvent, d: Shipment, currency: string, detail?: string): string | null {
  const price = d.totalAmount ? money(d.totalAmount, currency) : null;
  const why = detail ? ` Reason: ${detail}.` : "";
  switch (event) {
    case "REQUESTED":
      return price ? "we have received your booking. We will confirm it shortly." : "we have received your request. We will send you a price shortly.";
    case "QUOTED":
      return `the price for your shipment is ${price}. Open your shipment to accept or decline it.${detail ? ` ${detail}` : ""}`;
    case "PENDING_PAYMENT":
      return `your booking is saved. Please pay ${price} to confirm it.`;
    case "CONFIRMED":
      return `your shipment to ${d.deliveryAddress || "your destination"} is confirmed.${price ? ` Price: ${price}.` : ""}`;
    case "DRIVER_ASSIGNED":
    case "ASSIGNED":
      return `${d.riderName || "a driver"} will collect your shipment.`;
    case "PICKED_UP":
      return `your shipment has been collected${d.riderName ? ` by ${d.riderName}` : ""}. Handover PIN: {PIN}. Give it to the driver only when the parcel is in your hands.`;
    case "OUT_FOR_DELIVERY":
      return `your shipment is out for delivery. Handover PIN: {PIN}. Give it to the driver only when the parcel is in your hands.`;
    case "PIN":
      return `your new handover PIN is {PIN}. Give it to the driver only when the parcel is in your hands.`;
    case "DELIVERED":
      return "your shipment has been delivered. Open it to see the confirmation.";
    case "FAILED_PICKUP":
      return `we could not collect your shipment.${why} We will contact you to arrange a new time.`;
    case "FAILED_DELIVERY":
    case "FAILED":
      return `we could not deliver your shipment.${why} We will contact you to arrange a new attempt.`;
    case "RESCHEDULED":
      return "we are arranging a new date for your shipment.";
    case "MOVED":
      return `your shipment is now planned for ${detail}.`;
    case "ON_HOLD":
      return `your shipment is on hold.${why}`;
    case "RETURNED":
      return "your shipment is on its way back to the sender.";
    case "CANCELLED":
      return `your shipment has been cancelled.${why}`;
    case "PAYMENT_RECEIVED":
      return `we have received your payment of ${detail}. Thank you.`;
    case "PAYMENT_REFUNDED":
      return `we have refunded ${detail}.`;
    case "INSTRUCTION_SEEN":
      return `your instruction has been seen by ${detail}.`;
    case "MESSAGE":
      return `you have a message about your shipment:\n"${detail}"`;
    default:
      return null;
  }
}

const last9 = (phone?: string | null) => String(phone || "").replace(/\D/g, "").slice(-9);
/** The person at the door needs these too, when someone else made the booking. */
const FOR_RECIPIENT: ShipmentEvent[] = ["PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED_DELIVERY", "PIN"];

/** Fields to merge into the write that changes the shipment. Empty when the event is not one customers hear about. */
export function queueShipmentUpdate(d: Shipment, event: ShipmentEvent, company: Company, detail?: string): Prisma.DeliveryUpdateInput {
  const said = describe(event, d, company.currency || "KES", detail);
  if (!said) return {};
  const make = (to: ShipmentUpdate["to"], name?: string | null): ShipmentUpdate => ({
    id: randomBytes(8).toString("hex"),
    event,
    to,
    message: `Hello ${(name || "").trim() || "there"}, ${said}\n\nTracking: ${d.trackingNumber} - ${company.name || ""}`.trim(),
    status: "PENDING",
    attempts: 0,
    at: new Date().toISOString(),
  });
  const added = [make("CUSTOMER", d.customerName)];
  if (FOR_RECIPIENT.includes(event) && last9(d.recipientPhone).length === 9 && last9(d.recipientPhone) !== last9(d.customerContact)) {
    added.push(make("RECIPIENT", d.recipientName));
  }
  const previous = Array.isArray(d.customerUpdates) ? (d.customerUpdates as unknown as ShipmentUpdate[]) : [];
  return { customerUpdates: [...previous, ...added].slice(-60) as any, customerUpdateDueAt: new Date() };
}

/** Sends what is outstanding on one shipment and records the true result. */
export async function sendShipmentUpdates(deliveryId: string): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  // Claim first, so the request that queued it and the cron sweep never both send it.
  const claimed = await prisma.delivery.updateMany({
    where: { id: deliveryId, customerUpdateDueAt: { lte: new Date() } },
    data: { customerUpdateDueAt: new Date(Date.now() + 2 * 60_000) },
  });
  if (claimed.count === 0) return result;
  const d = await prisma.delivery.findUnique({
    where: { id: deliveryId },
    select: {
      id: true, companyId: true, trackingNumber: true, customerName: true, customerContact: true, customerEmail: true, recipientName: true, recipientPhone: true, customerUpdates: true,
      company: { select: { id: true, name: true, slug: true } },
      proofs: { where: { otpCode: { not: null }, notes: PIN_PENDING }, select: { otpCode: true }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!d) return result;
  const pin = d.proofs[0]?.otpCode;
  const done = new Map<string, ShipmentUpdate>();
  for (const u of (d.customerUpdates || []) as unknown as ShipmentUpdate[]) {
    if ((u.status !== "PENDING" && u.status !== "FAILED") || u.attempts >= MAX_ATTEMPTS) continue;
    const forRecipient = u.to === "RECIPIENT";
    const outcome = await deliverToCustomer({
      companyId: d.companyId,
      phone: forRecipient ? d.recipientPhone : d.customerContact,
      email: forRecipient ? null : d.customerEmail,
      name: forRecipient ? d.recipientName : d.customerName,
      subject: `${d.company?.name || "Your shipment"}: ${d.trackingNumber}`,
      text: pin ? u.message.replace("{PIN}", pin) : u.message.replace(/ ?Handover PIN: \{PIN\}\.[^\n]*/, ""),
      // The recipient may follow the parcel. Changing or cancelling it is for the person who booked.
      actionUrl: shipmentUrl(d.company, d.trackingNumber, !forRecipient),
      idempotencyKey: `shipment-update-${d.id}-${u.id}-${u.attempts}`,
    });
    if (outcome.status === "SENT") result.sent++;
    if (outcome.status === "FAILED") result.failed++;
    done.set(u.id, {
      ...u, status: outcome.status, channel: outcome.channel, error: outcome.error, attempts: u.attempts + 1,
      ...(outcome.status === "SENT" ? { sentAt: new Date().toISOString() } : {}),
    });
  }
  // More updates may have been queued meanwhile, so merge into the latest copy.
  await retryOnConflict(() =>
    prisma.$transaction(async (tx) => {
      const latest = await tx.delivery.findUnique({ where: { id: deliveryId }, select: { customerUpdates: true } });
      if (!latest) return;
      const merged = ((latest.customerUpdates || []) as unknown as ShipmentUpdate[]).map((u) => done.get(u.id) || u);
      const open = merged.filter((u) => u.status === "PENDING" || (u.status === "FAILED" && u.attempts < MAX_ATTEMPTS));
      const wait = open.some((u) => u.status === "PENDING") ? 0 : RETRY_MINUTES[Math.min(RETRY_MINUTES.length, Math.max(1, ...open.map((u) => u.attempts))) - 1];
      await tx.delivery.update({
        where: { id: deliveryId },
        data: { customerUpdates: merged as any, customerUpdateDueAt: open.length ? new Date(Date.now() + wait * 60_000) : null },
      });
    }),
  );
  return result;
}

export const sendSoon = (deliveryId: string) => void sendShipmentUpdates(deliveryId).catch((err) => console.warn("[SHIPMENT_UPDATE]", err?.message || err));

/** Cron: sends updates that never went out and retries the ones a gateway refused. */
export async function retryShipmentUpdates(limit = 100) {
  const due = await prisma.delivery.findMany({ where: { customerUpdateDueAt: { lte: new Date() } }, select: { id: true }, orderBy: { customerUpdateDueAt: "asc" }, take: limit });
  const report = { scanned: due.length, sent: 0, failed: 0 };
  for (const { id } of due) {
    const r = await sendShipmentUpdates(id).catch(() => ({ sent: 0, failed: 1 }));
    report.sent += r.sent;
    report.failed += r.failed;
  }
  return report;
}

/** People who run deliveries: owners and administrators, and staff who may dispatch. Drivers are not included. */
async function dispatchers(companyId: string): Promise<string[]> {
  const staff = await prisma.staffProfile.findMany({
    where: { companyId, employmentStatus: "ACTIVE" },
    select: { userId: true, role: { select: { permissions: true } } },
    take: 500,
  });
  return staff.filter((s) => s.userId && (normalizePermissions(s.role?.permissions as any) as string[]).includes("logistics.manage")).map((s) => s.userId!);
}

export async function notifyShipmentTeam(
  d: { id: string; companyId: string; trackingNumber: string },
  company: { slug?: string | null } | null | undefined,
  notice: { title: string; message: string; key: string; urgent?: boolean; exceptUserId?: string | null },
): Promise<void> {
  try {
    await NotificationService.publishEvent({
      companyId: d.companyId, scope: "STORE", eventType: "ORDER_UPDATED", severity: notice.urgent ? "WARNING" : "INFO",
      title: notice.title, message: notice.message.slice(0, 400), resourceType: "delivery", resourceId: d.id,
      actionUrl: `/admin/${company?.slug || d.companyId}/logistics-shipments?shipment=${encodeURIComponent(d.trackingNumber)}`,
      channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
      recipientPolicy: { type: "COMPANY_ADMINS", userIds: await dispatchers(d.companyId), excludeUserIds: notice.exceptUserId ? [notice.exceptUserId] : [] },
      idempotencyKey: `shipment-${d.id}-${notice.key}`,
    } as any);
  } catch (err: any) {
    console.warn("[SHIPMENT_TEAM_NOTICE]", err?.message || err);
  }
}

export async function notifyShipmentDriver(
  d: { id: string; companyId: string; trackingNumber: string; riderId?: string | null },
  company: { slug?: string | null } | null | undefined,
  notice: { title: string; message: string; key: string },
): Promise<void> {
  if (!d.riderId) return;
  try {
    await NotificationService.publishEvent({
      companyId: d.companyId, scope: "STORE", eventType: "TASK_ASSIGNED", severity: "INFO",
      title: notice.title, message: notice.message.slice(0, 400), resourceType: "delivery", resourceId: d.id,
      actionUrl: `/admin/${company?.slug || d.companyId}/deliveries?delivery=${d.id}`,
      channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP"],
      recipientPolicy: { type: "SPECIFIC_USERS", userIds: [d.riderId] },
      idempotencyKey: `shipment-driver-${d.id}-${d.riderId}-${notice.key}`,
    } as any);
  } catch (err: any) {
    console.warn("[SHIPMENT_DRIVER_NOTICE]", err?.message || err);
  }
}

/** What the team hears when a customer or a driver moves a shipment. */
export function teamNoticeFor(status: DeliveryStatus, d: Shipment, actor: string, reason?: string | null): { title: string; message: string; urgent?: boolean } | null {
  const ref = d.trackingNumber;
  if (status === "DELIVERED") return { title: `Delivered: ${ref}`, message: `${actor} delivered it to ${d.recipientName || d.customerName || "the recipient"}.` };
  if (status === "FAILED_DELIVERY" || status === "FAILED_PICKUP" || status === "FAILED") {
    return { title: `${status === "FAILED_PICKUP" ? "Pickup" : "Delivery"} failed: ${ref}`, message: `${actor}: ${failureReason(reason)}. It needs a new date, a return or a cancellation.`, urgent: true };
  }
  if (status === "CANCELLED") return { title: `Cancelled: ${ref}`, message: `Cancelled by ${actor}.${reason ? ` ${reason}` : ""}`, urgent: true };
  if (status === "PICKED_UP") return { title: `Collected: ${ref}`, message: `${actor} collected the parcel.` };
  return null;
}
