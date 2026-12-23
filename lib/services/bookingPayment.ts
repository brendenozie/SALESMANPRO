/**
 * lib/services/bookingPayment.ts
 *
 * How money reaches a booking. Payments themselves are only ever completed by
 * syncAuthoritativePayment, which calls `applyOrderPaymentToBookings` in its own transaction, so an
 * order and its booking cannot disagree about being paid.
 */
import type { Prisma } from "@prisma/client";
import prisma from "../../server/db/prismadb";
import { evaluateSlot, loadDayContext, timeStringToMinutes } from "./availabilityEngine";
import { normalizeBookingPolicies } from "./bookingPolicies";
import { touchDayGuards } from "./dayGuard";
import { BookingInputError } from "./serviceLifecycle";
import { queueUpdate, type BookingEvent } from "./bookingNotifier";

type Tx = Prisma.TransactionClient;

/** How long an online checkout holds a slot while the customer pays. */
export const PAYMENT_HOLD_MINUTES = 30;

/** Orders raised for what is left on a booking are tied to it by this key. */
const extraOrderKey = (bookingId: string, transactionId = "") => `booking-payment:${bookingId}:${transactionId}`;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Everything received for a booking, less refunds: its own order plus any later balance payments. */
async function receivedFor(tx: any, booking: any): Promise<{ net: number; refunded: number }> {
  const extra = await tx.customerOrder.findMany({
    where: { companyId: booking.companyId, idempotencyKey: { startsWith: extraOrderKey(booking.id) } },
    select: { id: true },
  });
  const orderIds = [booking.orderId, ...extra.map((o: any) => o.id)].filter(Boolean);
  if (orderIds.length === 0) return { net: 0, refunded: 0 };
  const payments = await tx.payment.findMany({
    where: { orderId: { in: orderIds }, status: { in: ["COMPLETED", "REFUNDED", "PARTIALLY_REFUNDED"] } },
    select: { status: true, amount: true, grossAmount: true },
  });
  const sum = (rows: any[]) => rows.reduce((s, p) => s + Number(p.grossAmount || p.amount || 0), 0);
  const refunded = sum(payments.filter((p: any) => p.status !== "COMPLETED"));
  return { net: Math.max(0, round2(sum(payments.filter((p: any) => p.status === "COMPLETED")) - refunded)), refunded: round2(refunded) };
}

/**
 * Brings an order's bookings in line with its payments. Runs inside the payment transaction.
 * Returns the bookings whose customer or business must be told.
 */
