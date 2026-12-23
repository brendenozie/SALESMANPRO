import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
/**
 * POST /api/site/[slug]/automotive/reserve
 * Atomically reserves a vehicle listing for a customer, preventing concurrent double-booking.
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
      return NextResponse.json({ success: false, message: "Dealership not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const {
      vehicleId,
      customerName,
      customerEmail,
      customerPhone,
      paymentMethod = "MPESA_DEPOSIT",
      depositAmount = 0,
      notes,
    } = body;

    if (!vehicleId || !isValidObjectId(vehicleId)) {
      return NextResponse.json({ success: false, message: "Valid vehicleId is required" }, { status: 400 });
    }
    if (!customerName || !customerPhone) {
      return NextResponse.json({ success: false, message: "Customer name and phone are required" }, { status: 400 });
    }

    const existingListing = await prisma.marketplaceListings.findFirst({
      where: { id: vehicleId, companyId: company.id },
      select: {
        id: true,
        name: true,
        finalPrice: true,
        sellingPrice: true,
        status: true,
        fulfillmentStatus: true,
        isAvailable: true,
        quantity: true,
      },
    });

    if (!existingListing) {
      return NextResponse.json({ success: false, message: "Vehicle not found" }, { status: 404 });
    }

    if (
      existingListing.status === "SOLD" ||
      existingListing.isAvailable === false ||
      existingListing.fulfillmentStatus === "RESERVED" ||
      (existingListing.quantity !== null && existingListing.quantity <= 0)
    ) {
      return NextResponse.json(
        { success: false, message: "This vehicle is no longer available for reservation." },
        { status: 409 }
      );
    }

    // Atomic conditional update to prevent concurrent double-reservation
    const lockResult = await prisma.marketplaceListings.updateMany({
      where: {
        id: vehicleId,
        companyId: company.id,
        isAvailable: { not: false },
        status: { not: "SOLD" },
        OR: [
          { fulfillmentStatus: { isSet: false } },
          { fulfillmentStatus: null },
          { fulfillmentStatus: { not: "RESERVED" } },
        ],
      },
      data: {
        fulfillmentStatus: "RESERVED",
      },
    });

    if (lockResult.count === 0) {
      return NextResponse.json(
        { success: false, message: "Vehicle was just reserved by another buyer." },
        { status: 409 }
      );
    }

    const askingPrice = Number(existingListing.finalPrice ?? existingListing.sellingPrice ?? 0);
    const parsedDeposit = Math.max(0, Number(depositAmount) || 0);
    const reference = `RES-${Date.now().toString().slice(-6)}`;

    // Record the reservation inquiry & contract offer in parallel
    const [inquiry] = await Promise.all([
      prisma.inquiry.create({
        data: {
          companyId: company.id,
          clientName: customerName,
          clientEmail: customerEmail || "no-email@customer.local",
          clientPhone: customerPhone,
          propertyId: existingListing.id,
          propertyName: existingListing.name,
          status: "New",
          message: `[VEHICLE RESERVATION ${reference}] Method: ${paymentMethod}. Deposit: ${parsedDeposit}. Asking Price: ${askingPrice}. ${notes ? `Notes: ${notes}` : ""}`.trim(),
        },
      }),
    ]);

    return NextResponse.json(
      {
        success: true,
        message: "Vehicle reserved successfully. Our dealership team will confirm your payment.",
        data: {
          reservationReference: reference,
          inquiryId: inquiry.id,
          vehicleId: existingListing.id,
          vehicleName: existingListing.name,
          askingPrice,
          depositAmount: parsedDeposit,
          paymentMethod,
          status: "RESERVED",
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Error reserving vehicle:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to reserve vehicle" },
      { status: 500 }
    );
  }
}
