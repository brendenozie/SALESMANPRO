import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
// ---------------------------
// GLOBAL CORS HEADERS
// ---------------------------
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With, Idempotency-Key",
};

function withCors(json: any, status = 200, extraHeaders: Record<string, string> = {}) {
  return new NextResponse(JSON.stringify(json), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

/**
 * Authoritative Payment Retry & Recovery API
 * 
 * Allows retrying payment on an existing order that was cancelled, timed out, or failed,
 * or switching to another payment method (e.g., M-Pesa -> Paystack or COD).
 * Strictly prevents duplicate charges on already confirmed/paid orders.
 */
export async function POST(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const headerIdempotency = req.headers.get("Idempotency-Key");
    const idempotencyKey = headerIdempotency || body.idempotencyKey;

    const orderQuery = body.orderId || body.trackingNumber || body.id;
    const paymentOption = body.paymentOption || body.paymentMethod || "mpesa";
    const rawPhone = body.mpesaPhone || body.phone;
    const email = body.email;
    const paymentData = body.paymentData || {};

    if (!orderQuery) {
      return withCors(
        {
          success: false,
          error: "orderId or trackingNumber is required to retry payment.",
        },
        400
      );
    }

    // 1. Locate the existing customer order
    const isMongoId = /^[0-9a-fA-F]{24}$/.test(orderQuery);
    const order = await prisma.customerOrder.findFirst({
      where: {
        OR: [
          ...(isMongoId ? [{ id: orderQuery }] : []),
          { trackingNumber: orderQuery },
          { transactionReference: orderQuery },
        ],
      },
      include: {
        Company: {
          select: {
            id: true,
            name: true,
            slug: true,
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

    // 2. Strict Double Charge Protection
    const isAlreadyPaid =
      order.paymentStatus === "COMPLETED" ||
      order.status === "PAID" ||
      order.deliveryStatus === "Payment Confirmed";

    if (isAlreadyPaid) {
      return withCors(
        {
          success: false,
          isAlreadyPaid: true,
          message: "This order is already fully paid and confirmed. No additional charge is permitted.",
          order: {
            id: order.id,
            trackingNumber: order.trackingNumber,
            paymentStatus: order.paymentStatus,
            status: order.status,
          },
        },
        400
      );
    }

    // 3. Normalize phone number for mobile providers
    const optLower = (paymentOption || "").toLowerCase();
    let normalizedPhone: string | null = null;
    if (optLower === "mpesa" || optLower === "till" || optLower === "mpesatill") {
      const candidatePhone = rawPhone || order.mpesaPhone || order.phone;
      normalizedPhone = normalizePhoneNumber(candidatePhone);
      if (!normalizedPhone) {
        return withCors(
          {
            success: false,
            error: "A valid Safaricom phone number (2547XXXXXXXX or 07XXXXXXXX) is required for M-Pesa retry.",
          },
          400
        );
      }
    }

    // 4. Authoritatively process new payment attempt
    const paymentResult = await processOrderPayment({
      order,
      companyId: order.companyId,
      paymentOption: optLower,
      email: email || order.email || "customer@store.local",
      phone: normalizedPhone || order.phone || "",
      mpesaPhone: normalizedPhone,
      paymentData: {
        ...paymentData,
        isRetry: true,
        idempotencyKey,
      },
    });

    // 5. Update CustomerOrder audit state
    await prisma.customerOrder.update({
      where: { id: order.id },
      data: {
        paymentOption: optLower,
        paymentStatus: "INITIATED",
        deliveryStatus: optLower === "cod" || optLower === "pickupatshop"
          ? "Payment Deferred (Cash/Pickup)"
          : "Payment Prompt Sent - Awaiting Confirmation",
        notes: `${order.notes || ""} [Payment Retried via ${optLower.toUpperCase()} at ${new Date().toISOString()}]`.trim(),
      },
    });

    return withCors(
      {
        success: true,
        message: "Payment attempt initialized successfully.",
        orderId: order.id,
        trackingNumber: order.trackingNumber,
        payment: paymentResult,
        authorizationUrl: paymentResult.authorizationUrl ?? null,
        approveLink: (paymentResult as any).approveLink ?? paymentResult.authorizationUrl ?? null,
        checkoutRequestId: (paymentResult as any).checkoutRequestId ?? null,
        status: paymentResult.status,
      },
      200
    );
  } catch (error: any) {
    console.error("[SHOP_ORDER_PAY_RETRY_ERROR]", error);
    return withCors(
      {
        success: false,
        error: error.message || "Failed to process payment retry.",
      },
      500
    );
  }
}
