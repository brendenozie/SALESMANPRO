import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { sendCustomerDispatchNotification } from "@/lib/notifications/deliveryDispatchNotifier";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

async function confirmPaidBooking(trackingNumber: string, providerRef: string) {
  const delivery = await prisma.delivery.findUnique({
    where: { trackingNumber },
    include: { CustomerOrders: { take: 1 } },
  });

  if (!delivery) {
    throw new Error("Delivery booking not found");
  }

  const order = delivery.CustomerOrders?.[0];

  // Idempotent: if already confirmed/paid, return without duplicating transitions
  if (delivery.status === "PENDING_PAYMENT") {
    await transitionDeliveryStatus({
      deliveryId: delivery.id,
      nextStatus: "CONFIRMED",
      actorName: "Payment Gateway",
      note: `Payment verified (${providerRef}). Booking confirmed.`,
    });
  }

  if (order) {
    await prisma.customerOrder.update({
      where: { id: order.id },
      data: {
        paymentStatus: "PAID",
        status: order.status === "PENDING" ? "PROCESSING" : order.status,
        deliveryStatus: "Confirmed",
        transactionId: providerRef,
      },
    });

    await prisma.invoice.updateMany({
      where: { orderId: order.id, status: { not: "PAID" } },
      data: { status: "PAID", paidAt: new Date() },
    });
  }

  sendCustomerDispatchNotification({
    deliveryId: delivery.id,
    trackingNumber: delivery.trackingNumber,
  }).catch(() => {});

  return delivery;
}

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const provider = (searchParams.get("provider") || "").toLowerCase();
    const reference = searchParams.get("reference") || "";
    const slug = searchParams.get("slug") || "";

    if (provider === "paystack" && reference) {
      const creds = getPlatformPaystackCredentials();
      const secretKey = creds.secretKey || process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) {
        return NextResponse.json({ error: "Paystack secret key missing" }, { status: 500 });
      }

      const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${secretKey}` },
      });
      const verifyJson = await verifyRes.json();

      if (verifyRes.ok && verifyJson.status && verifyJson.data?.status === "success") {
        await confirmPaidBooking(reference, String(verifyJson.data.id || reference));
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;
        return NextResponse.redirect(
          `${baseUrl}/site/${encodeURIComponent(slug)}/logistics/trackorder?tracking=${encodeURIComponent(reference)}`
        );
      }

      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;
      return NextResponse.redirect(
        `${baseUrl}/site/${encodeURIComponent(slug)}/logistics/checkout?tracking=${encodeURIComponent(reference)}&payment=failed`
      );
    }

    if (provider === "mpesa" && reference) {
      const order = await prisma.customerOrder.findFirst({
        where: {
          OR: [{ trackingNumber: reference }, { transactionId: reference }],
        },
        select: { trackingNumber: true, paymentStatus: true, transactionId: true },
      });

      if (order?.paymentStatus === "PAID" && order.trackingNumber) {
        await confirmPaidBooking(order.trackingNumber, order.transactionId || reference);
        return NextResponse.json({ success: true, paid: true, status: "CONFIRMED" });
      }

      return NextResponse.json({ success: true, paid: false, status: "PENDING_PAYMENT" });
    }

    return NextResponse.json({ error: "Invalid verification parameters" }, { status: 400 });
  } catch (error: any) {
    console.error("[LOGISTICS_PAY_VERIFY_ERROR]", error);
    return NextResponse.json({ error: "Verification failed" }, { status: 500 });
  }
}
