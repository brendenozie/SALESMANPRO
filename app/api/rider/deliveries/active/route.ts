import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// GET /api/rider/deliveries/active: Get currently assigned active delivery for rider
export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return json({ success: false, message: "Unauthorized" }, 401);
    }

    const rider = await prisma.riderProfile.findUnique({
      where: { userId: session.user.id },
      select: { id: true, activeDeliveryRequestId: true },
    });

    if (!rider) {
      return json({ success: false, message: "Rider profile not found." }, 404);
    }

    if (!rider.activeDeliveryRequestId) {
      return json({ success: true, hasActiveDelivery: false, delivery: null });
    }

    const request = await prisma.deliveryRequest.findUnique({
      where: { id: rider.activeDeliveryRequestId },
      include: {
        company: {
          select: { name: true, contactPhone: true, contactEmail: true, logoUrl: true },
        },
        assignment: true,
      },
    });

    if (!request || !request.assignment) {
      // Clear inconsistent state if request was cancelled
      await prisma.riderProfile.update({
        where: { id: rider.id },
        data: { activeDeliveryRequestId: null },
      });
      return json({ success: true, hasActiveDelivery: false, delivery: null });
    }

    const deliveryPayload = {
      id: request.id,
      orderNumber: request.trackingNumber || request.id.slice(-6).toUpperCase(),
      trackingNumber: request.trackingNumber,
      status: request.status,
      customerName: request.dropoffContactName,
      customerPhone: request.dropoffContactPhone,
      pickupAddress: request.pickupAddress,
      pickupLat: request.pickupLat,
      pickupLng: request.pickupLng,
      dropoffAddress: request.dropoffAddress,
      dropoffLat: request.dropoffLat,
      dropoffLng: request.dropoffLng,
      riderFee: request.assignment.agreedFee,
      storeName: request.company.name,
      store: {
        name: request.company.name,
        phone: request.pickupContactPhone || request.company.contactPhone,
        address: request.pickupAddress,
        lat: request.pickupLat,
        lng: request.pickupLng,
        instructions: request.pickupInstructions,
      },
      dropoff: {
        customerName: request.dropoffContactName,
        customerPhone: request.dropoffContactPhone,
        address: request.dropoffAddress,
        lat: request.dropoffLat,
        lng: request.dropoffLng,
        instructions: request.dropoffInstructions,
      },
      package: {
        description: request.packageDescription,
        weightKg: request.packageWeightKg,
        dimensions: request.packageDimensions,
      },
      financials: {
        agreedFee: request.assignment.agreedFee,
        platformCommission: request.assignment.platformCommission,
        netEarnings: request.assignment.netRiderEarning,
        paymentType: request.assignment.paymentType || request.paymentType || "GHUBA_ESCROW",
        escrowStatus: request.assignment.escrowStatus || request.escrowStatus || "DEPOSITED",
        escrowAmount: request.assignment.escrowAmount || request.escrowAmount || request.assignment.agreedFee,
      },
      paymentType: request.assignment.paymentType || request.paymentType || "GHUBA_ESCROW",
      escrowStatus: request.assignment.escrowStatus || request.escrowStatus || "DEPOSITED",
      escrowAmount: request.assignment.escrowAmount || request.escrowAmount || request.assignment.agreedFee,
      assignedAt: request.assignment.assignedAt,
      pickupConfirmedAt: request.assignment.pickupConfirmedAt,
    };

    return json({
      success: true,
      hasActiveDelivery: true,
      delivery: deliveryPayload,
      data: deliveryPayload,
    });
  } catch (error: any) {
    console.error("[RIDER_ACTIVE_DELIVERY_GET_ERROR]", error);
    return json({ success: false, message: error.message || "Failed to load active delivery" }, 500);
  }
}
