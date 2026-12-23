import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { transitionDeliveryStatus } from "@/lib/delivery-lifecycle";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { fetchWithTimeout } from "@/lib/fetchSafe";
import { sendCustomerDispatchNotification } from "@/lib/notifications/deliveryDispatchNotifier";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { recordMpesaPrompt } from "@/lib/payments/mpesaPrompt";

const requestPayloadSchema = z.object({}).passthrough();
function darajaTimestamp() {
  const d = new Date();
  return [
    d.getUTCFullYear(),
    String(d.getUTCMonth() + 1).padStart(2, "0"),
    String(d.getUTCDate()).padStart(2, "0"),
    String(d.getUTCHours()).padStart(2, "0"),
    String(d.getUTCMinutes()).padStart(2, "0"),
    String(d.getUTCSeconds()).padStart(2, "0"),
  ].join("");
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { trackingNumber, method, phoneNumber, email, companySlug } = body;

    if (!trackingNumber || !method) {
      return NextResponse.json(
        { error: "trackingNumber and payment method are required" },
        { status: 400 }
      );
    }

    const delivery = await prisma.delivery.findUnique({
      where: { trackingNumber: String(trackingNumber).trim() },
      include: {
        company: { select: { id: true, slug: true, currency: true, name: true } },
        CustomerOrders: { take: 1 },
      },
    });

    if (!delivery) {
      return NextResponse.json({ error: "Delivery booking not found" }, { status: 404 });
    }

    const order = delivery.CustomerOrders?.[0];
    const amount = Math.max(1, Math.round(Number(delivery.totalAmount || delivery.deliveryFee || order?.totalPrice || 0)));
    const slug = companySlug || delivery.company?.slug || "";
    const normalizedMethod = String(method).toUpperCase();

    // 1. CASH ON DELIVERY
    if (normalizedMethod === "CASH_ON_DELIVERY") {
      if (delivery.status === "PENDING_PAYMENT") {
        await transitionDeliveryStatus({
          deliveryId: delivery.id,
          nextStatus: "CONFIRMED",
          actorName: delivery.customerName || "Customer",
          note: "Customer selected Cash on Delivery. Booking confirmed.",
        });
      }
      if (order) {
        await prisma.customerOrder.update({
          where: { id: order.id },
          data: { paymentOption: "CASH_ON_DELIVERY", status: "PROCESSING", deliveryStatus: "Confirmed" },
        });
      }
      sendCustomerDispatchNotification({
        deliveryId: delivery.id,
        trackingNumber: delivery.trackingNumber,
      }).catch(() => {});

      return NextResponse.json({
        success: true,
        method: "CASH_ON_DELIVERY",
        status: "CONFIRMED",
        message: "Booking confirmed for Cash on Delivery.",
      });
    }

    // 2. MPESA STK PUSH
    if (normalizedMethod === "MPESA") {
      const cleanPhone = String(phoneNumber || delivery.customerContact || "").replace(/\D/g, "");
      const mpesaPhone = cleanPhone.startsWith("0")
        ? `254${cleanPhone.slice(1)}`
        : cleanPhone.startsWith("254")
        ? cleanPhone
        : cleanPhone;

      if (!mpesaPhone || mpesaPhone.length < 10) {
        return NextResponse.json({ error: "Valid M-Pesa phone number is required (e.g. 07XX...)" }, { status: 400 });
      }

      const consumerKey = process.env.MPESA_CONSUMER_KEY;
      const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
      const passkey = process.env.MPESA_PASSKEY;
      const shortcode = process.env.MPESA_SHORTCODE;
      const callbackUrl =
        process.env.MPESA_CALLBACK_URL ||
        `${process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"}/api/mpesa/callback`;

      if (!consumerKey || !consumerSecret || !passkey || !shortcode) {
        return NextResponse.json(
          { error: "M-Pesa gateway credentials are not configured on this server." },
          { status: 503 }
        );
      }

      const base =
        process.env.MPESA_USE_SANDBOX === "true"
          ? "https://sandbox.safaricom.co.ke"
          : "https://api.safaricom.co.ke";

      const tokenRes = await fetchWithTimeout(
        `${base}/oauth/v1/generate?grant_type=client_credentials`,
        {
          headers: {
            Authorization: `Basic ${Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64")}`,
          },
        },
        8000
      );

      const accessToken = tokenRes.data?.access_token;
      if (!tokenRes.ok || !accessToken) {
        return NextResponse.json({ error: "Failed to authenticate with M-Pesa gateway" }, { status: 502 });
      }

      const ts = darajaTimestamp();
      const password = Buffer.from(`${shortcode}${passkey}${ts}`).toString("base64");
      const stkRes = await fetchWithTimeout(
        `${base}/mpesa/stkpush/v1/processrequest`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            BusinessShortCode: shortcode,
            Password: password,
            Timestamp: ts,
            TransactionType: "CustomerPayBillOnline",
            Amount: amount,
            PartyA: mpesaPhone,
            PartyB: shortcode,
            PhoneNumber: mpesaPhone,
            CallBackURL: callbackUrl,
            AccountReference: delivery.trackingNumber,
            TransactionDesc: `Logistics ${delivery.trackingNumber}`,
          }),
        },
        10000
      );

      if (!stkRes.ok || !stkRes.data?.CheckoutRequestID) {
        return NextResponse.json(
          { error: stkRes.data?.errorMessage || "Failed to initiate M-Pesa STK Push" },
          { status: 502 }
        );
      }

      await recordMpesaPrompt(stkRes.data, { shortcode, amount });

      if (order) {
        await prisma.customerOrder.update({
          where: { id: order.id },
          data: {
            paymentOption: "MPESA",
            mpesaPhone,
            transactionId: stkRes.data.CheckoutRequestID,
          },
        });
      }

      return NextResponse.json({
        success: true,
        method: "MPESA",
        checkoutRequestId: stkRes.data.CheckoutRequestID,
        message: "M-Pesa STK Push sent. Enter your PIN to complete payment.",
      });
    }

    // 3. PAYSTACK (CARD / BANK / MOBILE)
    if (normalizedMethod === "PAYSTACK") {
      const creds = getPlatformPaystackCredentials();
      const secretKey = creds.secretKey || process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) {
        return NextResponse.json(
          { error: "Paystack gateway credentials are not configured on this server." },
          { status: 503 }
        );
      }

      const customerEmail = email || delivery.customerEmail || order?.email || "customer@salesmanpro.app";
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;
      const callbackUrl = `${baseUrl}/api/logistics/pay/verify?provider=paystack&reference=${encodeURIComponent(
        delivery.trackingNumber
      )}&slug=${encodeURIComponent(slug)}`;

      const paystackRes = await fetchWithTimeout(
        "https://api.paystack.co/transaction/initialize",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: customerEmail,
            amount: amount * 100,
            reference: delivery.trackingNumber,
            callback_url: callbackUrl,
            currency: delivery.company?.currency || "KES",
            metadata: {
              deliveryId: delivery.id,
              trackingNumber: delivery.trackingNumber,
              companyId: delivery.companyId,
            },
          }),
        },
        10000
      );

      if (!paystackRes.ok || !paystackRes.data?.status || !paystackRes.data?.data?.authorization_url) {
        return NextResponse.json(
          { error: paystackRes.data?.message || "Failed to initialize Paystack checkout" },
          { status: 502 }
        );
      }

      if (order) {
        await prisma.customerOrder.update({
          where: { id: order.id },
          data: { paymentOption: "PAYSTACK", transactionId: delivery.trackingNumber },
        });
      }

      return NextResponse.json({
        success: true,
        method: "PAYSTACK",
        authorizationUrl: paystackRes.data.data.authorization_url,
        reference: delivery.trackingNumber,
      });
    }

    return NextResponse.json({ error: `Unsupported payment method: ${method}` }, { status: 400 });
  } catch (error: any) {
    console.error("[LOGISTICS_PAY_ERROR]", error);
    return NextResponse.json(
      { error: "Failed to initiate payment" },
      { status: 500 }
    );
  }
}