export async function applyOrderPaymentToBookings(
  tx: Tx,
  order: { id: string; idempotencyKey?: string | null }
): Promise<Array<{ id: string; companyId: string; needsAttention?: string }>> {
  const client = tx as any;
  const extraFor = /^booking-payment:([0-9a-f]{24}):/i.exec(order.idempotencyKey || "")?.[1];
  const where = extraFor ? { id: extraFor } : { orderId: order.id };
  const found = await client.serviceBooking.findMany({ where, select: { id: true, companyId: true, bookingDate: true } });
  if (found.length === 0) return [];

  const touched: Array<{ id: string; companyId: string; needsAttention?: string }> = [];
  for (const ref of found) {
    // Taking the day first means nobody else can book it while we decide.
    await touchDayGuards(tx, ref.companyId, [new Date(ref.bookingDate).toISOString().slice(0, 10)]);
    const booking = await client.serviceBooking.findUnique({
      where: { id: ref.id },
      include: { company: { select: { name: true, serviceBookingPolicies: true } }, marketplaceListing: { select: { name: true } } },
    });
    const money = await receivedFor(tx, booking);
    // An order that covers several bookings pays each one's own price.
    const paid = Number(booking.totalAmount) > 0 && found.length > 1 ? Math.min(money.net, Number(booking.totalAmount)) : money.net;
    const total = Number(booking.totalAmount) || 0;
    const data: any = {
      amountPaid: total > 0 ? paid : 0,
      depositPaid: paid > 0 && paid >= (Number(booking.depositAmount) || 0),
      paymentStatus:
        money.refunded > 0 ? (money.net > 0 ? "PARTIALLY_REFUNDED" : "REFUNDED") : total === 0 || paid >= total ? "COMPLETED" : "PENDING",
    };

    let status = booking.status as string;
    let reason = money.refunded > 0 ? "Payment refunded" : "Payment received";
    let event: BookingEvent | null = money.refunded > 0 ? null : "PAYMENT_RECEIVED";
    let needsAttention: string | undefined;
    if (money.refunded === 0 && data.depositPaid && ["AWAITING_DEPOSIT", "EXPIRED"].includes(status)) {
      const holdOver = status === "EXPIRED" || (booking.holdExpiresAt && new Date(booking.holdExpiresAt) <= new Date());
      let slotFree = true;
      if (holdOver) {
        const ctx = await loadDayContext(
          {
            companyId: booking.companyId,
            serviceId: booking.marketplaceListingId,
            resourceId: booking.resourceId,
            date: new Date(booking.bookingDate).toISOString().slice(0, 10),
            excludeBookingId: booking.id,
          },
          tx
        );
        slotFree = Boolean(
          ctx &&
            evaluateSlot(ctx, {
              startMinute: timeStringToMinutes(booking.startTime),
              durationMinutes: booking.durationMinutes,
              bufferMinutes: booking.bufferTimeMinutes || 0,
              staffId: booking.assignedStaffId,
              resourceId: booking.resourceId,
            }).available
        );
      }
      if (!slotFree) {
        // The money is in but someone else has the time. A person has to decide.
        status = "PENDING_APPROVAL";
        reason = "Paid after the hold ran out and the slot was taken. Agree a new time or refund";
        event = "PAID_NEEDS_NEW_TIME";
        needsAttention = reason;
      } else if (normalizeBookingPolicies(booking.company?.serviceBookingPolicies).confirmationMode === "MANUAL") {
        status = "PENDING_APPROVAL";
        event = "RECEIVED";
      } else {
        status = "CONFIRMED";
        event = "CONFIRMED";
      }
      data.status = status;
      data.holdExpiresAt = null;
    } else if (money.net > 0 && ["CANCELLED", "REJECTED"].includes(status)) {
      needsAttention = "A payment arrived for a cancelled booking. Please refund it";
      event = null;
    }

    const unchanged =
      booking.status === status &&
      booking.paymentStatus === data.paymentStatus &&
      Math.abs(Number(booking.amountPaid ?? -1) - data.amountPaid) < 0.01;
    if (unchanged) continue; // The same confirmation, delivered again.

    data.auditHistory = [
      ...(Array.isArray(booking.auditHistory) ? booking.auditHistory : []),
      {
        actorId: "PAYMENTS",
        actorRole: "SYSTEM",
        fromStatus: booking.status,
        toStatus: status,
        reason: `${reason} (${money.net.toLocaleString("en-KE")} received in total)`,
        timestamp: new Date().toISOString(),
      },
    ];
    if (event) Object.assign(data, queueUpdate(booking, event, booking.company?.name || ""));
    await client.serviceBooking.update({ where: { id: booking.id }, data });
    touched.push({ id: booking.id, companyId: booking.companyId, needsAttention });
  }
  return touched;
}

const METHOD: Record<string, string> = {
  MPESA: "MPESA", CASH: "CASH", CARD: "CARD", BANK_TRANSFER: "CASH", PAYSTACK: "PAYSTACK", STRIPE: "STRIPE", PAYPAL: "PAYPAL",
};

/**
 * Records money received for a booking outside the storefront checkout: at the counter, or an M-Pesa
 * balance payment Safaricom has confirmed.
 */
