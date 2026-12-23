/**
 * lib/events/ticketOrder.ts
 *
 * One ticket order as its buyer sees it, and what the buyer may do with it. Codes and the joining link
 * are only included once the order is paid.
 */
import prisma from "@/server/db/prismadb";
import QRCode from "qrcode";
import { isEventOver } from "@/lib/events/publicEvents";
import { leadPurchase, notifyEventAdmins, queueTicketUpdate, sendSoon } from "@/lib/events/ticketNotifier";

export const ticketQr = (code: string) =>
  QRCode.toDataURL(code, { width: 280, margin: 1, color: { dark: "#0f172a", light: "#ffffff" } });

const ORDER = {
  event: true,
  ticket: { select: { name: true } },
  attendees: { orderBy: { id: "asc" as const } },
} as const;

export async function getTicketOrder(companyId: string, checkoutReference: string) {
  const purchases = await prisma.eventTicketPurchase.findMany({
    where: { checkoutReference, event: { companyId } },
    include: ORDER,
    orderBy: { id: "asc" },
  });
  if (purchases.length === 0) return null;
  const lead = leadPurchase(purchases);
  const { event } = lead;
  const paid = purchases.every((p) => p.paymentStatus === "PAID");
  const total = purchases.reduce((sum, p) => sum + p.totalAmount, 0);
  const used = purchases.some((p) => p.attendees.some((a) => a.checkInStatus === "CHECKED_IN"));

  return {
    reference: checkoutReference,
    status: lead.paymentStatus,
    needsHelp: purchases.some((p) => p.needsAttention),
    paymentMethod: lead.paymentMethod,
    currency: lead.currency,
    total,
    createdAt: lead.createdAt,
    buyerName: lead.buyerName,
    refundRequestedAt: lead.refundRequestedAt,
    canRequestRefund: paid && total > 0 && !lead.refundRequestedAt && !used && (event.eventStatus === "CANCELLED" || !isEventOver(event)),
    event: {
      id: event.id,
      title: event.title,
      startDateTime: event.startDateTime,
      endDateTime: event.endDateTime,
      location: event.location,
      imageUrl: event.imageUrl,
      status: event.eventStatus,
      refundPolicy: event.refundPolicy,
      contactEmail: event.contactEmail,
      contactPhone: event.contactPhone,
      onlineMeetingLink: paid ? event.onlineMeetingLink : null,
    },
    items: purchases.map((p) => ({ name: p.ticket.name, quantity: p.quantity, total: p.totalAmount })),
    tickets: paid
      ? await Promise.all(
          purchases.flatMap((p) =>
            p.attendees.map(async (a) => ({
              id: a.id,
              name: a.fullName,
              ticketName: p.ticket.name,
              code: a.ticketCode,
              qrCodeUrl: a.qrCodeUrl || (await ticketQr(a.ticketCode)),
              status: a.checkInStatus,
              checkedInAt: a.checkedInAt,
            })),
          ),
        )
      : [],
  };
}

/** Records a buyer's request. The store decides, and pays the money back through its gateway. */
export async function requestRefund(companyId: string, checkoutReference: string, reason: string) {
  const view = await getTicketOrder(companyId, checkoutReference);
  if (!view) return { ok: false as const, status: 404, message: "Order not found" };
  if (view.refundRequestedAt) return { ok: false as const, status: 409, message: "You have already asked for a refund." };
  if (!view.canRequestRefund) return { ok: false as const, status: 409, message: "This order can no longer be refunded online. Please contact the organiser." };

  const purchases = await prisma.eventTicketPurchase.findMany({
    where: { checkoutReference, event: { companyId }, paymentStatus: "PAID" },
    include: { event: { select: { title: true, startDateTime: true, location: true } } },
  });
  if (purchases.length === 0) return { ok: false as const, status: 409, message: "This order is not paid." };
  const lead = leadPurchase(purchases);
  const at = new Date();
  await prisma.$transaction(
    purchases.map((p) =>
      prisma.eventTicketPurchase.update({
        where: { id: p.id },
        data: {
          refundRequestedAt: at,
          refundReason: reason || null,
          ...(p.id === lead.id ? queueTicketUpdate(p, "REFUND_REQUESTED", p.event) : {}),
        },
      }),
    ),
  );
  sendSoon(lead.id);
  await notifyEventAdmins({
    companyId,
    eventType: "EVENT_REFUND_REQUESTED",
    severity: "WARNING",
    title: `Refund requested: ${lead.event.title}`,
    message: `${lead.buyerName}, order ${checkoutReference}${reason ? `: ${reason}` : ""}`,
    page: "manage-event-orders",
    query: `orderId=${lead.id}`,
    resourceId: lead.id,
    key: `event-refund-request-${lead.id}-${at.getTime()}`,
  });
  return { ok: true as const };
}

/** Turns a request down. The tickets stay valid and the buyer may ask again. */
export async function declineRefund(companyId: string, purchaseId: string, note?: string) {
  const asked = await prisma.eventTicketPurchase.findFirst({ where: { id: purchaseId, event: { companyId } }, select: { checkoutReference: true } });
  if (!asked) return { ok: false as const, status: 404, message: "Order not found in your store" };
  const purchases = await prisma.eventTicketPurchase.findMany({
    where: {
      ...(asked.checkoutReference ? { checkoutReference: asked.checkoutReference } : { id: purchaseId }),
      event: { companyId },
      paymentStatus: "PAID",
      refundRequestedAt: { not: null },
    },
    include: { event: { select: { title: true, startDateTime: true, location: true } } },
  });
  if (purchases.length === 0) return { ok: false as const, status: 409, message: "There is no open refund request on this order." };
  const lead = leadPurchase(purchases);
  await prisma.$transaction(
    purchases.map((p) =>
      prisma.eventTicketPurchase.update({
        where: { id: p.id },
        data: { refundRequestedAt: null, ...(p.id === lead.id ? queueTicketUpdate(p, "REFUND_DECLINED", p.event, note) : {}) },
      }),
    ),
  );
  sendSoon(lead.id);
  return { ok: true as const };
}
