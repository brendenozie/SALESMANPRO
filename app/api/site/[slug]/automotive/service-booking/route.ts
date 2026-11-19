import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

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

    const refCode = `SRV-${Date.now().toString().slice(-6)}`;
    const jobCode = `JOB-${Date.now().toString().slice(-6)}`;

    const booking = await prisma.serviceBooking.create({
      data: {
        companyId: company.id,
        customerName,
        customerPhone,
        customerEmail: customerEmail || null,
        vertical: "AUTOMOTIVE_REPAIR",
        bookingDate: parsedDate,
        startTime,
        endTime: startTime,
        durationMinutes: 60,
        status: "CONFIRMED",
        bookingReference: refCode,
        notes: `[${serviceType}] ${vehicleMake || ""} ${vehicleModel || ""} (${vehiclePlate || "No Plate"}) ${notes || ""}`.trim(),
        propertyDetails: {
          serviceType,
          vehicle: {
            make: vehicleMake || null,
            model: vehicleModel || null,
            year: vehicleYear ? Number(vehicleYear) : null,
            plate: vehiclePlate || null,
            mileage: mileage ? Number(mileage) : null,
          },
        },
      },
    });

    const jobCard = await prisma.serviceJobCard.create({
      data: {
        companyId: company.id,
        bookingId: booking.id,
        jobNumber: jobCode,
        vertical: "AUTOMOTIVE_REPAIR",
        stage: "INTAKE",
        customerName,
        customerPhone,
        diagnosticFindings: notes || serviceType,
        servicePayload: {
          serviceType,
          vehicle: {
            plate: vehiclePlate || "",
            make: vehicleMake || "",
            model: vehicleModel || "",
            year: vehicleYear ? Number(vehicleYear) : null,
            mileage: mileage ? Number(mileage) : 0,
          },
        },
      },
    });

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
    console.error("Error creating automotive service booking:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to book service" },
      { status: 500 }
    );
  }
}
