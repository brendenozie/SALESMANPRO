import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getCorsHeaders } from "@/lib/cors";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, cache-control",
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
};

function withCors(json: any, status = 200) {
  return new NextResponse(JSON.stringify(json), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function GET(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const query =
      searchParams.get("orderId") ||
      searchParams.get("trackingNumber") ||
      searchParams.get("reference") ||
      searchParams.get("ref") ||
      "";

    if (!query.trim()) {
      return withCors(
        {
          success: false,
          error: "orderId, trackingNumber, or payment reference is required.",
        },
        400
      );
    }

    const isMongoId = /^[0-9a-fA-F]{24}$/.test(query);

    const order = await prisma.customerOrder.findFirst({
      where: {
        OR: [
          ...(isMongoId ? [{ id: query }] : []),
          { trackingNumber: query },
          { transactionReference: query },
          { transactionId: query },
        ],
      },
      include: {
        Payment: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
        Company: {
          select: {
            id: true,
            name: true,
            slug: true,
            currency: true,
          },
        },
        items: {
          select: {
            id: true,
            quantity: true,
            price: true,
            totalPrice: true,
          },
        },
      },
    });

    if (!order) {
      return withCors(
        {
          success: false,
          error: "Order not found.",
        },
        404
      );
    }

    // Determine state
    const pStatus = (order.paymentStatus || "").toUpperCase();
    const isPaid = pStatus === "COMPLETED" || order.status === "PAID";
    const isCancelled = pStatus === "CANCELLED";
    const isFailed = pStatus === "FAILED";
    const isInitiated = pStatus === "INITIATED" || pStatus === "PROCESSING";

    // Auto-detect timeout if STK push initiated > 75 seconds ago and still INITIATED
    const updatedAtTime = order.updatedAt ? new Date(order.updatedAt).getTime() : 0;
    const createdAtTime = order.createdAt ? new Date(order.createdAt).getTime() : 0;
    const lastActivity = Math.max(updatedAtTime, createdAtTime);
    const secondsElapsed = (Date.now() - lastActivity) / 1000;
    const isExpired = isInitiated && secondsElapsed > 75;

    // Build user-facing explanatory message
    let customerMessage = "Your payment is being verified. Please wait while we confirm the transaction. You do not need to place another order.";
    if (isPaid) {
      customerMessage = "Payment received! Your order has been confirmed. You can now view your order details and follow its progress.";
    } else if (isCancelled) {
      customerMessage = "Your payment was cancelled. No successful payment has been confirmed. You can try again or choose another payment method.";
    } else if (isExpired) {
      customerMessage = "This payment request has expired or timed out on your device. You can safely start a new payment attempt.";
    } else if (isFailed) {
      customerMessage = "We couldn't complete your payment. Please check your payment method or try another option.";
    }

    const latestPayment = order.Payment?.[0];

    return withCors({
      success: true,
      orderId: order.id,
      trackingNumber: order.trackingNumber,
      status: order.status,
      paymentStatus: isExpired ? "EXPIRED" : order.paymentStatus,
      paymentMethod: order.paymentMethod || order.paymentOption,
      deliveryStatus: order.deliveryStatus,
      currency: order.Company?.currency || "KES",
      amount: Number(order.totalFinalPrice ?? order.totalPrice ?? 0),
      isPaid,
      isCancelled,
      isFailed: isFailed || isExpired,
      isExpired,
      isPending: isInitiated && !isExpired,
      isRetryEligible: !isPaid,
      customerMessage,
      notes: order.notes,
      store: {
        id: order.Company?.id,
        name: order.Company?.name,
        slug: order.Company?.slug,
      },
      itemCount: order.items?.length || 0,
      attempts: (order.Payment || []).map((p) => ({
        id: p.id,
        status: p.status,
        provider: p.provider,
        amount: p.amount,
        createdAt: p.createdAt,
        transactionId: p.transactionId,
      })),
      latestAttempt: latestPayment
        ? {
            id: latestPayment.id,
            status: latestPayment.status,
            provider: latestPayment.provider,
            amount: latestPayment.amount,
            createdAt: latestPayment.createdAt,
          }
        : null,
    });
  } catch (error: any) {
    console.error("[SHOP_ORDER_STATUS_API_ERROR]", error);
    return withCors(
      {
        success: false,
        error: error.message || "Failed to retrieve order payment status.",
      },
      500
    );
  }
}
