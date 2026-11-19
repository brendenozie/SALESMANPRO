import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { sendTravelBookingNotification } from "@/lib/travel/travelNotifications";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
// POST /api/site/[slug]/travel/bookings/[bookingId]/cancel
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string; bookingId: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, message: "Authentication required" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const userEmail = session.user.email;
    const { slug, bookingId } = await params;
    if (!isValidObjectId(bookingId)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }

    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const booking = await prisma.booking.findFirst({
      where: {
        id: bookingId,
        companyId: company.id,
        OR: [
          { consumerId: userId },
          { client: { is: { userId } } },
          ...(userEmail ? [{ contactEmail: userEmail }] : []),
        ],
      },
    });

    if (!booking) {
      return NextResponse.json(
        { success: false, message: "Booking not found or unauthorized" },
        { status: 404 },
      );
    }

    if (booking.status === "CANCELLED" || booking.status === "COMPLETED") {
      return NextResponse.json(
        { success: false, message: `Booking is already ${booking.status.toLowerCase()}` },
        { status: 400 },
      );
    }

    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const reason = body?.reason || "Cancelled by customer";
    const prevAudit = Array.isArray(booking.auditLog) ? (booking.auditLog as any[]) : [];

    const updated = await prisma.$transaction(async (tx) => {
      if (booking.departureId) {
        const seatsToRelease = (booking.adultsCount ?? 1) + (booking.childrenCount ?? 0);
        const dep = await tx.tourDeparture.findUnique({ where: { id: booking.departureId } });
        if (dep) {
          const nextBooked = Math.max(0, dep.bookedSeats - seatsToRelease);
          await tx.tourDeparture.update({
            where: { id: dep.id },
            data: {
              bookedSeats: nextBooked,
              status: dep.status === "FULL" && nextBooked < dep.totalCapacity ? "OPEN" : dep.status,
            },
          });
        }
      }

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancellationReason: reason,
          auditLog: [
            ...prevAudit,
            {
              timestamp: new Date().toISOString(),
              actorId: userId,
              actorName: session.user?.name || "Customer",
              action: "CUSTOMER_CANCELLED",
              fromStatus: booking.status,
              toStatus: "CANCELLED",
              note: reason,
            },
          ],
        },
      });
    });

    sendTravelBookingNotification({
      companyId: company.id,
      event: "BOOKING_CANCELLED",
      booking: updated,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      data: updated,
      message: "Booking cancelled successfully",
    });
  } catch (error: any) {
    console.error("Error cancelling booking:", error);
    return NextResponse.json(
      { success: false, message: "Failed to cancel booking" },
      { status: 500 },
    );
  }
}
