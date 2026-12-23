import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimitAsync, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getAuthSession } from "@/lib/auth";
import { getCorsHeaders } from "@/lib/cors";
import { z } from "zod";
import { objectIdSchema } from "@/lib/api/parseBody";
import { recordMpesaPrompt } from "@/lib/payments/mpesaPrompt";

const mpesaInitiateSchema = z.object({
  orderId: objectIdSchema,
  phoneNumber: z.string().transform((v) => v.replace(/\s+/g, "")).refine(
    (v) => /^(?:\+?254|0)?[17]\d{8}$/.test(v),
    "Valid M-Pesa phone number is required"
  ),
});

const MPESA_BASE_URL = process.env.MPESA_BASE_URL!;
const MPESA_SHORTCODE = process.env.MPESA_SHORTCODE!;
const MPESA_PASSKEY = process.env.MPESA_PASSKEY!;
const CALLBACK_URL = process.env.MPESA_CALLBACK_URL!;

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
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

async function getMpesaToken() {
  const auth = Buffer.from(
    `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`,
  ).toString("base64");

  const res = await fetch(`${MPESA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`M-Pesa OAuth failed with status ${res.status}`);
  }

  const data = await res.json();
  return data.access_token;
}

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const allowed = await rateLimitAsync(
      `mpesa_init:${ip}`,
      TIER_LIMITS.checkout.limit,
      TIER_LIMITS.checkout.windowMs,
    );
    if (!allowed) {
      return withCors({ message: "Too many payment requests. Please try again shortly." }, 429);
    }

    const bodyJson = await req.json().catch(() => null);
    if (!bodyJson) {
      return withCors({ message: "Invalid JSON payload" }, 400);
    }

    const session = await getAuthSession().catch(() => null);

    const parsed = mpesaInitiateSchema.safeParse(bodyJson);
    if (!parsed.success) {
      return withCors({ message: parsed.error.issues[0]?.message || "Valid orderId is required" }, 400);
    }
    const { orderId, phoneNumber: normalizedPhone } = parsed.data;

    const order = await prisma.customerOrder.findUnique({ where: { id: String(orderId) } });
    if (!order) {
      return withCors({ message: "Order not found" }, 404);
    }

    // Enforce caller authorization / order ownership (prevents unauthorized STK push & order tampering)
    const last9 = (p?: string | null) => {
      const digits = String(p || "").replace(/\D/g, "");
      return digits.length >= 9 ? digits.slice(-9) : "";
    };
    const reqPhone9 = last9(normalizedPhone);
    const orderPhones9 = [last9(order.phone), last9(order.mpesaPhone)].filter(Boolean);

    if (session?.user) {
      const user = session.user as any;
      const role = String(user.role || "").toUpperCase();
      const isSuperAdmin = role === "SUPER_ADMIN";
      const isTenantStaff =
        Boolean(user.companyId && order.companyId && String(user.companyId) === String(order.companyId)) &&
        ["ADMIN", "MANAGER", "STAFF", "AGENT", "SALES_AGENT"].includes(role);
      const emailMatches = Boolean(
        user.email && order.email && String(user.email).trim().toLowerCase() === String(order.email).trim().toLowerCase(),
      );
      const phoneMatches = Boolean(
        (last9(user.phone) && orderPhones9.includes(last9(user.phone))) ||
          (reqPhone9 && orderPhones9.includes(reqPhone9)),
      );

      if (!isSuperAdmin && !isTenantStaff && !emailMatches && !phoneMatches) {
        return withCors({ message: "Forbidden: You are not authorized to initiate payment for this order" }, 403);
      }
    } else {
      // Guest checkout: caller's phone must match the phone persisted on the order
      if (!reqPhone9 || !orderPhones9.includes(reqPhone9)) {
        return withCors({ message: "Unauthorized: Sign in or use the phone number registered on this order" }, 401);
      }
    }

    if (order.paymentStatus === "COMPLETED" || order.status === "PAID") {
      return withCors({ message: "Order is already paid" }, 409);
    }

    // Derive authoritative amount from the persisted order (never trust client-supplied amount)
    const authoritativeAmount = Math.ceil(Number(order.totalFinalPrice ?? order.totalPrice ?? 0));
    if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
      return withCors({ message: "Order has no payable balance" }, 400);
    }

    const token = await getMpesaToken();

    const timestamp = new Date()
      .toISOString()
      .replace(/[-:TZ.]/g, "")
      .slice(0, 14);
    const password = Buffer.from(`${MPESA_SHORTCODE}${MPESA_PASSKEY}${timestamp}`).toString("base64");

    const payload = {
      BusinessShortCode: MPESA_SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: authoritativeAmount,
      PartyA: normalizedPhone,
      PartyB: MPESA_SHORTCODE,
      PhoneNumber: normalizedPhone,
      CallBackURL: CALLBACK_URL,
      AccountReference: order.id,
      TransactionDesc: `Payment for order ${order.id}`,
    };

    const response = await fetch(`${MPESA_BASE_URL}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });

    const result = await response.json();
    await recordMpesaPrompt(result, { shortcode: MPESA_SHORTCODE, amount: authoritativeAmount });

    if (result.ResponseCode === "0" && result.CheckoutRequestID) {
      await prisma.customerOrder.update({
        where: { id: order.id },
        data: {
          trackingNumber: result.CheckoutRequestID,
          transactionReference: result.MerchantRequestID,
          paymentMethod: "MPESA",
          paymentStatus: "PENDING",
          status: "PENDING",
        },
      });
    }

    return withCors({
      message: result.CustomerMessage,
      mpesaResponse: result,
    });
  } catch (error) {
    console.error("STK Push initiation error:", error);
    return withCors({ message: "Failed to initiate M-Pesa payment" }, 500);
  }
}
