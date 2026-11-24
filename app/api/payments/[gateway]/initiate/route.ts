// app/api/payments/[gateway]/initiate/route.ts
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolvePaymentConfiguration, PaymentProvider } from "@/lib/payments/resolver";
import { initiateMpesaPayment } from "@/lib/payments/mpesa";
import { initiatePaystackPayment } from "@/lib/payments/paystack";
import { initiateStripePaymentIntent } from "@/lib/paymentsv2/stripe";
import { createPaypalOrder } from "@/lib/paymentsv2/paypal";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { rateLimitAsync, TIER_LIMITS } from "@/lib/rate-limit";
import { getAuthSession } from "@/lib/auth";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const initiateGatewaySchema = z
  .object({
    companyId: objectIdSchema.optional(),
    order: z.any().optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().optional(),
    mpesaPhone: z.string().trim().optional(),
  })
  .passthrough();

export async function POST(req: Request, { params }: { params: { gateway: string } }) {
  const session = await getAuthSession().catch(() => null);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const allowed = await rateLimitAsync(
    `pay_initiate:${ip}`,
    TIER_LIMITS.checkout.limit,
    TIER_LIMITS.checkout.windowMs,
  );
  if (!allowed) {
    return NextResponse.json({ success: false, error: "Too many payment requests" }, { status: 429 });
  }

  const { gateway } = params;
  const parsedBody = await parseJsonBody(req, initiateGatewaySchema);
  if (!parsedBody.success) {
    return parsedBody.response;
  }
  const { companyId, order: clientOrder, orderId: rawOrderId, trackingNumber: rawTracking, email, phone, mpesaPhone } = parsedBody.data as any;

  // Authoritative DB order lookup — NEVER trust client-supplied order totals or status
  const lookupOrderId = rawOrderId || clientOrder?.id;
  const lookupTracking = rawTracking || clientOrder?.trackingNumber;
  const dbOrder = await prisma.customerOrder.findFirst({
    where: lookupOrderId && /^[0-9a-fA-F]{24}$/.test(String(lookupOrderId))
      ? { id: String(lookupOrderId) }
      : lookupTracking
        ? { trackingNumber: String(lookupTracking) }
        : { id: "000000000000000000000000" },
  });

  if (!dbOrder) {
    return NextResponse.json(
      { success: false, error: "Authoritative order not found. Create an order before initiating payment." },
      { status: 404 }
    );
  }
  if (dbOrder.paymentStatus === "COMPLETED" || dbOrder.status === "PAID") {
    return NextResponse.json({ success: false, error: "Order is already paid." }, { status: 409 });
  }

  const order = dbOrder;
  const authoritativeCompanyId = dbOrder.companyId || companyId;
  const gwUpper = gateway.toUpperCase() as PaymentProvider;

  try {
    const resolved = await resolvePaymentConfiguration({
      purpose: "ORDER",
      provider: gwUpper === ("GHUBA" as any) ? "PAYSTACK" : gwUpper,
      storeId: authoritativeCompanyId,
    });

    switch (gateway.toLowerCase()) {
      case "ghuba":
      case "paystack": {
        const resp = await initiatePaystackPayment(order, email, resolved.credentials as any);
        return NextResponse.json({
          success: true,
          provider: "paystack",
          ownership: resolved.ownership,
          credentialSource: resolved.credentialSource,
          response: resp,
        });
      }
      case "mpesa": {
        const rawNumber = mpesaPhone ?? phone;
        const normalized = normalizePhoneNumber(rawNumber);
        if (!normalized) {
          return NextResponse.json({ success: false, error: "Valid M-Pesa phone number required" }, { status: 400 });
        }
        const resp = await initiateMpesaPayment(order, normalized, resolved.credentials as any);
        return NextResponse.json({
          success: true,
          provider: "mpesa",
          ownership: resolved.ownership,
          credentialSource: resolved.credentialSource,
          response: resp,
        });
      }
      case "stripe": {
        const resp = await initiateStripePaymentIntent(order, resolved.credentials);
        return NextResponse.json({
          success: true,
          provider: "stripe",
          ownership: resolved.ownership,
          credentialSource: resolved.credentialSource,
          response: resp,
        });
      }
      case "paypal": {
        const resp = await createPaypalOrder(order, resolved.credentials);
        return NextResponse.json({
          success: true,
          provider: "paypal",
          ownership: resolved.ownership,
          credentialSource: resolved.credentialSource,
          response: resp,
        });
      }
      case "till":
      case "mpesatill": {
        const safeCreds = resolved.credentials as any;
        return NextResponse.json({
          success: true,
          provider: "till",
          ownership: resolved.ownership,
          credentialSource: resolved.credentialSource,
          tillNumber: safeCreds?.tillNumber || safeCreds?.shortcode || null,
        });
      }
      default:
        return NextResponse.json({ success: false, error: "Unsupported provider" }, { status: 400 });
    }
  } catch (err: any) {
    console.error("[PAYMENT_INITIATE_ERROR]", err);
    return NextResponse.json({ success: false, error: "Payment initiation failed" }, { status: 500 });
  }
}
