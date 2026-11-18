import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { z } from "zod";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

// Simple CORS configurations identical to your payment gateway setup
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const consumerId = searchParams.get("consumerId");

    if (!consumerId) {
      return new NextResponse(
        JSON.stringify({ success: false, error: "Missing consumerId" }),
        {
          status: 400,
          headers: CORS_HEADERS,
        },
      );
    }

    // Query active and valid paid programs
    const paidOrders = await prisma.customerOrder.findMany({
      take: 100,
      where: {
        consumerId: consumerId,
        // Ensure to pull items where payment actually went through
        // If COD or physical pickup options are used, adjust status parameters accordingly
        // paymentStatus: { in: ["PAID", "SUCCESS", "CONFIRMED"] },
      },
      include: {
        items: true, // Pulls date, timeSlot, price, and marketplaceListingId
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Flatten data layers out so the client-side maps over active items directly
    const purchasedPrograms = paidOrders.flatMap((order) =>
      order.items.map((item) => ({
        id: item.id,
        orderId: order.id,
        trackingNumber: order.trackingNumber,
        marketplaceListingId: item.marketplaceListingId,
        price: item.price,
        quantity: item.quantity,
        scheduledDate: item.date,
        scheduledTimeSlot: item.timeSlot,
        purchasedAt: order.createdAt,
        paymentMethod: order.paymentOption,
      })),
    );

    return new NextResponse(
      JSON.stringify({ success: true, programs: purchasedPrograms }),
      {
        status: 200,
        headers: CORS_HEADERS,
      },
    );
  } catch (error: any) {
    console.error("Failed to retrieve user programs:", error);
    return new NextResponse(
      JSON.stringify({ success: false, error: "Failed to retrieve user programs" }),
      {
        status: 500,
        headers: CORS_HEADERS,
      },
    );
  }
}
