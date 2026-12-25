import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getServerSession } from "next-auth/next";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { NotificationService } from "@/lib/notifications/notificationService";
import { runBalanceTransaction } from "@/lib/payments/ledgerService";
import { afterwards } from "@/lib/properties/leads";
import { propertyBase, propertyPageUrl } from "@/lib/properties/links";
import { dispatchPropertyNotification } from "@/lib/properties/notifications";
import { isPropertyOpen, isPropertyVisible, isShortStay } from "@/lib/properties/propertyStatus";
import { heldStays, overlaps } from "@/lib/properties/stays";
import { PropertyError } from "@/lib/properties/units";
import { computeStayPricing, resolvePropertyVariant } from "@/lib/properties/variantBooking";

const text = (max: number) => z.string().trim().max(max).optional().nullable();
const schema = z.object({
  checkIn: z.string().max(40), checkOut: z.string().max(40), guests: z.coerce.number().int().min(1).max(50).default(1),
  guestName: text(120), guestEmail: text(200), guestPhone: text(40), notes: text(2000), variant: text(80), variantKey: text(80), variantType: text(80),
}).passthrough();
const refuse = (error: string, status = 400) => NextResponse.json({ success: false, error, message: error }, { status });

/** Holds the nights of a short stay for half an hour, until it is paid. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> | { id: string } }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return refuse("Too many requests", 429);
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) return refuse("Invalid ID format");
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return refuse("Choose your check-in and check-out dates");
    const body = parsed.data;
    const start = new Date(body.checkIn);
    const end = new Date(body.checkOut);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return refuse("Invalid date format for checkIn or checkOut");
    if (start >= end) return refuse("Check-out must be after check-in");
    if (body.checkIn.slice(0, 10) < new Date().toISOString().slice(0, 10)) return refuse("The check-in date cannot be in the past");

    const listing = await prisma.marketplaceListings.findUnique({ where: { id } });
    if (!listing?.companyId || !isPropertyVisible(listing)) return refuse("Property not found", 404);
    if (!isPropertyOpen(listing)) return refuse("This property is not available for bookings", 409);
    if (!isShortStay(listing)) return refuse("This property is not let by the night. Send an inquiry or apply for it instead", 409);
    const { variant, error } = resolvePropertyVariant(listing, body.variant || body.variantKey || body.variantType);
    if (error) return refuse(error);
    const rate = (variant && variant.price > 0 ? variant.price : null) ?? (listing.finalPrice || listing.sellingPrice || 0);
    if (!(rate > 0)) return refuse("The price of this property is on request. Please send an inquiry", 409);

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id as string | undefined;
    const name = body.guestName || session?.user?.name || "";
    const email = String(body.guestEmail || session?.user?.email || "").toLowerCase();
    if (!name) return refuse("Enter your name");
    if (!/^\S+@\S+\.\S+$/.test(email)) return refuse("Enter a valid email address");

    const companyId = listing.companyId;
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { id: true, slug: true, name: true, currency: true, category: true, variant: true, domain: true } });
    const currency = company.currency || "KES";
    const price = computeStayPricing(rate, start, end);
    const day = (d: Date) => d.toISOString().slice(0, 10);
    const details = {
      propertyId: listing.id, propertyName: listing.name,
      ...(variant ? { variantKey: variant.key, variantType: variant.type, variantCategory: variant.category } : {}),
      nights: price.nights, nightlyRate: rate, subtotal: price.subtotal, cleaningFee: price.cleaningFee, serviceFee: price.serviceFee, taxes: price.taxes,
      totalPrice: price.total, currency, guests: body.guests, guestName: name, guestEmail: email, guestPhone: body.guestPhone || "", guestNotes: body.notes || "",
      checkIn: day(start), checkOut: day(end),
    };

    const booking = await runBalanceTransaction(async (tx) => {
      // Two people booking at once both write here, so the database lets only one of them through.
      await tx.marketplaceListings.update({ where: { id: listing.id }, data: { updatedAt: new Date() } });
      if ((await heldStays(tx, companyId, listing.id, variant)).some((b) => overlaps(b, start, end))) throw new PropertyError("These dates are no longer available. Please choose others", 409);
      // Only someone signed in gets it on their account. An email typed by a guest proves nothing about whose it is.
      const consumer = userId ? (await tx.consumer.findUnique({ where: { userId } })) || (await tx.consumer.create({ data: { companyId, userId } })) : null;
      return tx.booking.create({
        data: {
          companyId, ...(consumer ? { consumerId: consumer.id } : {}), bookingRef: `STAY-${randomBytes(4).toString("hex").toUpperCase()}`,
          title: `Stay: ${listing.name}${variant ? ` (${variant.type})` : ""}`,
          description: `Property: ${listing.id}${variant ? ` | Variant: ${variant.type}` : ""} | Check-in: ${details.checkIn} | Check-out: ${details.checkOut}`,
          bookingType: "ACCOMMODATION_BOOKING", startDate: start, endDate: end, price: price.total, totalPrice: price.total, balanceDue: price.total, amountPaid: 0,
          currency, paymentStatus: "UNPAID", status: "PENDING", contactName: name, contactEmail: email, contactPhone: body.guestPhone || null, adultsCount: body.guests, notes: JSON.stringify(details),
        },
      });
    });

    const checkoutUrl = `/${propertyBase(company)}/checkout?bookingId=${booking.id}`;
    const total = `${currency} ${price.total.toLocaleString("en-US")}`;
    afterwards(dispatchPropertyNotification({
      companyId, recipientName: name, recipientEmail: email, recipientPhone: body.guestPhone, key: `stay-held:${booking.id}`, subject: `Your dates are held: ${listing.name}`,
      message: `Hello ${name}, we are holding ${listing.name} for you from ${details.checkIn} to ${details.checkOut} (${booking.bookingRef}). Pay ${total} within 30 minutes to confirm: ${propertyPageUrl(company, `checkout?bookingId=${booking.id}`)}\n\n${company.name}`,
    }));
    afterwards(NotificationService.publishEvent({
      eventType: "CUSTOMER_MESSAGE", severity: "INFO", scope: "STORE", companyId, title: `New stay request from ${name}`, message: `${listing.name}, ${details.checkIn} to ${details.checkOut}, ${total}. Waiting for payment.`,
      actionUrl: `/admin/${company.slug || company.id}`, resourceType: "message", resourceId: booking.id, recipientPolicy: { type: "COMPANY_ADMINS" }, channels: ["IN_APP", "EMAIL"], idempotencyKey: `stay:${booking.id}:new`,
    } as any));
    return NextResponse.json({
      success: true, message: "Your dates are held for 30 minutes. Pay to confirm your stay.",
      booking: { id: booking.id, bookingRef: booking.bookingRef, status: booking.status, startDate: booking.startDate, endDate: booking.endDate, totalPrice: booking.totalPrice, currency },
      pricing: details, checkoutUrl,
    }, { status: 201 });
  } catch (error) {
    if (error instanceof PropertyError) return refuse(error.message, error.status);
    console.error("[PROPERTY_BOOKING_ERROR]", error);
    return refuse("The booking could not be made. Please try again", 500);
  }
}
