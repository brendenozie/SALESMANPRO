import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { unifiedOrderSchema } from "@/lib/orders/orderSchemas";
import { createOrder } from "@/lib/orders/centralizedCreateOrder";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { PosPaymentError, preparePosMpesaPayment, settlePosMpesaPayment } from "@/lib/pos/posMpesaSettlement";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth, type VerifiedUser } from "@/lib/verifyAuth";
import {
  BookingInputError,
  createAuthoritativeServiceBooking,
  SlotConflictError,
  transitionServiceBookingStatus,
} from "@/lib/services/serviceLifecycle";
import { daysToReady, earliestReturn, makeReturn, returnProblem, type ReturnVisit } from "@/lib/services/returnVisit";
import { businessNow, findServiceArea, normalizeBookingPolicies, SERVICE_PLACES, toStartTime } from "@/lib/services/bookingPolicies";
import { PAYMENT_HOLD_MINUTES } from "@/lib/services/bookingPayment";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";
import { calculateServiceAvailability, parseDurationStringToMinutes } from "@/lib/services/availabilityEngine";
import { moveBookingWithJob, withJobBooking } from "@/lib/services/jobCardLifecycle";
import { getVerticalProfile } from "@/lib/services/verticalProfiles";
import { generateJobNumber } from "@/lib/services/jobCardSync";
import { getBookingBalance } from "@/lib/services/bookingBalance";
import { resolveServiceStaff } from "@/lib/services/serviceAccess";
import { getServiceAddons, PricingError } from "@/lib/pricing";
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

/** The vertical decides the job card stages, so take it from the business when the page does not say. */
async function defaultVertical(companyId: string): Promise<string> {
  const c = await prisma.company.findUnique({ where: { id: companyId }, select: { category: true, variant: true } });
  const text = `${c?.category || ""} ${c?.variant || ""}`.toLowerCase();
  const match: Array<[RegExp, string]> = [
    [/barber/, "BARBERSHOP"],
    [/spa|massage/, "SPA_MASSAGE"],
    [/salon|beauty/, "SALON_BEAUTY"],
    [/dry ?-?clean|laundry/, "DRYCLEANING_LAUNDRY"],
    [/clean/, "CLEANING_MAINTENANCE"],
    [/plumb|electric(?!al appliance)/, "PLUMBING_ELECTRICAL"],
    [/auto|garage|mechanic/, "AUTOMOTIVE_REPAIR"],
    [/photo/, "PHOTOGRAPHY_EVENTS"],
    [/consult|coach/, "CONSULTING_COACHING"],
  ];
  return match.find(([re]) => re.test(text))?.[1] || "GENERAL_SERVICE";
}

