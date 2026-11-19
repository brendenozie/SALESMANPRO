import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
/**
 * POST /api/site/[slug]/automotive/rental-booking
 * Books a rental vehicle with date-range conflict detection.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await findCompanyCached(slug, "lean");
    if (!company) {
      return NextResponse.json({ success: false, message: "Rental company not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const {
      vehicleId,
      customerName,
      customerPhone,
      customerEmail,
      pickupDate,
      returnDate,
      pickupLocation,
      driverLicenseNo,
      notes,
    } = body;

    if (!vehicleId || !isValidObjectId(vehicleId) || !customerName || !customerPhone || !pickupDate || !returnDate) {
      return NextResponse.json(
        { success: false, message: "vehicleId, customerName, customerPhone, pickupDate, and returnDate are required" },
        { status: 400 }
      );
    }

    const start = new Date(pickupDate);
    const end = new Date(returnDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      return NextResponse.json(
        { success: false, message: "returnDate must be after pickupDate" },
        { status: 400 }
      );
    }

    const vehicle = await prisma.marketplaceListings.findFirst({
      where: { id: vehicleId, companyId: company.id },
      select: { id: true, name: true, finalPrice: true, sellingPrice: true, hourlyRate: true },
    });
    if (!vehicle) {
      return NextResponse.json({ success: false, message: "Rental vehicle not found" }, { status: 404 });
    }

    // Check existing non-cancelled bookings for overlapping date ranges on this vehicle
    const existingBookings = await prisma.serviceBooking.findMany({
      take: 500,
      where: {
        companyId: company.id,
        marketplaceListingId: vehicle.id,
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
      },
      select: { id: true, propertyDetails: true },
    });

    const hasConflict = existingBookings.some((b: any) => {
      const details = b.propertyDetails as any;
      if (!details?.rentalStart || !details?.rentalEnd) return false;
      const bStart = new Date(details.rentalStart);
      const bEnd = new Date(details.rentalEnd);
      return start < bEnd && end > bStart;
    });

    if (hasConflict) {
      return NextResponse.json(
        { success: false, message: "This vehicle is already booked for the selected dates." },
        { status: 409 }
      );
    }

    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const dailyRate = Number(vehicle.finalPrice ?? vehicle.sellingPrice ?? 0);
    const totalAmount = dailyRate * days;
    const refCode = `RNT-${Date.now().toString().slice(-6)}`;

    const booking = await prisma.serviceBooking.create({
      data: {
        companyId: company.id,
        marketplaceListingId: vehicle.id,
        customerName,
        customerPhone,
        customerEmail: customerEmail || null,
        vertical: "GENERAL_SERVICE",
        bookingDate: start,
        startTime: "09:00",
        endTime: "17:00",
        durationMinutes: days * 24 * 60,
        basePrice: dailyRate,
        totalAmount,
        status: "CONFIRMED",
        bookingReference: refCode,
        serviceAddress: pickupLocation || null,
        notes: `[VEHICLE RENTAL ${refCode}] ${vehicle.name} (${days} days). License: ${driverLicenseNo || "Pending"}. ${notes || ""}`.trim(),
        propertyDetails: {
          bookingType: "VEHICLE_RENTAL",
          rentalStart: start.toISOString(),
          rentalEnd: end.toISOString(),
          days,
          driverLicenseNo: driverLicenseNo || null,
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Rental booking confirmed",
        data: {
          bookingId: booking.id,
          bookingReference: refCode,
          vehicleName: vehicle.name,
          days,
          totalAmount,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Error creating rental booking:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to book rental" },
      { status: 500 }
    );
  }
}
