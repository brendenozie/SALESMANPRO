import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { recordPromoCodeRedemption, validateAndPricePromoCode } from "@/lib/digital-products/offers-service";
import { acquireLock, releaseLock } from "@/lib/lock/distributed-lock";
import { createTravelBooking, TravelError } from "@/lib/travel/bookings";
import { dayOf, money, partyText } from "@/lib/travel/bookingRules";
import { failed, findStore, limited, refuse, returnUrl } from "@/lib/travel/customerAccess";
import { onlineMethods, startTravelPayment } from "@/lib/travel/payments";
import { BOOKING_FOR_CUSTOMER, LIVE_PACKAGE, presentBooking } from "@/lib/travel/publicTravel";
import { calculateTravelBookingPrice } from "@/lib/travel/travelPricing";
import { travelToken } from "@/lib/travel/travelNotifications";

const DAY = 86_400_000;
const schema = z.object({
  tourPackageId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Choose a package"),
  departureId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional().nullable(),
  startDate: z.string().max(40).optional().nullable(),
  adultsCount: z.number().int().min(1, "At least one adult must travel").max(500),
  childrenCount: z.number().int().min(0).max(500).default(0),
  travelers: z
    .array(
      z.object({
        fullName: z.string().trim().min(1).max(150),
        type: z.enum(["ADULT", "CHILD"]).default("ADULT"),
        email: z.string().max(254).optional().nullable(),
        phone: z.string().max(40).optional().nullable(),
        dietaryOrAccessibility: z.string().max(500).optional().nullable(),
      }),
    )
    .max(500)
    .optional(),
  contactName: z.string().trim().min(1, "Enter your name").max(150),
  contactEmail: z.string().trim().email("Enter a valid email address").max(254),
  contactPhone: z.string().trim().min(7, "Enter a phone number").max(40),
  specialRequests: z.string().max(3000).optional().nullable(),
  promoCode: z.string().trim().max(60).optional().nullable(),
  paymentOption: z.enum(["FULL", "DEPOSIT", "PAY_LATER"]).default("PAY_LATER"),
  paymentMethod: z.enum(["PAYSTACK", "MPESA", "PAY_LATER", "REQUEST_TO_BOOK"]).default("PAY_LATER"),
  /** Made once per form, so a double click or a retry books once. */
  requestId: z.string().max(64).optional().nullable(),
  /** Price only, nothing is booked. */
  quote: z.boolean().optional(),
});

