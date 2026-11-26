import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { withDistributedLock } from "@/lib/idempotency";
import { z } from "zod";
import crypto from "crypto";
import QRCode from "qrcode";

import { getCompanyPaymentConfig } from "@/lib/paymentsv2/index";
import { initiateMpesaPayment } from "@/lib/paymentsv2/mpesa";
import { initiatePaystackPayment } from "@/lib/paymentsv2/paystack";
import { initiatePaystackPayment as initiateGhubaPayment } from "@/lib/payments/paystack";
import { initiateStripePaymentIntent } from "@/lib/paymentsv2/stripe";
import { createPaypalOrder } from "@/lib/paymentsv2/paypal";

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
        quantity: z.number().int().positive("quantity must be at least 1"),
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
    .min(1, "At least one ticket must be selected"),
  paymentMethod: z.string().min(1, "paymentMethod is required"),
  paymentData: z.record(z.any()).optional(),
  posSessionId: z.string().optional().nullable(),
  operatorId: z.string().optional().nullable(),
  cashierName: z.string().optional().nullable(),
});

async function handlePost(req: Request, context: any) {
  const body = await req.json().catch(() => null);
  if (!body) {
    return formatResponse(false, null, "Invalid JSON payload", 400);
  }

  const parsed = eventCheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return formatResponse(false, null, parsed.error.errors, 400);
  }

  const { eventId, buyer, tickets, paymentMethod, companyId: rawCompanyId, paymentData, posSessionId, operatorId, cashierName } =
    parsed.data;

  // 0. Authoritative Event & Tenant Resolution
  const dbEvent = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, companyId: true },
  });
  if (!dbEvent) {
    return formatResponse(false, null, "Event not found", 404);
  }
  const companyId = dbEvent.companyId || context.companyId || context.user?.companyId || rawCompanyId;

  // 0b. Enforce Authenticated Store-Staff Authorization for Immediate In-Person/POS PAID Settlement
  const isImmediatePosMethod = ["cash", "card", "pos", "in_person"].includes(
    String(paymentMethod || "").toLowerCase(),
  );
  if (isImmediatePosMethod) {
    const auth = context.user ? { success: true, user: context.user } : await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return formatResponse(
        false,
        null,
        "Unauthorized: In-person/POS ticket payment requires authenticated store staff.",
        401,
      );
    }
    const staffRole = String((auth.user as any).role || "").toUpperCase();
    const staffCompanyId = (auth.user as any).companyId;
    const isSuperAdmin = staffRole === "SUPER_ADMIN";
    const isAllowedStaff = ["SUPER_ADMIN", "ADMIN", "STAFF", "CASHIER"].includes(staffRole);
    if (!isAllowedStaff || (!isSuperAdmin && companyId && staffCompanyId !== companyId)) {
      return formatResponse(
        false,
        null,
        "Forbidden: Only authorized staff of this store may mark in-person/POS event tickets as PAID.",
        403,
      );
    }
  }

  // 1. Fetch all requested tickets scoped strictly to this event & tenant
  const ticketIds = tickets.map((t) => t.ticketId);
  const dbTickets = await prisma.eventTicket.findMany({
    where: {
      id: { in: ticketIds },
      eventId,
      ...(companyId ? { companyId } : {}),
    },
    take: 100,
  });

  const ticketMap = new Map(dbTickets.map((t) => [t.id, t]));
  let calculatedTotalAmount = 0;

  // 2. Structural Pre-Validation Pass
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

  // 3. Concurrency-Safe Transaction under Distributed Event Lock
  const lockResource = `checkout:event:${eventId}`;

  try {
    const purchases = await withDistributedLock(
      lockResource,
      async () => {
        return await prisma.$transaction(
          async (tx) => {
            const createdPurchases = [];

            for (const requestedTicket of tickets) {
              const dbTicket = ticketMap.get(requestedTicket.ticketId)!;
              const lineItemTotal = dbTicket.price * requestedTicket.quantity;

              // Atomic ticket allocation guard: Ensure quantitySold does not exceed quantityTotal under race conditions
              const updatedTicket = await tx.eventTicket.updateMany({
                where: {
                  id: dbTicket.id,
                  quantitySold: {
                    lte: dbTicket.quantityTotal - requestedTicket.quantity,
                  },
                },
                data: {
                  quantitySold: { increment: requestedTicket.quantity },
                },
              });

              if (updatedTicket.count === 0) {
                throw new Error(
                  `Insufficient ticket allocations remaining for ${dbTicket.name}`,
                );
              }

              // Create ticket purchase tracking record
              const purchase = await tx.eventTicketPurchase.create({
                data: {
                  eventId,
                  ticketId: dbTicket.id,
                  companyId: companyId || null,
                  buyerId: buyer.id || null,
                  buyerName: buyer.name,
                  buyerEmail: buyer.email,
                  buyerPhone: buyer.phone || null,
                  quantity: requestedTicket.quantity,
                  unitPrice: dbTicket.price,
                  totalAmount: lineItemTotal,
                  paymentMethod,
                  posSessionId: posSessionId || null,
                  operatorId: operatorId || null,
                  cashierName: cashierName || null,
                },
              });

              // Map attendees with unique ticket codes and generated scannable QR data URLs
              const attendeesData = await Promise.all(
                rawAttendees.map(async (attendee) => {
                  const code = crypto.randomUUID();
                  let qrUrl = null;
                  try {
                    qrUrl = await QRCode.toDataURL(code, {
                      width: 250,
                      margin: 1,
                      color: { dark: "#0f172a", light: "#ffffff" },
                    });
                  } catch (e) { }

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
                })
              );

              await tx.eventTicketAttendee.createMany({
                data: attendeesData,
              });

              createdPurchases.push(purchase);
            }

            if (posSessionId) {
              await tx.posSession.update({
                where: { id: posSessionId },
                data: {
                  totalSales: { increment: calculatedTotalAmount },
                  totalTransactions: { increment: 1 },
                },
              }).catch(() => null);
            }

            return createdPurchases;
          },
          { timeout: 15000 },
        );
      },
      15, // 15s lock TTL
      5000, // 5s spin-wait timeout
    );

    // 4. Dynamic Payment Integration Switch Pipeline
    let paymentResponse: any = null;
    const primaryOrderContext = purchases[0];
    const cfg = companyId ? await getCompanyPaymentConfig(companyId) : null;

    if (calculatedTotalAmount > 0) {
      switch (paymentMethod) {
        case "mpesa": {
          const phoneNumber = paymentData?.mpesaPhone ?? buyer.phone;
          if (!phoneNumber) {
            return formatResponse(
              false,
              null,
              "M-Pesa valid active phone number is required",
              400,
            );
          }
          paymentResponse = await initiateMpesaPayment(
            primaryOrderContext,
            phoneNumber,
            cfg?.credentials,
          );
          break;
        }
        case "paystack":
          paymentResponse = await initiatePaystackPayment(
            primaryOrderContext,
            buyer.email,
            cfg?.credentials,
            "",
          );
          break;
        case "ghuba":
          paymentResponse = await initiateGhubaPayment(
            primaryOrderContext,
            buyer.email,
          );
          break;
        case "stripe":
          paymentResponse = await initiateStripePaymentIntent(
            primaryOrderContext,
            cfg?.credentials,
          );
          break;
        case "paypal":
          paymentResponse = await createPaypalOrder(
            primaryOrderContext,
            cfg?.credentials,
          );
          break;
        case "cash":
        case "card":
        case "pos":
        case "in_person":
          paymentResponse = {
            message: "In-person POS payment collected successfully.",
          };
          await prisma.eventTicketPurchase.updateMany({
            where: { id: { in: purchases.map((p) => p.id) } },
            data: { paymentStatus: "PAID" },
          });
          break;
        case "cod":
        case "pickupatshop":
          paymentResponse = {
            message:
              "Payment confirmation standard offline authorization pending.",
          };
          await prisma.eventTicketPurchase.updateMany({
            where: { id: { in: purchases.map((p) => p.id) } },
            data: { paymentStatus: "PENDING" },
          });
          break;
        default:
          paymentResponse = {
            message: "Unknown or fallback custom option processing specified.",
          };
      }
    } else {
      paymentResponse = {
        message: "Free admission voucher access bypass processed.",
      };
      await prisma.eventTicketPurchase.updateMany({
        where: { id: { in: purchases.map((p) => p.id) } },
        data: { paymentStatus: "PAID" },
      });
    }

    return formatResponse(
      true,
      {
        totalAmount: calculatedTotalAmount,
        purchases,
        ...(paymentResponse && typeof paymentResponse === "object"
          ? paymentResponse
          : { paymentData: paymentResponse }),
      },
      "Checkout completed successfully",
      201,
    );
  } catch (error: any) {
    const outMessage = error instanceof Error ? error.message : String(error);
    console.error("[EVENT_CHECKOUT_TRANSACTION_ERROR]:", outMessage);

    return formatResponse(
      false,
      null,
      "An unexpected error occurred during checkout processing.",
      400,
    );
  }
}

export const POST = withApiHandler(handlePost, {
  requireAuth: false,
  requireRateLimit: true,
  requireIdempotency: true,
});
