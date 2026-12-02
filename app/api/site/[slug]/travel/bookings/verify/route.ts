import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { verifyPaystackTransaction } from "@/lib/payments/paystack";
import { sendTravelBookingNotification } from "@/lib/travel/travelNotifications";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
// POST /api/site/[slug]/travel/bookings/verify
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const parsedBody = await parseJsonBody(request, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { bookingId, reference } = body || {};

    if (!bookingId || !reference) {
      return NextResponse.json(
        { success: false, message: "bookingId and reference are required" },
        { status: 400 },
      );
    }

    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, companyId: company.id },
    });
    if (!booking) {
      return NextResponse.json({ success: false, message: "Booking not found" }, { status: 404 });
    }

    const prevAudit = Array.isArray(booking.auditLog) ? (booking.auditLog as any[]) : [];
    const alreadyAppliedReference =
      prevAudit.some(
        (entry: any) =>
          entry?.action === "PAYMENT_VERIFIED" &&
          (entry?.reference === reference ||
            (typeof entry?.note === "string" && entry.note.includes(`Ref: ${reference}`))),
      ) ||
      (booking.paymentReference === reference && (booking.amountPaid ?? 0) > 0);

    if ((booking.paymentStatus === "PAID" && booking.status === "CONFIRMED") || alreadyAppliedReference) {
      return NextResponse.json({ success: true, data: booking, message: "Booking payment already verified" });
    }

    const resolved = await resolvePaymentConfiguration({
      purpose: "ORDER",
      provider: "PAYSTACK",
      storeId: company.id,
    });

    const txData = await verifyPaystackTransaction(reference, resolved.credentials as any);
    if (txData.status !== "success") {
      return NextResponse.json(
        { success: false, message: `Payment not successful: ${txData.status}` },
        { status: 400 },
      );
    }

    const txBookingId = (txData as any)?.metadata?.bookingId;
    if (txBookingId && txBookingId !== booking.id) {
      return NextResponse.json(
        { success: false, message: "Payment reference does not match this booking" },
        { status: 400 },
      );
    }

    const verifiedAmount = Number(txData.amount || 0) / 100;
    const totalPrice = booking.totalPrice ?? 0;
    const newAmountPaid = Number(((booking.amountPaid ?? 0) + verifiedAmount).toFixed(2));
    const newBalanceDue = Math.max(0, Number((totalPrice - newAmountPaid).toFixed(2)));
    const newPaymentStatus =
      newAmountPaid >= totalPrice && totalPrice > 0 ? "PAID" : "PARTIALLY_PAID";

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        amountPaid: newAmountPaid,
        balanceDue: newBalanceDue,
        paymentStatus: newPaymentStatus,
        paymentReference: reference,
        status: "CONFIRMED",
        auditLog: [
          ...prevAudit,
          {
            timestamp: new Date().toISOString(),
            actorId: "system",
            actorName: "Paystack Verification",
            action: "PAYMENT_VERIFIED",
            reference,
            fromStatus: booking.status,
            toStatus: "CONFIRMED",
            note: `Verified ${verifiedAmount} ${booking.currency || "KES"} (Ref: ${reference})`,
          },
        ],
      },
    });

    sendTravelBookingNotification({
      companyId: company.id,
      event: "BOOKING_CONFIRMED",
      booking: updated,
    }).catch(() => { });

    return NextResponse.json({
      success: true,
      data: updated,
      message: "Payment verified and booking confirmed",
    });
  } catch (error: any) {
    console.error("Error verifying travel booking payment:", error);
    return NextResponse.json(
      { success: false, message: "Verification failed" },
      { status: 500 },
    );
  }
}
