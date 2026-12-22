import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { unifiedOrderSchema } from "@/lib/orders/orderSchemas";
import { createOrder } from "@/lib/orders/centralizedCreateOrder";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { PosPaymentError, preparePosMpesaPayment, settlePosMpesaPayment } from "@/lib/pos/posMpesaSettlement";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth, type VerifiedUser } from "@/lib/verifyAuth";
import { createAuthoritativeServiceBooking } from "@/lib/services/serviceLifecycle";
import { calculateServiceAvailability } from "@/lib/services/availabilityEngine";
import { getVerticalProfile } from "@/lib/services/verticalProfiles";
import { getCorsHeaders } from "@/lib/cors";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": [
    "Content-Type",
    "Authorization",
    "cache-control",
    "x-api-key",
    "X-Requested-With",
    "Accept",
    "Idempotency-Key",
  ].join(", "),
  "Access-Control-Max-Age": "86400",
};

function response(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: CORS_HEADERS,
  });
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export const POST = withApiHandler(
  async (req, context: any) => {
    const companyId = context.companyId || context.user?.companyId;
    try {
      const incoming = await req.json();

      /**
       * --------------------------------------------------
       * SERVICE CHECKOUT NORMALIZATION
       * --------------------------------------------------
       */
      const billing = incoming.billing ?? {};
      const appointment = incoming.appointment ?? {};

      const rawItems = Array.isArray(incoming.items)
        ? incoming.items
        : [
          {
            marketplaceListingId:
              incoming.listingId ?? incoming.marketplaceListingId,
            quantity: incoming.quantity ?? 1,
            price: incoming.price,
            serviceNotes:
              incoming.serviceNotes ?? incoming.serviceName ?? null,
            date: incoming.date ?? appointment.date ?? null,
            timeSlot: incoming.timeSlot ?? appointment.timeSlot ?? null,
            selectedOptions:
              incoming.selectedOptions ?? incoming.variants ?? [],
          },
        ];

      const normalized = {
        name: billing.name ?? incoming.name,
        email: billing.email ?? incoming.email,
        phone: billing.phone ?? incoming.phone,
        mpesaPhone: incoming.mpesaPhone ?? billing.mpesaPhone ?? undefined,
        consumerId: incoming.consumerId,
        companyId: incoming.companyId ?? rawItems?.[0]?.companyId ?? undefined,
        orderType: "SERVICE",
        source: incoming.source ?? "WEBSITE",
        paymentOption: incoming.paymentOption ?? "cod",
        posSessionId: incoming.posSessionId,
        operatorId: incoming.operatorId,
        cashierName: incoming.cashierName,
        items: rawItems.map((item: any) => ({
          marketplaceListingId: item.marketplaceListingId ?? item.listingId,
          quantity: Number(item.quantity ?? 1),
          price: item.price != null ? Number(item.price) : undefined,
          totalPrice: item.totalPrice ?? item.subtotal ?? item.subTotal,
          date: item.date ?? appointment.date ?? null,
          timeSlot: item.timeSlot ?? appointment.timeSlot ?? null,
          selectedOptions: item.selectedOptions ?? item.variants ?? [],
          serviceNotes:
            item.serviceNotes ??
            incoming.serviceNotes ??
            incoming.serviceName ??
            null,
          appointmentId: item.appointmentId ?? incoming.appointmentId,
        })),
        shippingAddress: incoming.shippingAddress ?? incoming.address ?? undefined,
        shippingMethod: incoming.shippingMethod ?? undefined,
        promoCode: incoming.promoCode ?? undefined,
        notes: incoming.notes ?? incoming.serviceNotes ?? undefined,
        trackingNumber: incoming.trackingNumber ?? undefined,
        idempotencyKey: incoming.idempotencyKey ?? undefined,
        paymentData: incoming.paymentData ?? {
          locationType: appointment.locationType,
          provider: appointment.provider,
          serviceName: incoming.serviceName,
          notes: incoming.serviceNotes,
          receiptMode: incoming.receiptMode,
          skipEtims: incoming.skipEtims,
          customerPin: incoming.customerPin,
        },
        metadata: {
          appointment,
          serviceName: incoming.serviceName,
          channel: "SERVICE",
        },
      };

      // Enforce identifiable customer details ONLY for public online bookings, NEVER for POS transactions
      const isPos =
        normalized.source === "POS" ||
        incoming.channel === "POS" ||
        Boolean(normalized.posSessionId);
      if (!isPos && (!normalized.name || (normalized.name.trim().toLowerCase() === "walk-in customer" && !normalized.phone))) {
        return response(
          {
            success: false,
            error: "Customer required: Please select or create an identifiable customer before booking a service.",
          },
          400
        );
      }

      /**
       * --------------------------------------------------
       * VALIDATE
       * --------------------------------------------------
       */
      const parsed = unifiedOrderSchema.safeParse(normalized);

      if (!parsed.success) {
        return response(
          {
            success: false,
            error: "Service order validation failed",
            details: parsed.error.flatten(),
          },
          400,
        );
      }

      const data = parsed.data;

      /**
       * --------------------------------------------------
       * PRE-PAYMENT SLOT AVAILABILITY CHECK (Prevents charging for taken slots)
       * --------------------------------------------------
       */
      const preCheckItem = data.items?.[0];
      const preCheckDate = preCheckItem?.date || appointment.date;
      const preCheckRawSlot = String(preCheckItem?.timeSlot || appointment.timeSlot || "");
      const preCheckStartTime = preCheckRawSlot.split(/\s*-\s*/)[0].trim();
      const requestedStaffId =
        incoming.assignedStaffId ||
        appointment.assignedStaffId ||
        appointment.staffId ||
        incoming.staffId ||
        (appointment.provider && /^[0-9a-fA-F]{24}$/.test(String(appointment.provider))
          ? String(appointment.provider)
          : undefined);
      if (!isPos && !data.isWalkIn && data.companyId && preCheckDate && preCheckStartTime) {
        const preAvail = await calculateServiceAvailability({
          companyId: data.companyId,
          serviceId: preCheckItem?.marketplaceListingId || undefined,
          staffId: requestedStaffId,
          date: preCheckDate,
        });
        const slotOk = preAvail.slots.some((s) => s.startTime === preCheckStartTime && s.available);
        if (!slotOk && preAvail.slots.length > 0) {
          return response(
            { success: false, error: "Selected time slot is no longer available. Please pick another slot." },
            409
          );
        }
      }

      // Phase 1 & 5: If settling an existing ServiceJobCard from Service POS, validate & guard against duplicate settlement
      const settleJobCardId =
        incoming.jobCardId && /^[0-9a-fA-F]{24}$/.test(String(incoming.jobCardId))
          ? String(incoming.jobCardId)
          : null;
      let existingJobCardToSettle: any = null;
      let existingBookingToSettle: any = null;
      if (settleJobCardId && data.companyId) {
        existingJobCardToSettle = await prisma.serviceJobCard.findFirst({
          where: { id: settleJobCardId, companyId: data.companyId },
          include: {
            booking: true,
            lineItems: true,
            quotations: { include: { items: true }, orderBy: { createdAt: "desc" } },
          },
        });
        if (!existingJobCardToSettle) {
          existingBookingToSettle = await prisma.serviceBooking.findFirst({
            where: { id: settleJobCardId, companyId: data.companyId },
          });
          if (!existingBookingToSettle) {
            return response({ success: false, error: "Job card or booking not found for this store" }, 404);
          }
          if (existingBookingToSettle.paymentStatus === "COMPLETED" || existingBookingToSettle.orderId) {
            return response(
              { success: false, error: "This appointment has already been settled and paid." },
              409
            );
          }
        }
        if (existingJobCardToSettle.stage === "COMPLETED" || existingJobCardToSettle.orderId) {
          return response(
            { success: false, error: "This job card has already been settled and completed." },
            409
          );
        }
      }

      // Resolve User.id -> Consumer.id so ServiceBooking.consumerId & ServiceJobCard.consumerId store canonical Consumer.id
      let resolvedConsumerId: string | null = null;
      if (data.consumerId && data.companyId && /^[0-9a-fA-F]{24}$/.test(String(data.consumerId))) {
        const directConsumer = await prisma.consumer.findFirst({
          where: {
            companyId: data.companyId,
            OR: [{ id: String(data.consumerId) }, { userId: String(data.consumerId) }],
          },
          select: { id: true },
        });
        resolvedConsumerId = directConsumer?.id || null;
      } else if (existingJobCardToSettle?.consumerId) {
        resolvedConsumerId = existingJobCardToSettle.consumerId;
      }

      /**
       * --------------------------------------------------
       * STAFF AND M-PESA CHECKS (before the order exists)
       * --------------------------------------------------
       */
      const svcOpt = String(data.paymentOption || "").toLowerCase();
      let staffUser: VerifiedUser | undefined;
      if (isPos || svcOpt === "cash" || svcOpt === "split" || incoming.posMpesa) {
        // This route also serves guests, so the wrapper does not load the signed-in user.
        staffUser = context?.user ?? (await verifyAuth(req)).user;
        const callerRole = String(staffUser?.role || "").toUpperCase();
        const isStaffCaller = ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "STAFF", "STAFF_MEMBER", "EDUCATOR", "SERVICE_PROVIDER"].includes(callerRole);
        if (!staffUser?.id || !isStaffCaller) {
          return response({ success: false, error: "Staff authentication required for POS / counter payment completion." }, 403);
        }
      }
      // Older POS screens send only the typed code.
      const posMpesaInput =
        incoming.posMpesa ??
        (isPos && incoming.transactionReference
          ? { type: "TILL", code: String(incoming.transactionReference), amount: incoming.totalPrice }
          : null);
      const posMpesa =
        posMpesaInput && svcOpt === "mpesa"
          ? await preparePosMpesaPayment({
              input: posMpesaInput,
              user: staffUser,
              companyId: data.companyId,
              saleTotal: Number(incoming.totalPrice ?? 0),
              cashierName: data.cashierName,
            })
          : null;

      /**
       * --------------------------------------------------
       * UNIFIED CREATE ORDER
       * --------------------------------------------------
       */
      const result = await createOrder({
        companyId: data.companyId,
        consumerId: data.consumerId,
        orderType: "SERVICE",
        orderSource: data.source as any,
        name: data.name,
        email: data.email,
        phone: data.phone,
        mpesaPhone: data.mpesaPhone,
        paymentOption: data.paymentOption,
        items: data.items,
        shippingAddress: data.shippingAddress,
        shippingMethod: data.shippingMethod,
        promoCode: data.promoCode,
        notes: data.notes,
        trackingNumber: data.trackingNumber,
        idempotencyKey: data.idempotencyKey,
        posSessionId: data.posSessionId,
        operatorId: data.operatorId,
        cashierName: data.cashierName,
        isWalkIn: data.isWalkIn,
        customerType: data.customerType,
        channel: isPos ? "POS" : "WEBSITE",
        actorType: isPos ? "STAFF" : "CUSTOMER",
        metadata: {
          ...(data.metadata ?? {}),
          appointment,
          paymentData: data.paymentData,
          serviceName: incoming.serviceName,
          channel: isPos ? "POS" : "SERVICE",
        },
      });

      /**
       * --------------------------------------------------
       * PAYMENT (with double M-Pesa STK guard for POS)
       * --------------------------------------------------
       */
      let payment: any;
      if (posMpesa) {
        payment = await settlePosMpesaPayment(result.order, posMpesa);
      } else {
        payment = await processOrderPayment({
          order: result.order,
          companyId: data.companyId,
          paymentOption: data.paymentOption,
          email: data.email,
          phone: data.phone,
          mpesaPhone: data.mpesaPhone,
          paymentData: data.paymentData,
        });
      }

      // Activate FitnessMembership if any POS/Service item is a MembershipPlan and payment is verified
      if (data.companyId && resolvedConsumerId && !result.alreadyExists) {
        try {
          const refreshedOrder = await prisma.customerOrder.findUnique({
            where: { id: result.order.id },
            select: { paymentStatus: true, status: true },
          });
          const isPaid =
            refreshedOrder?.paymentStatus === "COMPLETED" ||
            refreshedOrder?.status === "PAID" ||
            payment?.status === "COMPLETED";

          if (isPaid) {
            const candidateIds = (data.items || [])
              .map((it: any) => {
                if (typeof it?.sku === "string" && it.sku.startsWith("MEMBERSHIP_PLAN:")) {
                  return it.sku.replace("MEMBERSHIP_PLAN:", "");
                }
                return it?.marketplaceListingId || null;
              })
              .filter((id: any) => typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id));

            if (candidateIds.length > 0) {
              const matchedPlans = await prisma.membershipPlan.findMany({
                where: { companyId: data.companyId, id: { in: candidateIds } },
                select: { id: true },
                take: 100,
              });
              if (matchedPlans.length > 0) {
                const { createConsumerMembership } = await import("@/server/services/fitnessService");
                for (const p of matchedPlans) {
                  await createConsumerMembership(data.companyId, {
                    consumerId: resolvedConsumerId,
                    planId: p.id,
                    orderId: result.order.id,
                    notes: `Activated via ${isPos ? "Fitness POS" : "Service Order"}`,
                  }).catch((mErr: any) => {
                    console.warn("[POS_MEMBERSHIP_ACTIVATION_WARN]", mErr?.message);
                  });
                }
              }
            }
          }
        } catch (membershipErr) {
          console.warn("[POS_MEMBERSHIP_CHECK_WARN]", membershipErr);
        }
      }

      // Bridge into authoritative ServiceBooking / ServiceJobCard so Storefront, Ghuba & POS share one source of truth
      let serviceBooking = null;
      let serviceJobCard = null;
      let bookingWarning: string | null = null;
      const firstItem = data.items?.[0];

      if (existingJobCardToSettle && !result.alreadyExists && data.companyId) {
        // Settlement Mode: link CustomerOrder & Invoice to existing ServiceJobCard, do NOT spawn duplicate ServiceBooking
        try {
          serviceJobCard = await prisma.$transaction(async (tx) => {
            const acceptedOrSentQuote = existingJobCardToSettle.quotations?.find(
              (q: any) => !q.convertedInvoiceId && (q.status === "ACCEPTED" || q.status === "SENT")
            );
            if (acceptedOrSentQuote) {
              const invNum = `INV-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
              const createdInv = await tx.invoice.create({
                data: {
                  invoiceNumber: invNum,
                  companyId: data.companyId,
                  orderId: result.order.id,
                  quotationId: acceptedOrSentQuote.id,
                  consumerId: resolvedConsumerId,
                  customerName: existingJobCardToSettle.customerName,
                  customerPhone: existingJobCardToSettle.customerPhone,
                  subtotal: Number(acceptedOrSentQuote.subtotal || 0),
                  taxAmount: Number(acceptedOrSentQuote.taxAmount || 0),
                  discountAmount: Number(acceptedOrSentQuote.discountAmount || 0),
                  amount: Number(acceptedOrSentQuote.totalAmount || 0),
                  amountPaid: Number(result.order.totalFinalPrice || 0),
                  amountDue: 0,
                  currency: acceptedOrSentQuote.currency || "KES",
                  issueDate: new Date(),
                  dueDate: new Date(),
                  status: "PAID",
                },
              });
              await tx.quotation.update({
                where: { id: acceptedOrSentQuote.id },
                data: { status: "CONVERTED", convertedInvoiceId: createdInv.id },
              });
            }

            if (existingJobCardToSettle.bookingId) {
              serviceBooking = await tx.serviceBooking.update({
                where: { id: existingJobCardToSettle.bookingId },
                data: { paymentStatus: "COMPLETED" },
              });
            }

            const existingAudit = Array.isArray(existingJobCardToSettle.auditHistory)
              ? existingJobCardToSettle.auditHistory
              : [];
            return await tx.serviceJobCard.update({
              where: { id: existingJobCardToSettle.id },
              data: {
                orderId: result.order.id,
                consumerId: resolvedConsumerId || existingJobCardToSettle.consumerId || null,
                stage: "COMPLETED",
                actualCompletedDate: new Date(),
                auditHistory: [
                  ...existingAudit,
                  {
                    actorId: data.operatorId || "POS",
                    actorRole: "STAFF",
                    fromStage: existingJobCardToSettle.stage,
                    toStage: "COMPLETED",
                    orderId: result.order.id,
                    reason: "Settled in Service POS",
                    timestamp: new Date().toISOString(),
                  },
                ],
              },
            });
          });
        } catch (settleErr: any) {
          bookingWarning = settleErr?.message || "Job card POS settlement update failed";
          console.warn("[SERVICE_ORDER_JOBCARD_SETTLE]", bookingWarning);
        }
      } else if (existingBookingToSettle && !result.alreadyExists && data.companyId) {
        // Settlement Mode: link CustomerOrder to existing ServiceBooking without duplicating the appointment
        try {
          const existingAudit = Array.isArray(existingBookingToSettle.auditHistory)
            ? existingBookingToSettle.auditHistory
            : [];
          serviceBooking = await prisma.serviceBooking.update({
            where: { id: existingBookingToSettle.id },
            data: {
              orderId: result.order.id,
              consumerId: resolvedConsumerId || existingBookingToSettle.consumerId || null,
              paymentStatus: "COMPLETED",
              depositPaid: true,
              auditHistory: [
                ...existingAudit,
                {
                  actorId: data.operatorId || "POS",
                  actorRole: "STAFF",
                  fromStatus: existingBookingToSettle.status,
                  toStatus: existingBookingToSettle.status,
                  orderId: result.order.id,
                  reason: "Settled in Service POS",
                  timestamp: new Date().toISOString(),
                },
              ],
            },
          });
        } catch (settleErr: any) {
          bookingWarning = settleErr?.message || "Booking POS settlement update failed";
          console.warn("[SERVICE_ORDER_BOOKING_SETTLE]", bookingWarning);
        }
      } else if (!result.alreadyExists && data.companyId && firstItem) {
        try {
          const bookingDate = firstItem.date || appointment.date || new Date().toISOString().split("T")[0];
          const rawTimeSlot = String(firstItem.timeSlot || appointment.timeSlot || "09:00");
          const startTime = rawTimeSlot.split(/\s*-\s*/)[0].trim() || "09:00";
          const providerStaffId = requestedStaffId || null;
          const resolvedIsWalkIn = Boolean(
            data.isWalkIn || (isPos && (!appointment.date || appointment.mode === "walk-in"))
          );
          const created = await createAuthoritativeServiceBooking({
            companyId: data.companyId,
            marketplaceListingId: firstItem.marketplaceListingId || null,
            orderId: result.order.id,
            consumerId: resolvedConsumerId,
            customerName: data.name || "Service Customer",
            customerPhone: data.phone || data.mpesaPhone || "N/A",
            customerEmail: data.email || null,
            assignedStaffId: providerStaffId,
            vertical: incoming.vertical || "GENERAL_SERVICE",
            bookingDate,
            startTime,
            basePrice: Number(result.order.totalFinalPrice || 0),
            totalAmount: Number(result.order.totalFinalPrice || 0),
            depositPaid: data.paymentOption !== "cod" && Boolean((payment as any)?.success !== false),
            channel: isPos ? "POS" : incoming.channel || "WEBSITE",
            isWalkIn: resolvedIsWalkIn,
            serviceLocationType: appointment.locationType === "customer" ? "CUSTOMER_LOCATION" : "ON_SITE",
            serviceAddress: typeof data.shippingAddress === "string" ? data.shippingAddress : null,
            notes: data.notes || incoming.serviceName || null,
            idempotencyKey: data.idempotencyKey ? `order-bk-${data.idempotencyKey}` : `order-bk-${result.order.id}`,
          });
          serviceBooking = created.booking;

          const profile = getVerticalProfile(incoming.vertical || "GENERAL_SERVICE");
          if (serviceBooking && (incoming.createJobCard === true || (isPos && profile.requiresJobCard))) {
            // Prevent duplicate ServiceJobCard for the same bookingId or orderId
            const existingCard = await prisma.serviceJobCard.findFirst({
              where: {
                companyId: data.companyId,
                OR: [{ bookingId: serviceBooking.id }, { orderId: result.order.id }],
              },
            });
            if (existingCard) {
              serviceJobCard = existingCard;
            } else {
              const jobNum = `JOB-${Date.now().toString(36).toUpperCase().slice(-6)}`;
              serviceJobCard = await prisma.serviceJobCard.create({
                data: {
                  companyId: data.companyId,
                  bookingId: serviceBooking.id,
                  orderId: result.order.id,
                  consumerId: resolvedConsumerId,
                  marketplaceListingId: firstItem.marketplaceListingId || null,
                  assignedStaffId: providerStaffId,
                  jobNumber: jobNum,
                  vertical: (incoming.vertical || "GENERAL_SERVICE") as any,
                  stage: "INTAKE",
                  customerName: data.name || "Walk-in Guest",
                  customerPhone: data.phone || data.mpesaPhone || "N/A",
                  diagnosticFindings: data.notes || incoming.serviceName || null,
                  finalAmount: Number(result.order.totalFinalPrice || 0),
                  isApprovedByCustomer: true,
                  auditHistory: [
                    {
                      actorId: data.operatorId || "POS",
                      actorRole: isPos ? "STAFF" : "SYSTEM",
                      fromStage: null,
                      toStage: "INTAKE",
                      timestamp: new Date().toISOString(),
                    },
                  ],
                },
              });
            }
          }
        } catch (bkErr: any) {
          bookingWarning = bkErr?.message || "Service booking bridge failed";
          console.warn("[SERVICE_ORDER_BOOKING_BRIDGE]", bookingWarning);
        }
      }

      return response(
        {
          success: true,
          message: result.alreadyExists
            ? "Existing service order returned."
            : "Service order created successfully.",
          data: {
            order: result.order,
            pricing: result.pricing,
            trackingNumber: result.trackingNumber,
            payment,
            appointment,
            serviceBooking,
            serviceJobCard,
            bookingWarning,
            orderType: "SERVICE",
            alreadyExists: result.alreadyExists,
          },
        },
        result.alreadyExists ? 200 : 201,
      );
    } catch (error: any) {
      if (error instanceof PosPaymentError) {
        return response({ success: false, error: error.message }, error.status);
      }
      console.error("[SERVICE_ORDER_ERROR]", error);

      return response(
        {
          success: false,
          error: "Failed to create service order.",
        },
        500,
      );
    }
  },
  {
    requireAuth: false,
    requireRateLimit: true,
  },
);
