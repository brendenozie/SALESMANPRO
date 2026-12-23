import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { withDistributedLock } from "@/lib/idempotency";
import { z } from "zod";
import crypto from "crypto";

import { checkoutActor } from "@/lib/events/checkoutActor";
import { salesProblem } from "@/lib/events/publicEvents";
import { clearEventCaches } from "@/lib/events/eventCache";
import { ticketQr } from "@/lib/events/ticketOrder";
import { queueTicketUpdate, sendSoon, ticketToken, ticketUrl } from "@/lib/events/ticketNotifier";
import { startTicketPayment, ticketPaymentMethods, type StartedPayment } from "@/lib/events/ticketPayment";
import { runBalanceTransaction } from "@/lib/payments/ledgerService";
import { abandonCheckout, settleWithoutGateway } from "@/lib/events/paymentReconciliation";
import {
  validateAndPricePromoCode,
  recordPromoCodeRedemption,
} from "@/lib/digital-products/offers-service";

/** Money taken by staff. Only they may use these, and the tickets are valid at once. */
const COUNTER_METHODS = ["cash", "card", "pos", "in_person"];
/** Paid at the door or in the shop later. Staff only, or anyone could reserve every seat for nothing. */
const DEFERRED_METHODS = ["cod", "pickupatshop"];

const eventCheckoutSchema = z.object({
  eventId: z.string().min(1, "eventId is required"),
  companyId: z.string().optional().nullable(),
  buyer: z.object({
    id: z.string().optional().nullable(),
    name: z.string().min(1, "Buyer name is required"),
    email: z.string().email("Valid buyer email is required"),
    phone: z.string().optional().nullable(),
  }),
  tickets: z
    .array(
      z.object({
        ticketId: z.string().min(1, "ticketId is required"),
        quantity: z.number().int().positive("quantity must be at least 1").max(100),
        attendees: z
          .array(
            z.object({
              fullName: z.string().optional(),
              email: z.string().optional(),
              phone: z.string().optional().nullable(),
            }),
          )
          .optional(),
      }),
    )
    .min(1, "At least one ticket must be selected")
    .max(20)
    // Two lines for one ticket type would each pass its own per-order limit.
    .refine((lines) => new Set(lines.map((l) => l.ticketId)).size === lines.length, "List each ticket type once"),
  paymentMethod: z.string().optional().default(""), // free tickets need none
  paymentData: z.record(z.any()).optional(),
  promoCode: z.string().optional().nullable(),
  posSessionId: z.string().optional().nullable(),
  operatorId: z.string().optional().nullable(),
  cashierName: z.string().optional().nullable(),
});

