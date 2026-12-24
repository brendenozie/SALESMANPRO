import { NextRequest } from "next/server";
import { z } from "zod";
import { randomInt } from "crypto";
import { getServerSession } from "next-auth/next";
import prisma from "@/server/db/prismadb";
import { authOptions } from "@/lib/auth";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { retryOnConflict } from "@/lib/retryOnConflict";
import { findLeadCompany, resolveLeadListing } from "@/lib/properties/leads";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { isVehicleRental, vehiclePrice } from "@/lib/automotive/vehicleStatus";
import { queueUpdate, sendCustomerUpdates } from "@/lib/services/bookingNotifier";
import { NotificationService } from "@/lib/notifications/notificationService";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const schema = z.object({
  vehicleId: z.string().trim().min(1).max(60),
  customerName: z.string().trim().min(1, "Enter your name").max(150),
  customerPhone: z.string().trim().min(7, "Enter your phone number").max(40),
  customerEmail: z.string().trim().toLowerCase().email("Enter a valid email address").max(254).optional().or(z.literal("")).nullable(),
  pickupDate: day,
  returnDate: day,
  pickupLocation: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  website: z.string().max(500).optional().nullable(),
});
const ENDED = ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED", "COMPLETED"] as const;
class DatesTaken extends Error {}

/** POST /api/site/[slug]/automotive/rental-booking: asks to rent a vehicle for some days. Staff confirm it under Appointments. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`vehicle-rental:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) return formatResponse(false, null, "Too many requests. Try again in a minute", 429);
  try {
    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    if (body.website) return formatResponse(true, null, "Rental requested", 201);
    const start = new Date(`${body.pickupDate}T00:00:00.000Z`);
    const end = new Date(`${body.returnDate}T00:00:00.000Z`);
    const days = Math.round((+end - +start) / 86_400_000);
    if (!(days >= 1)) return formatResponse(false, null, "The return date must be after the pick-up date", 400);
    if (days > 365) return formatResponse(false, null, "Contact us to rent for more than a year", 400);
    if (+start < Date.now() - 86_400_000) return formatResponse(false, null, "Choose a pick-up date in the future", 400);

    const company = await findLeadCompany((await params).slug);
    if (!company || !isVehicleBusiness(company)) return formatResponse(false, null, "Dealership not found", 404);
    const { listing, problem } = await resolveLeadListing(company, body.vehicleId, "BUY");
    if (problem) return formatResponse(false, null, problem.message, problem.status);
    if (!listing || !isVehicleRental(listing)) return formatResponse(false, null, "This vehicle is not for rent", 404);

    const session = await getServerSession(authOptions).catch(() => null);
    const userId = (session?.user as any)?.id as string | undefined;
    const consumer = userId ? await prisma.consumer.findFirst({ where: { companyId: company.id, userId }, select: { id: true } }) : null;
    const rate = vehiclePrice(listing);
    const booking = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      // Written first so that two requests for the same vehicle conflict, and the second sees the first.
      await tx.marketplaceListings.update({ where: { id: listing.id }, data: { updatedAt: new Date() } });
      const others = await tx.serviceBooking.findMany({ where: { companyId: company.id, marketplaceListingId: listing.id, status: { notIn: [...ENDED] } }, select: { propertyDetails: true }, take: 1000 });
      const clash = others.some(({ propertyDetails }) => {
        const rental = propertyDetails as { rentalStart?: string; rentalEnd?: string } | null;
        return rental?.rentalStart && rental?.rentalEnd && start < new Date(rental.rentalEnd) && end > new Date(rental.rentalStart);
      });
      if (clash) throw new DatesTaken();
      const base = {
        companyId: company.id, customerName: body.customerName, customerPhone: body.customerPhone,
        bookingReference: `RNT-${randomInt(10_000_000, 100_000_000)}`, bookingDate: start, startTime: "09:00",
      };
      return tx.serviceBooking.create({
        data: {
          ...base, marketplaceListingId: listing.id, consumerId: consumer?.id || null, customerEmail: body.customerEmail || null, vertical: "GENERAL_SERVICE",
          endTime: "09:00", durationMinutes: days * 1440, basePrice: rate, totalAmount: rate * days, status: "PENDING_APPROVAL", channel: "WEBSITE" as any,
          serviceAddress: body.pickupLocation || null, customerInstructions: body.notes || null,
          notes: `Vehicle rental: ${listing.name}, ${days} ${days === 1 ? "day" : "days"}, ${body.pickupDate} to ${body.returnDate}`,
          propertyDetails: { bookingType: "VEHICLE_RENTAL", rentalStart: start.toISOString(), rentalEnd: end.toISOString(), days },
          ...queueUpdate({ ...base, marketplaceListing: { name: listing.name } }, "RECEIVED", company.name),
        },
      });
    }, { timeout: 20_000 }));

    void sendCustomerUpdates(booking.id).catch((e) => console.warn("[RENTAL_UPDATE]", e?.message));
    void NotificationService.publishEvent({
      companyId: company.id, eventType: "BOOKING_CREATED", scope: "STORE", severity: "INFO", title: `Rental request from ${body.customerName}`,
      message: `${listing.name}, ${body.pickupDate} to ${body.returnDate}`, resourceType: "order", resourceId: booking.id, actionUrl: `/admin/${company.slug || company.id}/appointments`,
      recipientPolicy: { type: "COMPANY_ADMINS" }, idempotencyKey: `rental:${booking.id}:new`,
    } as any).catch(() => {});
    return formatResponse(true, { reference: booking.bookingReference, status: booking.status, vehicleName: listing.name, days, totalAmount: booking.totalAmount }, "Rental requested", 201);
  } catch (error) {
    if (error instanceof DatesTaken) return formatResponse(false, null, "This vehicle is already booked for some of those days", 409);
    console.error("[VEHICLE_RENTAL]", error);
    return formatResponse(false, null, "We could not send your request. Please try again", 500);
  }
}
