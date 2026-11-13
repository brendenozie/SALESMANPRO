import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { unifiedOrderSchema } from "@/lib/orders/orderSchemas";
import { createOrder } from "@/lib/orders/centralizedCreateOrder";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { createAuthoritativeServiceBooking } from "@/lib/services/serviceLifecycle";
import { calculateServiceAvailability } from "@/lib/services/availabilityEngine";
import { getVerticalProfile } from "@/lib/services/verticalProfiles";
import { syncAuthoritativePayment } from "@/lib/payments/syncPayment";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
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
  async (req) => {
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
        shippingAddress: incoming.shippingAddress ?? incoming.address ?? null,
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
      if (isPos && incoming.transactionReference && data.paymentOption === "mpesa") {
        payment = await syncAuthoritativePayment({
          orderId: result.order.id,
          companyId: data.companyId,
          transactionId: String(incoming.transactionReference),
          providerTransactionId: String(incoming.transactionReference),
          amount: Number(result.order.totalFinalPrice || 0),
          provider: "MPESA",
          channel: "POS",
          status: "COMPLETED",
          paidAt: new Date(),
        });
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

      // Bridge into authoritative ServiceBooking so Storefront, Ghuba & POS share one source of truth
      let serviceBooking = null;
      let serviceJobCard = null;
      let bookingWarning: string | null = null;
      const firstItem = data.items?.[0];
      if (!result.alreadyExists && data.companyId && firstItem) {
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
            consumerId: result.order.consumerId || data.consumerId || null,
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
            const jobNum = `JOB-${Date.now().toString(36).toUpperCase().slice(-6)}`;
            serviceJobCard = await prisma.serviceJobCard.create({
              data: {
                companyId: data.companyId,
                bookingId: serviceBooking.id,
                orderId: result.order.id,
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
      console.error("[SERVICE_ORDER_ERROR]", error);

      return response(
        {
          success: false,
          error: error?.message ?? "Failed to create service order.",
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
