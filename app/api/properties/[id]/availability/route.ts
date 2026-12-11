import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  bookingMatchesVariant,
  computeStayPricing,
  resolvePropertyVariant,
} from "@/lib/properties/variantBooking";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const resolvedParams = await params;
    const propertyId = resolvedParams?.id;
    if (!isValidObjectId(propertyId)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }

    if (!propertyId) {
      return NextResponse.json({ error: "Property ID is required" }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const checkInParam = searchParams.get("checkIn");
    const checkOutParam = searchParams.get("checkOut");
    const variantParam = searchParams.get("variant");

    // 1. Fetch property listing
    const listing = await prisma.marketplaceListings.findUnique({
      where: { id: propertyId },
      select: {
        id: true,
        name: true,
        isAvailable: true,
        status: true,
        sellingPrice: true,
        finalPrice: true,
        duration: true,
        companyId: true,
        bedrooms: true,
        studios: true,
      },
    });

    if (!listing) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    const { variant: selectedVariant, error: variantError } = resolvePropertyVariant(
      listing,
      variantParam
    );
    if (variantError) {
      return NextResponse.json({ error: variantError }, { status: 400 });
    }

    // 2. Fetch all active bookings for this property
    // We check both direct title/description reference or notes containing propertyId
    const holdExpirationThreshold = new Date(Date.now() - 30 * 60 * 1000); // 30 minutes hold

    const bookings = await prisma.booking.findMany({
      take: 500,
      where: {
        companyId: listing.companyId || undefined,
        bookingType: "ACCOMMODATION_BOOKING",
        OR: [
          { notes: { contains: propertyId } },
          { description: { contains: propertyId } },
        ],
        AND: [
          {
            OR: [
              { status: "CONFIRMED" },
              {
                status: "PENDING",
                createdAt: { gte: holdExpirationThreshold },
              },
            ],
          },
        ],
      },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
        notes: true,
      },
    });

    const relevantBookings = bookings.filter((b) =>
      bookingMatchesVariant(b, selectedVariant)
    );

    const bookedRanges = relevantBookings
      .filter((b) => b.startDate && b.endDate)
      .map((b) => ({
        id: b.id,
        start: b.startDate!.toISOString().split("T")[0],
        end: b.endDate!.toISOString().split("T")[0],
        status: b.status,
      }));

    // 3. Evaluate specific date range if requested
    let isAvailable = listing.isAvailable && listing.status === "ACTIVE";
    let pricing = null;
    const baseNightlyRate =
      (selectedVariant && selectedVariant.price > 0
        ? selectedVariant.price
        : null) ??
      (listing.finalPrice || listing.sellingPrice || 120);

    if (checkInParam && checkOutParam) {
      const requestedStart = new Date(checkInParam);
      const requestedEnd = new Date(checkOutParam);

      if (isNaN(requestedStart.getTime()) || isNaN(requestedEnd.getTime())) {
        return NextResponse.json({ error: "Invalid date format for checkIn or checkOut" }, { status: 400 });
      }

      if (requestedStart >= requestedEnd) {
        return NextResponse.json({ error: "checkOut date must be after checkIn date" }, { status: 400 });
      }

      // Check overlap: Start_A < End_B && End_A > Start_B
      const hasOverlap = relevantBookings.some((b) => {
        if (!b.startDate || !b.endDate) return false;
        return requestedStart < b.endDate && requestedEnd > b.startDate;
      });

      if (hasOverlap) {
        isAvailable = false;
      }

      // Calculate pricing
      pricing = computeStayPricing(baseNightlyRate, requestedStart, requestedEnd);
    } else {
      // General nightly rate
      pricing = {
        nightlyRate: baseNightlyRate,
        cleaningFee: Math.round(baseNightlyRate * 0.2),
        serviceFeePercent: 5,
        taxPercent: 16,
        currency: "USD",
      };
    }

    return NextResponse.json({
      success: true,
      propertyId,
      propertyName: listing.name,
      selectedVariant,
      isAvailable,
      bookedRanges,
      pricing,
    });
  } catch (error: any) {
    console.error("[PROPERTY_AVAILABILITY_ERROR]", error);
    return NextResponse.json(
      { error: "Failed to determine availability", details: error?.message },
      { status: 500 }
    );
  }
}