export async function recordBookingPayment(input: {
  booking: any;
  amount: number;
  tip?: number;
  provider: string;
  /** Unique per real payment. The same id can never pay twice. */
  transactionId: string;
  /** MERCHANT_MANAGED when the business already holds the money, so it is not paid out again. */
  ownership: "MERCHANT_MANAGED" | "GHUBA_MANAGED";
  source: string;
  metadata?: Record<string, any>;
}) {
  const { booking, amount, provider, transactionId } = input;
  const tip = Math.max(0, Number(input.tip) || 0);
  if (!(amount > 0)) throw new BookingInputError("Nothing is due on this booking.");
  const { syncAuthoritativePayment } = await import("../payments/syncPayment");

  const used = await prisma.payment.findFirst({ where: { transactionId }, select: { id: true, order: { select: { idempotencyKey: true, id: true } } } });
  if (used) {
    const mine = used.order.id === booking.orderId || used.order.idempotencyKey === extraOrderKey(booking.id, transactionId);
    if (!mine) throw new BookingInputError("This payment has already been used for something else.", 409);
    return { alreadyRecorded: true, orderId: used.order.id };
  }

  const linked = booking.orderId
    ? await prisma.customerOrder.findFirst({
        where: { id: booking.orderId, companyId: booking.companyId },
        select: { id: true, paymentStatus: true, totalFinalPrice: true, status: true },
      })
    : null;
  const linkedOpen = linked && !["COMPLETED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(String(linked.paymentStatus));
  let orderId = linkedOpen && tip === 0 && Math.abs(Number(linked!.totalFinalPrice || 0) - amount) < 0.01 ? linked!.id : null;

  if (!orderId) {
    const key = extraOrderKey(booking.id, transactionId);
    const existing = await prisma.customerOrder.findFirst({ where: { companyId: booking.companyId, idempotencyKey: key }, select: { id: true } });
    const method = METHOD[provider.toUpperCase()] || "CASH";
    orderId =
      existing?.id ||
      (
        await prisma.customerOrder.create({
          data: {
            companyId: booking.companyId,
            consumerId: booking.consumerId || null,
            name: booking.customerName,
            email: booking.customerEmail || null,
            phone: booking.customerPhone,
            channel: booking.channel || "POS",
            paymentStatus: "PENDING",
            paymentMethod: method,
            totalPrice: amount,
            totalFinalPrice: round2(amount + tip),
            status: "PENDING",
            idempotencyKey: key,
            trackingNumber: `SRV-${booking.bookingReference || booking.id.slice(-8)}-${Date.now().toString(36).toUpperCase()}`,
            notes: `Payment for booking ${booking.bookingReference || booking.id.slice(-6)}`,
            channelMetadata: { serviceBookingId: booking.id, tipAmount: tip },
            ...(booking.marketplaceListingId
              ? {
                  items: {
                    create: [
                      { marketplaceListingId: booking.marketplaceListingId, quantity: 1, price: amount, totalPrice: amount, itemType: "SERVICE" },
                    ],
                  },
                }
              : {}),
          } as any,
          select: { id: true },
        })
      ).id;
  }

  await syncAuthoritativePayment({
    orderId: orderId!,
    companyId: booking.companyId,
    transactionId,
    amount: round2(amount + tip),
    provider,
    channel: booking.channel || "POS",
    status: "COMPLETED",
    paidAt: new Date(),
    metadata: {
      ...(input.metadata || {}),
      bookingId: booking.id,
      bookingReference: booking.bookingReference,
      tipAmount: tip,
      source: input.source,
      ownership: input.ownership,
    },
  });

  // The final bill replaced the original unpaid order, so that one must not look like money owed.
  if (linkedOpen && linked!.id !== orderId && linked!.status !== "CANCELLED") {
    await prisma.customerOrder.update({
      where: { id: linked!.id },
      data: { status: "CANCELLED", deliveryStatus: "Replaced by the final booking payment" },
    });
  }
  return { alreadyRecorded: false, orderId: orderId! };
}
