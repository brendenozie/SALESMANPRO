import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { withDistributedLock } from "@/lib/idempotency";
import { resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { initializePaystackTransaction } from "@/lib/payments/paystack";
import { initiateStkPush } from "@/lib/payments/mpesa";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { sendTravelBookingNotification } from "@/lib/travel/travelNotifications";
import { calculateTravelBookingPrice } from "@/lib/travel/travelPricing";
import { z } from "zod";
import crypto from "crypto";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

const travelBookingSchema = z.object({
  tourPackageId: z.string().min(1, "tourPackageId is required"),
  departureId: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  adultsCount: z.number().int().min(1, "At least 1 adult traveler is required"),
  childrenCount: z.number().int().min(0).default(0),
  travelers: z
    .array(
      z.object({
        fullName: z.string().min(1),
        type: z.enum(["ADULT", "CHILD"]).default("ADULT"),
        email: z.string().optional().nullable(),
        phone: z.string().optional().nullable(),
        dietaryOrAccessibility: z.string().optional().nullable(),
      }),
    )
    .optional(),
  contactName: z.string().min(1, "Contact name is required"),
  contactEmail: z.string().email("Valid contact email is required"),
  contactPhone: z.string().min(5, "Contact phone is required"),
  specialRequests: z.string().optional().nullable(),
  paymentOption: z.enum(["FULL", "DEPOSIT", "PAY_LATER"]).default("FULL"),
  paymentMethod: z
    .enum(["PAYSTACK", "MPESA", "PAY_LATER", "REQUEST_TO_BOOK"])
    .default("PAYSTACK"),
  callbackUrl: z.string().optional().nullable(),
});

// POST /api/site/[slug]/travel/bookings
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = travelBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.errors[0]?.message || "Validation failed", errors: parsed.error.errors },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Travel store not found" }, { status: 404 });
    }

    const session = await getServerSession(authOptions).catch(() => null);
    const sessionUserId = (session?.user as any)?.id || null;

    const pkg = await prisma.tourPackage.findFirst({
      where: {
        id: data.tourPackageId,
        companyId: company.id,
        status: { in: ["ACTIVE", "FEATURED"] },
      },
      include: { destinations: { select: { id: true }, take: 1 } },
    });

    if (!pkg) {
      return NextResponse.json(
        { success: false, message: "Tour package not found or not available for booking" },
        { status: 404 },
      );
    }

    const totalTravelers = data.adultsCount + data.childrenCount;
    if (pkg.minParticipants && totalTravelers < pkg.minParticipants) {
      return NextResponse.json(
        { success: false, message: `Minimum ${pkg.minParticipants} travelers required for this tour` },
        { status: 400 },
      );
    }
    if (pkg.maxParticipants && totalTravelers > pkg.maxParticipants) {
      return NextResponse.json(
        { success: false, message: `Maximum ${pkg.maxParticipants} travelers allowed per booking` },
        { status: 400 },
      );
    }

    let departure: any = null;
    if (data.departureId) {
      departure = await prisma.tourDeparture.findFirst({
        where: {
          id: data.departureId,
          tourPackageId: pkg.id,
          companyId: company.id,
        },
      });
      if (!departure) {
        return NextResponse.json({ success: false, message: "Selected departure not found" }, { status: 404 });
      }
      if (departure.status !== "OPEN") {
        return NextResponse.json(
          { success: false, message: `Selected departure is ${departure.status}` },
          { status: 400 },
        );
      }
      if (departure.cutoffDate && new Date() > new Date(departure.cutoffDate)) {
        return NextResponse.json(
          { success: false, message: "Booking cut-off date for this departure has passed" },
          { status: 400 },
        );
      }
      if (departure.bookedSeats + totalTravelers > departure.totalCapacity) {
        return NextResponse.json(
          {
            success: false,
            message: `Only ${Math.max(0, departure.totalCapacity - departure.bookedSeats)} seats remaining for this departure`,
          },
          { status: 409 },
        );
      }
    }

    const startDate = departure?.departureDate
      ? new Date(departure.departureDate)
      : data.startDate
        ? new Date(data.startDate)
        : new Date();
    const endDate = departure?.returnDate
      ? new Date(departure.returnDate)
      : data.endDate
        ? new Date(data.endDate)
        : new Date(startDate.getTime() + (pkg.durationDays || 1) * 86400000);

    // Authoritative server-side pricing (departure override -> seasonal rule -> base price + group discount)
    const pricing = calculateTravelBookingPrice({
      baseAdultPrice: pkg.price,
      baseChildPrice: pkg.childPrice,
      departurePriceOverride: departure?.priceOverride,
      seasonalPricing: (pkg as any).seasonalPricing,
      groupDiscounts: (pkg as any).groupDiscounts,
      supplierCostPerTraveler: (pkg as any).supplierCost,
      adultsCount: data.adultsCount,
      childrenCount: data.childrenCount,
      travelDate: startDate,
    });
    const adultUnitPrice = pricing.adultUnitPrice;
    const totalPrice = pricing.totalPrice;

    const depositPct = pkg.depositPercent ?? 0;
    let amountDueNow = totalPrice;
    if (data.paymentOption === "PAY_LATER" || data.paymentMethod === "REQUEST_TO_BOOK" || data.paymentMethod === "PAY_LATER") {
      amountDueNow = 0;
    } else if (data.paymentOption === "DEPOSIT" && depositPct > 0 && depositPct < 100) {
      amountDueNow = Number(((totalPrice * depositPct) / 100).toFixed(2));
    }

    const bookingRef = `TRV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const lockKey = `travel:booking:${company.id}:${data.departureId || pkg.id}`;

    const booking = await withDistributedLock(
      lockKey,
      async () => {
        return prisma.$transaction(async (tx) => {
          if (departure) {
            const seatUpdate = await tx.tourDeparture.updateMany({
              where: {
                id: departure.id,
                status: "OPEN",
                bookedSeats: { lte: departure.totalCapacity - totalTravelers },
              },
              data: {
                bookedSeats: { increment: totalTravelers },
              },
            });

            if (seatUpdate.count === 0) {
              throw new Error("Insufficient seats remaining for this departure");
            }

            if (departure.bookedSeats + totalTravelers >= departure.totalCapacity) {
              await tx.tourDeparture.update({
                where: { id: departure.id },
                data: { status: "FULL" },
              });
            }
          }

          return tx.booking.create({
            data: {
              companyId: company.id,
              bookingRef,
              title: pkg.name,
              description: `${data.adultsCount} Adult(s), ${data.childrenCount} Child(ren)`,
              bookingType: "TOUR_PACKAGE_BOOKING",
              tourPackageId: pkg.id,
              departureId: departure?.id || null,
              destinationId: pkg.destinations?.[0]?.id || null,
              startDate,
              endDate,
              price: adultUnitPrice,
              totalPrice,
              discountAmount: pricing.discountAmount,
              supplierCost: pricing.supplierCost,
              status: "PENDING",
              adultsCount: data.adultsCount,
              childrenCount: data.childrenCount,
              travelers: data.travelers || [
                { fullName: data.contactName, type: "ADULT", email: data.contactEmail, phone: data.contactPhone },
              ],
              contactName: data.contactName,
              contactEmail: data.contactEmail,
              contactPhone: data.contactPhone,
              specialRequests: data.specialRequests || null,
              paymentStatus: "UNPAID",
              amountPaid: 0,
              balanceDue: totalPrice,
              depositAmount: amountDueNow,
              currency: pkg.currency || "KES",
              paymentMethod: data.paymentMethod,
              paymentReference: bookingRef,
              ...(sessionUserId && { consumerId: sessionUserId }),
              auditLog: [
                {
                  timestamp: new Date().toISOString(),
                  actorId: sessionUserId || "guest",
                  actorName: data.contactName,
                  action: "CUSTOMER_BOOKING_CREATED",
                  toStatus: "PENDING",
                  note: `Method: ${data.paymentMethod}, Option: ${data.paymentOption}, Due Now: ${amountDueNow}`,
                },
              ],
            },
          });
        });
      },
      { ttlMs: 15000 },
    );

    // Payment initiation if amountDueNow > 0
    let paymentResult: any = null;
    if (amountDueNow > 0 && data.paymentMethod === "PAYSTACK") {
      const resolved = await resolvePaymentConfiguration({
        purpose: "ORDER",
        provider: "PAYSTACK",
        storeId: company.id,
      });
      const origin = new URL(request.url).origin;
      const callbackUrl =
        data.callbackUrl ||
        `${origin}/site/${slug}/travel/checkout?bookingId=${booking.id}&reference=${bookingRef}`;

      paymentResult = await initializePaystackTransaction({
        email: data.contactEmail,
        amount: amountDueNow,
        currency: pkg.currency || "KES",
        reference: bookingRef,
        callbackUrl,
        metadata: {
          purpose: "TRAVEL_BOOKING",
          bookingId: booking.id,
          bookingRef,
          companyId: company.id,
          tourPackageId: pkg.id,
        },
        credentials: resolved.credentials as any,
      });
    } else if (amountDueNow > 0 && data.paymentMethod === "MPESA") {
      const normalized = normalizePhoneNumber(data.contactPhone);
      if (!normalized) {
        return NextResponse.json(
          {
            success: false,
            message: "Valid Kenyan M-Pesa phone number (e.g., 2547XXXXXXXX) is required",
            bookingId: booking.id,
          },
          { status: 400 },
        );
      }
      const resolved = await resolvePaymentConfiguration({
        purpose: "ORDER",
        provider: "MPESA",
        storeId: company.id,
      });
      paymentResult = await initiateStkPush({
        phoneNumber: normalized,
        amount: Math.ceil(amountDueNow),
        accountReference: bookingRef,
        transactionDesc: `Tour: ${pkg.name.slice(0, 20)}`,
        credentials: resolved.credentials as any,
      });
    }

    if (amountDueNow === 0) {
      sendTravelBookingNotification({
        companyId: company.id,
        event: "BOOKING_REQUESTED",
        booking,
      }).catch(() => {});
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          booking,
          payment: paymentResult,
          amountDueNow,
          totalPrice,
          currency: pkg.currency || "KES",
        },
        message:
          amountDueNow === 0
            ? "Reservation request submitted successfully"
            : "Booking created; proceed to payment",
      },
      { status: 201 },
    );
  } catch (error: any) {
    console.error("Error creating travel booking:", error);
    const status = error.message?.includes("Insufficient seats") ? 409 : 500;
    return NextResponse.json(
      { success: false, message: "Failed to create booking" },
      { status },
    );
  }
}