// POST /api/site/[slug]/travel/bookings
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  let lock: Awaited<ReturnType<typeof acquireLock>> = null;
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.errors[0]?.message || "Please check the form");
    const data = parsed.data;
    const store = await findStore((await params).slug);
    if (!store) return refuse("Travel store not found", 404);

    const pkg = await prisma.tourPackage.findFirst({
      where: { id: data.tourPackageId, companyId: store.id, ...LIVE_PACKAGE },
      include: {
        destinations: { select: { id: true }, take: 1 },
        departures: { where: { departureDate: { gt: new Date() }, status: { in: ["OPEN", "FULL"] } }, select: { id: true, departureDate: true, returnDate: true, priceOverride: true } },
      },
    });
    if (!pkg) return refuse("This package is not available for booking", 404);

    const people = data.adultsCount + data.childrenCount;
    if (pkg.minParticipants && people < pkg.minParticipants) return refuse(`This trip needs at least ${pkg.minParticipants} travellers`);
    if (pkg.maxParticipants && people > pkg.maxParticipants) return refuse(`This trip takes at most ${pkg.maxParticipants} travellers per booking`);
    if ((data.travelers?.length || 0) > people) return refuse("There are more names than travellers");

    const departure = data.departureId ? pkg.departures.find((d) => d.id === data.departureId) : null;
    if (data.departureId && !departure) return refuse("That departure is no longer available", 409);
    if (!departure && pkg.departures.length > 0) return refuse("Choose one of the departure dates");
    let startDate = departure?.departureDate;
    if (!startDate) {
      const day = String(data.startDate || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) return refuse("Choose a travel date");
      startDate = new Date(day);
      if (day <= dayOf(new Date())) return refuse("Choose a travel date after today");
      if (startDate.getTime() > Date.now() + 730 * DAY) return refuse("Choose a travel date within the next two years");
    }
    const endDate = departure?.returnDate || new Date(startDate.getTime() + Math.max(0, (pkg.durationDays || 1) - 1) * DAY);

    const price = calculateTravelBookingPrice({
      baseAdultPrice: pkg.price, baseChildPrice: pkg.childPrice, departurePriceOverride: departure?.priceOverride, seasonalPricing: pkg.seasonalPricing,
      groupDiscounts: pkg.groupDiscounts, supplierCostPerTraveler: pkg.supplierCost, adultsCount: data.adultsCount, childrenCount: data.childrenCount, travelDate: startDate,
    });
    const session = await getServerSession(authOptions).catch(() => null);
    const userId = (session?.user as any)?.id as string | undefined;
    let total = price.totalPrice;
    let promo: any = null;
    if (data.promoCode) {
      promo = await validateAndPricePromoCode({
        companyId: store.id, code: data.promoCode, subtotal: total, customerEmail: data.contactEmail, customerUserId: userId, targetType: "TRAVEL", targetId: pkg.id,
      });
      if (!promo.valid) return refuse(promo.message);
      total = promo.finalAmount;
    }
    const currency = pkg.currency || store.currency || "KES";
    const deposit = pkg.depositPercent && pkg.depositPercent > 0 && pkg.depositPercent < 100 ? money((total * pkg.depositPercent) / 100) : 0;
    if (data.quote) {
      return NextResponse.json({ success: true, data: { currency, subtotal: price.subtotal, groupDiscount: price.discountAmount, promoDiscount: promo?.discountAmount || 0, total, deposit, methods: await onlineMethods(store.id) } });
    }

    // The store checks a request before any money moves, whatever the browser asked for.
    const online = pkg.bookingMode !== "REQUEST_TO_BOOK" && data.paymentOption !== "PAY_LATER" && (data.paymentMethod === "PAYSTACK" || data.paymentMethod === "MPESA") && total > 0;

    const requestId = data.requestId?.replace(/[^\w-]/g, "") || null;
    if (requestId) {
      lock = await acquireLock(`travel-book:${store.id}:${requestId}`, 60);
      if (!lock) return refuse("Your booking is already being processed. Please wait a moment.", 409);
    }
    let booking = requestId ? await prisma.booking.findFirst({ where: { companyId: store.id, tourPackageId: pkg.id, paymentRefs: { has: `req:${requestId}` } } }) : null;
    if (!booking) {
      const consumer = userId ? await customerRecord(userId, store.id) : null;
      booking = await createTravelBooking({
        companyId: store.id, source: "WEBSITE", actor: { id: userId || "guest", name: data.contactName },
        title: pkg.name, description: partyText(data.adultsCount, data.childrenCount), tourPackageId: pkg.id, departureId: departure?.id, destinationId: pkg.destinations[0]?.id,
        consumerId: consumer, startDate, endDate, adultsCount: data.adultsCount, childrenCount: data.childrenCount,
        travelers: data.travelers?.length ? data.travelers : [{ fullName: data.contactName, type: "ADULT", email: data.contactEmail, phone: data.contactPhone }],
        contactName: data.contactName, contactEmail: data.contactEmail, contactPhone: data.contactPhone, specialRequests: data.specialRequests,
        currency, unitPrice: price.adultUnitPrice, totalPrice: total, discountAmount: price.discountAmount + (promo?.discountAmount || 0), supplierCost: price.supplierCost, depositAmount: deposit,
        awaitingPayment: online, requestId,
        also: promo
          ? async (tx, bookingId) => {
              const latest = await tx.promotionDiscount.findUnique({ where: { id: promo.promoId }, select: { redemptionCount: true, maxRedemptions: true } });
              if (latest?.maxRedemptions && latest.redemptionCount >= latest.maxRedemptions) throw new TravelError("This offer has just run out.", 409);
              await recordPromoCodeRedemption({ promoId: promo.promoId, customerEmail: data.contactEmail, customerUserId: userId, orderId: bookingId, targetType: "TRAVEL", targetId: pkg.id }, tx);
            }
          : undefined,
      });
    }

    let payment: Awaited<ReturnType<typeof startTravelPayment>> | null = null;
    let paymentProblem: string | null = null;
    if (online && booking.status === "PENDING") {
      const back = `/travel/checkout?token=${encodeURIComponent(travelToken(store.id, booking))}`;
      payment = await startTravelPayment({
        companyId: store.id, bookingId: booking.id, method: data.paymentMethod as "PAYSTACK" | "MPESA", option: data.paymentOption === "DEPOSIT" ? "DEPOSIT" : "BALANCE",
        phone: data.contactPhone, returnUrl: returnUrl(request, store, back),
      }).catch((err) => {
        // The seats are kept for a while, so the customer can try again or pay another way.
        if (!(err instanceof TravelError)) throw err;
        paymentProblem = err.message;
        return null;
      });
    }
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: BOOKING_FOR_CUSTOMER });
    return NextResponse.json(
      { success: true, data: { booking: presentBooking(store.id, saved), payment, paymentProblem }, message: payment ? "Booking created. Please complete the payment." : paymentProblem || "Your booking request has been sent." },
      { status: 201 },
    );
  } catch (error) {
    return failed(error, "[TRAVEL_BOOKING]");
  } finally {
    if (lock) await releaseLock(lock);
  }
}

/** The person's customer record, made on their first booking. An account has one, whichever store made it. */
async function customerRecord(userId: string, companyId: string): Promise<string | null> {
  const known = await prisma.consumer.findFirst({ where: { userId }, select: { id: true } });
  if (known) return known.id;
  // A session can outlive its account; the booking then goes ahead as a guest's.
  if (!(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) return null;
  return prisma.consumer.create({ data: { userId, companyId }, select: { id: true } }).then((c) => c.id, () => null);
}