/** Guests see their own confirmation, not the stored records. */
const publicOrder = (o: any) => ({
  id: o.id,
  trackingNumber: o.trackingNumber,
  status: o.status,
  paymentStatus: o.paymentStatus,
  totalFinalPrice: o.totalFinalPrice,
});
const publicBooking = (b: any) => ({
  serviceBooking: b
    ? {
        id: b.id,
        bookingReference: b.bookingReference,
        status: b.status,
        bookingDate: b.bookingDate,
        startTime: b.startTime,
        endTime: b.endTime,
        totalAmount: b.totalAmount,
        returnVisit: b.propertyDetails?.returnVisit || null,
        holdExpiresAt: b.holdExpiresAt,
      }
    : null,
  trackingToken: b?.bookingReference ? buildSignedTrackingToken(b.companyId, b.bookingReference) : null,
});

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
          tierId: item.tierId ?? incoming.tierId ?? undefined,
          selectedAddons: item.selectedAddons ?? incoming.selectedAddons ?? undefined,
        })),
        shippingAddress: incoming.shippingAddress ?? incoming.address ?? undefined,
        shippingMethod: incoming.shippingMethod ?? undefined,
        promoCode: incoming.promoCode ?? undefined,
        notes: incoming.notes ?? incoming.serviceNotes ?? undefined,
        trackingNumber: incoming.trackingNumber ?? undefined,
        idempotencyKey: incoming.idempotencyKey ?? req.headers.get("idempotency-key") ?? undefined,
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
      if (!isPos && (!normalized.phone || String(normalized.phone).replace(/\D/g, "").length < 9)) {
        return response({ success: false, error: "Please enter a phone number we can reach you on." }, 400);
      }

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
      const isOnlineBooking = !isPos;
      if (isOnlineBooking && data.companyId) {
        const store = await prisma.company.findUnique({ where: { id: data.companyId }, select: { serviceBookingPolicies: true } });
        if (!store) return response({ success: false, error: "Business not found." }, 404);
        const rules = normalizeBookingPolicies(store.serviceBookingPolicies);
        if (["cod", "pickupatshop", "pending"].includes(data.paymentOption) && !rules.allowPayOnSite) {
          return response({ success: false, error: "This business asks for payment when booking. Please choose a payment method." }, 400);
        }
        const place = String(appointment.locationType || "").toUpperCase();
        if (SERVICE_PLACES.includes(place as any) && !rules.servicePlaces.includes(place as any)) {
          return response({ success: false, error: "This business does not offer that. Please choose another place." }, 400);
        }
      }
      // The area decides the fee, so it is taken from the business's own list and never from a price sent.
      let serviceArea: string | null = null;
      let returnVisit: ReturnVisit | null = null;
      if (isOnlineBooking && data.companyId && String(appointment.locationType || "").toUpperCase() === "CUSTOMER_LOCATION") {
        const rules = normalizeBookingPolicies((await prisma.company.findUnique({ where: { id: data.companyId }, select: { serviceBookingPolicies: true } }))?.serviceBookingPolicies);
        if (rules.serviceAreas.length) {
          const area = findServiceArea(rules, appointment.area);
          if (!area) return response({ success: false, error: "Please choose the area we should come to." }, 400);
          serviceArea = area.name;
        }
      }
      const preCheckItem = data.items?.[0];
      const preCheckDate = preCheckItem?.date || appointment.date;
      const preCheckRawSlot = String(preCheckItem?.timeSlot || appointment.timeSlot || "");
      const preCheckStartTime = toStartTime(preCheckRawSlot) || "";
      const requestedStaffId =
        incoming.assignedStaffId ||
        appointment.assignedStaffId ||
        appointment.staffId ||
        incoming.staffId ||
        (appointment.provider && /^[0-9a-fA-F]{24}$/.test(String(appointment.provider))
          ? String(appointment.provider)
          : undefined);
      // Memberships, e-books and the like are sold here too and have no appointment.
      const isTimed = Boolean(preCheckDate && preCheckStartTime);
      if (isOnlineBooking && !isTimed) {
        const service = /^[0-9a-fA-F]{24}$/.test(String(preCheckItem?.marketplaceListingId))
          ? await prisma.marketplaceListings.findUnique({ where: { id: preCheckItem.marketplaceListingId }, select: { itemType: true } })
          : null;
        if (preCheckDate || preCheckRawSlot || (service?.itemType === "SERVICE" && incoming.productType !== "ebook")) {
          return response({ success: false, error: "Please choose a date and time for your appointment." }, 400);
        }
      }
      if (isOnlineBooking && isTimed && data.companyId) {
        const preAvail = await calculateServiceAvailability({
          companyId: data.companyId,
          serviceId: preCheckItem?.marketplaceListingId || undefined,
          staffId: requestedStaffId,
          date: preCheckDate,
        });
        if (!preAvail.success) return response({ success: false, error: "Please choose a valid date." }, 400);
        const slotOk = preAvail.slots.some((s) => s.startTime === preCheckStartTime && s.available);
        // An idempotent retry finds its own slot taken, so let createOrder recognise it first.
        const isRetry = data.idempotencyKey
          ? await prisma.customerOrder.findFirst({ where: { idempotencyKey: data.idempotencyKey, companyId: data.companyId }, select: { id: true } })
          : null;
        if (!slotOk && !isRetry) {
          return response(
            { success: false, error: preAvail.closedReason || "Selected time slot is no longer available. Please pick another slot." },
            409
          );
        }
      }

      if (isOnlineBooking && isTimed && data.companyId && (appointment.returnDate || appointment.returnTime)) {
        const [store, rows] = await Promise.all([
          prisma.company.findUnique({ where: { id: data.companyId }, select: { serviceBookingPolicies: true } }),
          prisma.marketplaceListings.findMany({ where: { companyId: data.companyId, id: { in: data.items.map((i: any) => String(i.marketplaceListingId)).filter((id: string) => /^[0-9a-fA-F]{24}$/.test(id)) } }, select: { duration: true } }),
        ]);
        const rules = normalizeBookingPolicies(store?.serviceBookingPolicies);
        const days = daysToReady(Math.max(0, ...rows.map((r) => parseDurationStringToMinutes(r.duration) || 0)));
        const wrong = returnProblem(appointment.returnDate, appointment.returnTime, earliestReturn(String(preCheckDate).slice(0, 10), days, rules), rules);
        if (wrong) return response({ success: false, error: wrong }, 400);
        returnVisit = makeReturn(String(appointment.locationType || "").toUpperCase() === "CUSTOMER_LOCATION" ? "DELIVER" : "PICK_UP", appointment.returnDate, appointment.returnTime, rules);
      }

      // Phase 1 & 5: If settling an existing ServiceJobCard from Service POS, validate & guard against duplicate settlement
      const settleJobCardId =
        incoming.jobCardId && /^[0-9a-fA-F]{24}$/.test(String(incoming.jobCardId))
          ? String(incoming.jobCardId)
          : null;
      let existingJobCardToSettle: any = null;
      let existingBookingToSettle: any = null;
      if (settleJobCardId && !isPos) {
        return response({ success: false, error: "Job cards are settled at the counter." }, 403);
      }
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
          if (existingBookingToSettle.paymentStatus === "COMPLETED") {
            return response(
              { success: false, error: "This appointment has already been settled and paid." },
              409
            );
          }
        }
        const settledOrder = existingJobCardToSettle?.orderId
          ? await prisma.customerOrder.findFirst({
              where: { id: existingJobCardToSettle.orderId, companyId: data.companyId },
              select: { paymentStatus: true },
            })
          : null;
        const linkedBooking = existingJobCardToSettle?.booking;
        const balance = linkedBooking ? getBookingBalance(linkedBooking, existingJobCardToSettle) : null;
        if (settledOrder?.paymentStatus === "COMPLETED" || balance?.isPaid) {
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
        // Online, a customer can only book as themselves.
        if (resolvedConsumerId && !isPos) {
          const { user } = await verifyAuth(req).catch(() => ({ user: undefined }) as any);
          const own = user?.id ? await prisma.consumer.findFirst({ where: { userId: user.id }, select: { id: true } }) : null;
          if (own?.id !== resolvedConsumerId) resolvedConsumerId = null;
        }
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
        const counter = data.companyId ? await resolveServiceStaff(req, data.companyId, ["pos.create_sale", "services.manage", "orders.create"]) : null;
        if (!counter) {
          return response({ success: false, error: "You cannot record sales for this store." }, 403);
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
        serviceArea,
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

      if (result.alreadyExists && isOnlineBooking && result.order.status === "CANCELLED") {
        // A double click can leave a cancelled duplicate beside the real order. The booking decides.
        const booked = await prisma.serviceBooking.findFirst({
          where: {
            companyId: data.companyId,
            idempotencyKey: `order-bk-${data.idempotencyKey}`,
            status: { notIn: ["CANCELLED", "REJECTED", "EXPIRED"] },
          },
          include: { order: true },
        });
        if (!booked?.order) {
          return response({ success: false, error: "That attempt did not go through. Please try again." }, 409);
        }
        result.order = booked.order as typeof result.order;
        result.trackingNumber = booked.order.trackingNumber as typeof result.trackingNumber;
      }

      const firstItem = data.items?.[0];
      let serviceBooking: any = null;
      const payLater = ["cod", "pickupatshop", "pending"].includes(data.paymentOption);

      /**
       * --------------------------------------------------
       * RESERVE THE SLOT (online bookings, before any money moves)
       * --------------------------------------------------
       */
      if (isOnlineBooking && isTimed && firstItem) {
        if (result.alreadyExists) {
          serviceBooking = await prisma.serviceBooking.findFirst({ where: { orderId: result.order.id } });
          if (serviceBooking && result.order.companyId !== data.companyId) serviceBooking = null;
        }
        if (!serviceBooking) {
          try {
            const extras = await getServiceAddons(result.order.companyId, firstItem.marketplaceListingId, firstItem.selectedAddons);
            const listing = await prisma.marketplaceListings.findFirst({
              where: { id: firstItem.marketplaceListingId, companyId: result.order.companyId },
              select: { name: true, duration: true },
            });
            const base = parseDurationStringToMinutes(listing?.duration) || 30;
            const serviceMinutes = base < 24 * 60 ? base : 30;
            // Several services, or several of one: a dry cleaning order, or a cut and a beard trim.
            const basket = data.items.length > 1 || Number(firstItem.quantity || 1) > 1;
            const rows = basket
              ? await prisma.marketplaceListings.findMany({
                  where: { id: { in: data.items.map((i: any) => i.marketplaceListingId) }, companyId: result.order.companyId },
                  select: { id: true, name: true, duration: true },
                })
              : [];
            const priced = basket ? await prisma.orderItem.findMany({ where: { orderId: result.order.id }, select: { marketplaceListingId: true, price: true } }) : [];
            const lines = data.items.map((i: any) => {
              const row = rows.find((r) => r.id === i.marketplaceListingId);
              const minutes = parseDurationStringToMinutes(row?.duration) || 0;
              return {
                marketplaceListingId: i.marketplaceListingId,
                title: row?.name || "Service",
                quantity: Number(i.quantity || 1),
                unitPrice: Number(priced.find((p) => p.marketplaceListingId === i.marketplaceListingId)?.price || 0),
                // Work measured in days happens after the visit, so it takes no time in the diary.
                durationMinutes: minutes < 24 * 60 ? minutes : 0,
              };
            });
            const areaFee = serviceArea ? Number(result.pricing?.shipping || 0) : 0;
            const feeLine = areaFee > 0 ? [{ title: `${returnVisit ? "Collection and return" : "Travel"}: ${serviceArea}`, unitPrice: areaFee, durationMinutes: 0 }] : [];
            const visitMinutes = lines.reduce((sum: number, l: any) => sum + l.durationMinutes * l.quantity, 0);
            const locationType = String(appointment.locationType || "").toLowerCase();
            const created = await createAuthoritativeServiceBooking({
              companyId: result.order.companyId,
              marketplaceListingId: firstItem.marketplaceListingId,
              orderId: result.order.id,
              consumerId: resolvedConsumerId,
              customerName: data.name,
              customerPhone: data.phone,
              customerEmail: data.email || null,
              assignedStaffId: requestedStaffId || null,
              vertical: incoming.vertical || (await defaultVertical(result.order.companyId)),
              pricingModel: firstItem.tierId ? "PACKAGE" : "FIXED",
              bookingDate: String(preCheckDate),
              startTime: preCheckStartTime,
              durationMinutes: basket ? Math.max(serviceMinutes, visitMinutes) + extras.minutes : extras.minutes > 0 ? serviceMinutes + extras.minutes : undefined,
              basePrice: Number(result.order.totalFinalPrice || 0),
              totalAmount: Number(result.order.totalFinalPrice || 0),
              totalIsFinal: true,
              initialStatus: payLater ? undefined : "AWAITING_DEPOSIT",
              holdExpiresAt: payLater ? null : new Date(Date.now() + PAYMENT_HOLD_MINUTES * 60_000),
              depositRequired: !payLater,
              depositAmount: payLater ? 0 : Number(result.order.totalFinalPrice || 0),
              channel: incoming.channel || "WEBSITE",
              serviceLocationType: ["customer", "customer_location"].includes(locationType)
                ? "CUSTOMER_LOCATION"
                : ["online", "remote"].includes(locationType)
                  ? "REMOTE"
                  : "ON_SITE",
              serviceAddress: String(appointment.address || (typeof data.shippingAddress === "string" ? data.shippingAddress : "")).slice(0, 300) || null,
              customerInstructions: String(incoming.customerInstructions || data.notes || "").slice(0, 1000) || null,
              propertyDetails:
                firstItem.tierId || serviceArea || returnVisit
                  ? { ...(firstItem.tierId ? { packageName: firstItem.tierId } : {}), ...(serviceArea ? { serviceArea, areaFee } : {}), ...(returnVisit ? { returnVisit } : {}) }
                  : null,
              notes: basket ? lines.map((l: any) => `${l.quantity} x ${l.title}`).join(", ").slice(0, 500) : listing?.name || null,
              items: basket
                ? [...lines, ...extras.addons.map((a: any) => ({ addonId: a.id, title: a.name, quantity: a.quantity, unitPrice: a.price, durationMinutes: a.durationMinutes })), ...feeLine]
                : extras.addons.length || feeLine.length
                ? [
                    {
                      marketplaceListingId: firstItem.marketplaceListingId,
                      title: `${listing?.name || "Service"}${firstItem.tierId ? ` (${firstItem.tierId})` : ""}`,
                      unitPrice: Math.max(0, Number(result.order.totalFinalPrice || 0) - extras.total - areaFee),
                      durationMinutes: serviceMinutes,
                    },
                    ...extras.addons.map((a: any) => ({ addonId: a.id, title: a.name, quantity: a.quantity, unitPrice: a.price, durationMinutes: a.durationMinutes })),
                    ...feeLine,
                  ]
                : undefined,
              // Keyed by the checkout, not the order: two clicks can each create an order before either is saved.
              idempotencyKey: `order-bk-${data.idempotencyKey || result.order.id}`,
            });
            serviceBooking = created.booking;
            if (created.alreadyExists && created.booking.orderId !== result.order.id) {
              await prisma.customerOrder.update({
                where: { id: result.order.id },
                data: { status: "CANCELLED", deliveryStatus: "Duplicate submission" },
              });
              const original = await prisma.customerOrder.findFirst({ where: { id: created.booking.orderId, companyId: result.order.companyId } });
              return response({
                success: true,
                message: "Existing service order returned.",
                data: {
                  order: original ? publicOrder(original) : null,
                  pricing: result.pricing,
                  trackingNumber: original?.trackingNumber,
                  payment: null,
                  appointment,
                  ...publicBooking(created.booking),
                  orderType: "SERVICE",
                  alreadyExists: true,
                },
              });
            }
          } catch (error) {
            // Nothing was charged. Close the order so it does not look like a sale.
            await prisma.customerOrder.update({
              where: { id: result.order.id },
              data: { status: "CANCELLED", deliveryStatus: "Slot not available" },
            });
            throw error;
          }
        }
        if (result.alreadyExists) {
          return response({
            success: true,
            message: "Existing service order returned.",
            data: {
              order: publicOrder(result.order),
              pricing: result.pricing,
              trackingNumber: result.trackingNumber,
              payment: null,
              appointment,
              ...publicBooking(serviceBooking),
              orderType: "SERVICE",
              alreadyExists: true,
            },
          });
        }
      }

      /**
       * --------------------------------------------------
       * PAYMENT (with double M-Pesa STK guard for POS)
       * --------------------------------------------------
       */
      let payment: any;
      if (posMpesa) {
        payment = await settlePosMpesaPayment(result.order, posMpesa);
      } else {
        try {
          payment = await processOrderPayment({
            order: result.order,
            companyId: data.companyId,
            paymentOption: data.paymentOption,
            email: data.email,
            phone: data.phone,
            mpesaPhone: data.mpesaPhone,
            paymentData: data.paymentData,
          });
        } catch (error: any) {
          if (!isOnlineBooking || !serviceBooking) throw error;
          // The gateway refused to start, so free the slot at once instead of holding it for nothing.
          console.error("[SERVICE_ORDER_PAYMENT]", error?.message || error);
          await transitionServiceBookingStatus({
            bookingId: serviceBooking.id,
            companyId: serviceBooking.companyId,
            toStatus: "EXPIRED",
            actorId: "SYSTEM",
            actorRole: "SYSTEM",
            reason: "Payment could not be started",
          }).catch(() => {});
          await prisma.customerOrder.update({
            where: { id: result.order.id },
            data: { status: "CANCELLED", deliveryStatus: "Payment could not be started" },
          });
          return response(
            { success: false, error: "We could not start the payment, so nothing was booked or charged. Please try again or choose another payment method." },
            502
          );
        }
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
      let serviceJobCard: any = null;
      let bookingWarning: string | null = null;
      // Money counts once it is confirmed, not when a payment has merely been started.
      const paidOrder = isPos
        ? await prisma.customerOrder.findUnique({ where: { id: result.order.id }, select: { paymentStatus: true } })
        : null;
      const isPaid = paidOrder?.paymentStatus === "COMPLETED";
      if (settleJobCardId && !isPaid) {
        bookingWarning = "Payment is not confirmed yet, so the job stays open.";
      } else if (existingJobCardToSettle && !result.alreadyExists && data.companyId) {
        // Settlement Mode: link CustomerOrder & Invoice to existing ServiceJobCard, do NOT spawn duplicate ServiceBooking
        try {
          serviceJobCard = await withJobBooking(existingJobCardToSettle, { id: data.operatorId || "POS", role: "STAFF" }, async (tx, changes) => {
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
                data: { paymentStatus: "COMPLETED", depositPaid: true, amountPaid: Number(result.order.totalFinalPrice || 0), orderId: result.order.id },
              });
            }

            const existingAudit = Array.isArray(existingJobCardToSettle.auditHistory)
              ? existingJobCardToSettle.auditHistory
              : [];
            await moveBookingWithJob(tx, changes, existingJobCardToSettle, "COMPLETED", { id: data.operatorId || "POS", role: "STAFF" });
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
              amountPaid: Number(result.order.totalFinalPrice || 0),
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
      }
      const replacedOrderId = existingBookingToSettle?.orderId || existingJobCardToSettle?.booking?.orderId || null;
      if (settleJobCardId && isPaid && replacedOrderId && replacedOrderId !== result.order.id) {
        // The order from the online booking was never paid. Left open, it would look like money still owed.
        const original = await prisma.customerOrder.findFirst({
          where: { id: replacedOrderId, companyId: data.companyId },
          select: { id: true, paymentStatus: true },
        });
        if (original && !["COMPLETED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(String(original.paymentStatus))) {
          await prisma.customerOrder.update({
            where: { id: original.id },
            data: { status: "CANCELLED", deliveryStatus: "Settled at the counter" },
          });
        }
      }
      if (!settleJobCardId && isPos && !result.alreadyExists && data.companyId && firstItem) {
        try {
          const store = await prisma.company.findUnique({ where: { id: data.companyId }, select: { serviceBookingPolicies: true } });
          const now = businessNow(normalizeBookingPolicies(store?.serviceBookingPolicies));
          const bookingDate = firstItem.date || appointment.date || now.date;
          // A walk-in starts now. Filing every one at 09:00 made them clash with each other.
          const startTime = toStartTime(firstItem.timeSlot || appointment.timeSlot) || now.time;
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
            totalIsFinal: true,
            depositPaid: isPaid,
            actorId: staffUser?.id || data.operatorId || "POS",
            actorRole: "STAFF",
            channel: "POS",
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
              const jobNum = generateJobNumber(incoming.vertical);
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
            order: isPos ? result.order : publicOrder(result.order),
            pricing: result.pricing,
            trackingNumber: result.trackingNumber,
            payment,
            appointment,
            ...(isPos ? { serviceBooking } : publicBooking(serviceBooking)),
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
      if (error instanceof SlotConflictError) {
        return response({ success: false, error: error.message.replace(/^Slot conflict: /, "") }, 409);
      }
      if (error instanceof BookingInputError) {
        return response({ success: false, error: error.message }, error.statusCode);
      }
      if (error instanceof PricingError) {
        const status = Number((error as any).statusCode || (error as any).status) || 400;
        return response({ success: false, error: error.message }, status);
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