async function handlePost(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) {
    return formatResponse(false, null, "Invalid JSON payload", 400);
  }

  const parsed = eventCheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid checkout details", 400);
  }

  const { eventId, buyer, tickets, paymentData, promoCode: rawPromoCode, posSessionId, cashierName } = parsed.data;
  const paymentMethod = parsed.data.paymentMethod.toLowerCase();

  // 0. Authoritative Event & Tenant Resolution
  const dbEvent = /^[0-9a-f]{24}$/i.test(eventId)
    ? await prisma.event.findUnique({
        where: { id: eventId },
        select: {
          id: true, companyId: true, eventStatus: true, title: true, audience: true, startDateTime: true, endDateTime: true,
          location: true, maxCapacity: true, company: { select: { id: true, slug: true, PaymentSettings: true } },
        },
      })
    : null;
  if (!dbEvent || !dbEvent.companyId || !dbEvent.company) {
    return formatResponse(false, null, "Event not found", 404);
  }
  const companyId = dbEvent.companyId;

  // The buyer's account comes from their sign-in, never from the request.
  const { user, isStaff } = await checkoutActor(req, companyId);
  const isCounterSale = isStaff && (COUNTER_METHODS.includes(paymentMethod) || Boolean(posSessionId));

  if (dbEvent.eventStatus === "DRAFT" || (dbEvent.audience !== "ALL" && !isStaff)) {
    return formatResponse(false, null, "Event not found", 404);
  }
  const closed = salesProblem(dbEvent);
  if (closed) return formatResponse(false, null, closed, 400);

  // 0b. Money taken in person, or promised for later, needs store staff
  if ([...COUNTER_METHODS, ...DEFERRED_METHODS].includes(paymentMethod) && !isStaff) {
    return formatResponse(
      false,
      null,
      user ? "Forbidden: Only authorized staff of this store may use this payment method." : "Unauthorized: This payment method requires store staff.",
      user ? 403 : 401,
    );
  }

  // 1. Fetch all requested tickets scoped strictly to this event & tenant
  const ticketIds = tickets.map((t) => t.ticketId);
  const dbTickets = await prisma.eventTicket.findMany({
    where: {
      id: { in: ticketIds },
      eventId,
      event: { companyId },
    },
    take: 100,
  });

  const ticketMap = new Map(dbTickets.map((t) => [t.id, t]));
  let calculatedTotalAmount = 0;

  // 2. Structural Pre-Validation Pass
  const now = new Date();
  for (const requestedTicket of tickets) {
    const dbTicket = ticketMap.get(requestedTicket.ticketId);

    if (!dbTicket) {
      return formatResponse(
        false,
        null,
        `Ticket configuration not found for ID: ${requestedTicket.ticketId}`,
        404,
      );
    }

    if (!dbTicket.isActive || (!dbTicket.isVisible && !isStaff)) {
      return formatResponse(
        false,
        null,
        `Ticket tier "${dbTicket.name}" is currently inactive.`,
        400,
      );
    }

    if (dbTicket.salesStartDate && now < new Date(dbTicket.salesStartDate)) {
      return formatResponse(
        false,
        null,
        `Ticket sales for "${dbTicket.name}" have not started yet.`,
        400,
      );
    }

    if (dbTicket.salesEndDate && now > new Date(dbTicket.salesEndDate)) {
      return formatResponse(
        false,
        null,
        `Ticket sales for "${dbTicket.name}" have ended.`,
        400,
      );
    }

    if (dbTicket.minPerOrder && requestedTicket.quantity < dbTicket.minPerOrder) {
      return formatResponse(
        false,
        null,
        `Minimum ${dbTicket.minPerOrder} tickets required for "${dbTicket.name}".`,
        400,
      );
    }

    if (dbTicket.maxPerOrder && requestedTicket.quantity > dbTicket.maxPerOrder) {
      return formatResponse(
        false,
        null,
        `Maximum ${dbTicket.maxPerOrder} tickets allowed per order for "${dbTicket.name}".`,
        400,
      );
    }

    if (
      dbTicket.quantitySold + requestedTicket.quantity >
      dbTicket.quantityTotal
    ) {
      return formatResponse(
        false,
        null,
        `Not enough ticket allocations available for ${dbTicket.name}. Available: ${dbTicket.quantityTotal - dbTicket.quantitySold}`,
        400,
      );
    }

    calculatedTotalAmount += dbTicket.price * requestedTicket.quantity;
  }

  // 2b. Promo / Discount Code Validation (if provided)
  const cleanPromoCode = String(rawPromoCode || paymentData?.promoCode || "").trim();
  let promoIdToRecord: string | null = null;
  let discountRatio = 1;
  const subtotalBeforeDiscount = calculatedTotalAmount;

  if (cleanPromoCode && companyId && subtotalBeforeDiscount > 0) {
    const promoEval = await validateAndPricePromoCode({
      companyId,
      code: cleanPromoCode,
      subtotal: subtotalBeforeDiscount,
      customerEmail: buyer.email,
      customerUserId: isCounterSale ? null : user?.id,
      targetType: "EVENT",
      targetId: eventId,
    });
    if (!promoEval.valid) {
      return formatResponse(false, null, promoEval.message || "Invalid promo code", 400);
    }
    promoIdToRecord = promoEval.promoId;
    calculatedTotalAmount = promoEval.finalAmount;
    discountRatio = subtotalBeforeDiscount > 0 ? calculatedTotalAmount / subtotalBeforeDiscount : 1;
  }

  const checkoutReference = `EVT-${crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
  const orderCurrency = dbTickets[0]?.currency || "KES";
  if (dbTickets.some((t) => (t.currency || "KES") !== orderCurrency)) {
    return formatResponse(false, null, "Tickets in different currencies must be ordered separately.", 400);
  }

  // Checked before any seat is held.
  const isFree = calculatedTotalAmount <= 0;
  const isGatewayPayment = !isFree && ![...COUNTER_METHODS, ...DEFERRED_METHODS].includes(paymentMethod);
  if (isGatewayPayment) {
    const offered = ticketPaymentMethods(dbEvent.company.PaymentSettings).map((m) => m.id as string);
    if (!offered.includes(paymentMethod)) {
      return formatResponse(false, null, "Please choose one of the payment methods this store offers.", 400);
    }
    if (paymentMethod === "mpesa" && orderCurrency !== "KES") {
      return formatResponse(false, null, "M-Pesa can only be used for prices in KES.", 400);
    }
    if (paymentMethod === "mpesa" && !(paymentData?.mpesaPhone || buyer.phone)) {
      return formatResponse(false, null, "An M-Pesa phone number is required.", 400);
    }
  }
  const quantityWanted = tickets.reduce((sum, t) => sum + t.quantity, 0);

  // Drawing QR codes is slow, so it happens before buyers start waiting for each other.
  const passes = await Promise.all(
    Array.from({ length: quantityWanted }, async () => {
      const code = crypto.randomUUID();
      return { code, qrUrl: await ticketQr(code).catch(() => null) };
    }),
  );

  // 3. Concurrency-Safe Transaction under Distributed Event Lock
  const lockResource = `checkout:event:${eventId}`;

  let purchases;
  try {
    purchases = await withDistributedLock(
      lockResource,
      async () => {
        return await runBalanceTransaction(
          async (tx) => {
            const createdPurchases = [];
            let nextPass = 0; // starts over when the transaction is retried

            // The whole event may hold fewer people than its ticket types add up to.
            if (dbEvent.maxCapacity) {
              const { _sum } = await tx.eventTicket.aggregate({ where: { eventId }, _sum: { quantitySold: true } });
              if ((_sum.quantitySold || 0) + quantityWanted > dbEvent.maxCapacity) {
                throw new SoldOut("There are not enough places left at this event.");
              }
            }

            for (const requestedTicket of tickets) {
              const dbTicket = ticketMap.get(requestedTicket.ticketId)!;
              const rawLineTotal = dbTicket.price * requestedTicket.quantity;
              const lineItemTotal = Math.round(rawLineTotal * discountRatio * 100) / 100;

              // Atomic ticket allocation guard: Ensure quantitySold does not exceed quantityTotal under race conditions
              const updatedTicket = await tx.eventTicket.updateMany({
                where: {
                  id: dbTicket.id,
                  quantityTotal: dbTicket.quantityTotal,
                  quantitySold: {
                    lte: dbTicket.quantityTotal - requestedTicket.quantity,
                  },
                },
                data: {
                  quantitySold: { increment: requestedTicket.quantity },
                },
              });

              if (updatedTicket.count === 0) {
                throw new SoldOut(`There are not enough "${dbTicket.name}" tickets left.`);
              }

              // Create ticket purchase tracking record
              const purchase = await tx.eventTicketPurchase.create({
                data: {
                  eventId,
                  ticketId: dbTicket.id,
                  companyId,
                  buyerId: isCounterSale ? null : user?.id || null,
                  buyerName: buyer.name,
                  buyerEmail: buyer.email,
                  buyerPhone: buyer.phone || null,
                  quantity: requestedTicket.quantity,
                  unitPrice: dbTicket.price,
                  totalAmount: lineItemTotal,
                  currency: dbTicket.currency || orderCurrency,
                  paymentMethod,
                  checkoutReference,
                  collectedBy: isGatewayPayment || isFree ? null : "STORE",
                  posSessionId: isCounterSale ? posSessionId || null : null,
                  operatorId: isCounterSale ? user?.id : null,
                  cashierName: isCounterSale ? cashierName || user?.name || null : null,
                },
              });

              // Map attendees with unique ticket codes and generated scannable QR data URLs
              const providedAttendees = Array.isArray(requestedTicket.attendees)
                ? requestedTicket.attendees
                : [];
              const rawAttendees = Array.from(
                { length: requestedTicket.quantity },
                (_, idx) => providedAttendees[idx] || {},
              );

              const attendeesData = rawAttendees.map((attendee) => {
                const { code, qrUrl } = passes[nextPass++];
                return {
                  purchaseId: purchase.id,
                  ticketId: dbTicket.id,
                  eventId,
                  fullName: attendee.fullName || buyer.name,
                  email: attendee.email || buyer.email,
                  phone: attendee.phone || buyer.phone || null,
                  ticketCode: code,
                  qrCodeUrl: qrUrl,
                };
              });

              await tx.eventTicketAttendee.createMany({
                data: attendeesData,
              });

              createdPurchases.push(purchase);
            }

            if (posSessionId && COUNTER_METHODS.includes(paymentMethod) && calculatedTotalAmount > 0) {
              await tx.posSession.updateMany({
                where: { id: posSessionId, companyId },
                data: {
                  totalSales: { increment: calculatedTotalAmount },
                  totalTransactions: { increment: 1 },
                },
              });
            }

            return createdPurchases;
          },
        );
      },
      25, // seconds the lock may be held: longer than the transaction can run
      10_000, // how long a buyer waits for others in a rush
    );

  } catch (error: any) {
    if (error instanceof SoldOut) return formatResponse(false, null, error.message, 409);
    console.error("[EVENT_CHECKOUT_TRANSACTION_ERROR]:", error?.message || error);
    return formatResponse(false, null, "Your tickets could not be reserved. Please try again.", 503);
  }

  // 4. Payment. Seats are held; every way out below either settles the order or gives them back.
  const lead = purchases[0];
  const link = ticketUrl(dbEvent.company, checkoutReference, dbEvent.startDateTime);
  let payment: StartedPayment | null = null;
  try {
    if (isGatewayPayment) {
      payment = await startTicketPayment(paymentMethod, {
        id: lead.id,
        checkoutReference,
        companyId,
        total: calculatedTotalAmount,
        currency: orderCurrency,
        email: buyer.email,
        phone: paymentData?.mpesaPhone ?? buyer.phone,
        returnUrl: link || undefined,
      });
      await prisma.eventTicketPurchase.updateMany({
        where: { checkoutReference, paymentStatus: "PENDING" },
        data: { transactionId: payment.gatewayReference, collectedBy: payment.collectedBy },
      });
    } else if (isFree || COUNTER_METHODS.includes(paymentMethod)) {
      await settleWithoutGateway(checkoutReference, paymentMethod || "free");
    } else {
      await prisma.eventTicketPurchase.update({ where: { id: lead.id }, data: queueTicketUpdate(lead, "RESERVED", dbEvent) });
      sendSoon(lead.id);
    }
  } catch (error: any) {
    console.error("[EVENT_CHECKOUT_PAYMENT_ERROR]:", error?.message || error);
    // Once the gateway has accepted the request the customer may still pay, so those seats stay held.
    if (!payment) await abandonCheckout(checkoutReference).catch((e) => console.error("[EVENT_CHECKOUT_RELEASE_ERROR]", e));
    if (!payment) return formatResponse(false, null, "The payment could not be started and you were not charged. Please try again or use another method.", 502);
  }

  if (promoIdToRecord) {
    await recordPromoCodeRedemption({
      promoId: promoIdToRecord,
      customerEmail: buyer.email,
      customerUserId: isCounterSale ? null : user?.id,
      orderId: lead.id,
      targetType: "EVENT",
      targetId: eventId,
    }).catch((e) => console.warn("[EVENT_CHECKOUT] Failed to record promo redemption:", e));
  }
  await clearEventCaches(companyId, eventId);

  const saved = await prisma.eventTicketPurchase.findMany({
    where: { checkoutReference },
    select: { id: true, ticketId: true, quantity: true, unitPrice: true, totalAmount: true, currency: true, paymentStatus: true },
    orderBy: { id: "asc" },
  });
  return formatResponse(
    true,
    {
      checkoutReference,
      orderToken: ticketToken(companyId, checkoutReference, dbEvent.startDateTime),
      status: saved[0]?.paymentStatus,
      subtotal: subtotalBeforeDiscount,
      discountAmount: Math.max(0, subtotalBeforeDiscount - calculatedTotalAmount),
      totalAmount: calculatedTotalAmount,
      currency: orderCurrency,
      purchases: saved,
      authorizationUrl: payment?.authorizationUrl ?? null,
      message: payment?.message ?? (saved[0]?.paymentStatus === "PAID" ? "Your tickets are ready." : "Your tickets are reserved."),
    },
    payment ? "Payment started" : "Checkout completed successfully",
    201,
  );
}

class SoldOut extends Error {}

export const POST = withApiHandler(handlePost, {
  requireAuth: false,
  requireRateLimit: true,
  requireIdempotency: true,
});
