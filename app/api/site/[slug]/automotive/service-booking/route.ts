import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { BookingInputError, createAuthoritativeServiceBooking, SlotConflictError } from "@/lib/services/serviceLifecycle";
import { generateJobNumber } from "@/lib/services/jobCardSync";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
/**
 * POST /api/site/[slug]/automotive/service-booking
 * Creates a ServiceBooking + ServiceJobCard (AUTOMOTIVE_REPAIR) for workshop/dealership service bays.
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
      return NextResponse.json({ success: false, message: "Service centre not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const {
      customerName,
      customerPhone,
      customerEmail,
      bookingDate,
      startTime = "09:00",
      serviceType = "General Maintenance",
      vehicleMake,
      vehicleModel,
      vehicleYear,
      vehiclePlate,
      mileage,
      notes,
    } = body;

    if (!customerName || !customerPhone || !bookingDate) {
      return NextResponse.json(
        { success: false, message: "customerName, customerPhone, and bookingDate are required" },
        { status: 400 }
      );
    }

    const parsedDate = new Date(bookingDate);
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ success: false, message: "Invalid bookingDate" }, { status: 400 });
    }

    const vehicle = {
      make: vehicleMake || null,
      model: vehicleModel || null,
      year: vehicleYear ? Number(vehicleYear) : null,
      plate: vehiclePlate || null,
      mileage: mileage ? Number(mileage) : null,
    };
    const { booking } = await createAuthoritativeServiceBooking({
      companyId: company.id,
      customerName,
      customerPhone,
      customerEmail: customerEmail || null,
      vertical: "AUTOMOTIVE_REPAIR",
      bookingDate: String(bookingDate),
      startTime,
      durationMinutes: 60,
      notes: `[${serviceType}] ${vehicleMake || ""} ${vehicleModel || ""} (${vehiclePlate || "No Plate"})`.trim(),
      customerInstructions: notes || null,
      propertyDetails: { serviceType, vehicle },
      channel: "WEBSITE",
    });
    const refCode = booking.bookingReference;

    const jobCard = await prisma.serviceJobCard.create({
      data: {
        companyId: company.id,
        bookingId: booking.id,
        jobNumber: generateJobNumber("AUTOMOTIVE_REPAIR"),
        vertical: "AUTOMOTIVE_REPAIR",
        stage: "INTAKE",
        customerName,
        customerPhone,
        diagnosticFindings: notes || serviceType,
        servicePayload: { serviceType, vehicle: { ...vehicle, plate: vehiclePlate || "", make: vehicleMake || "", model: vehicleModel || "", mileage: vehicle.mileage || 0 } },
      },
    });
    const jobCode = jobCard.jobNumber;

    return NextResponse.json(
      {
        success: true,
        message: "Service appointment booked successfully",
        data: {
          bookingId: booking.id,
          bookingReference: refCode,
          jobCardId: jobCard.id,
          jobNumber: jobCode,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (error instanceof SlotConflictError || error instanceof BookingInputError) {
      return NextResponse.json({ success: false, message: error.message.replace(/^Slot conflict: /, "") }, { status: error.statusCode });
    }
    console.error("Error creating automotive service booking:", error);
    return NextResponse.json(
      { success: false, message: "Failed to book service" },
      { status: 500 }
    );
  }
}
