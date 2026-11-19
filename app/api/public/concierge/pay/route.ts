import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getLaunchPackage } from "@/lib/subscriptions/subscription-plans";
import { getPlatformMpesaCredentials, getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { sendMpesaStkPush } from "@/lib/payments/mpesa";
import { initializePaystackTransaction } from "@/lib/payments/paystack";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";

export const dynamic = "force-dynamic";

const initiateSetupPaySchema = z.object({
  packageId: z.string().trim().min(1, "packageId is required"),
  businessName: z.string().trim().min(1, "businessName is required"),
  name: z.string().trim().min(1, "name is required"),
  email: z.string().trim().email("Valid email is required"),
  phone: z.string().trim().min(7, "phone is required").max(25),
  mpesaPhone: z.string().trim().optional(),
  catalogUrl: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  paymentMethod: z.enum(["MPESA", "PAYSTACK"]),
});

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const parsed = await parseJsonBody(req, initiateSetupPaySchema);
    if (!parsed.success) return parsed.response;

    const {
      packageId,
      businessName,
      name,
      email,
      phone,
      mpesaPhone,
      catalogUrl,
      notes,
      paymentMethod,
    } = parsed.data;

    const pkg = getLaunchPackage(packageId);
    if (!pkg || pkg.price <= 0) {
      return NextResponse.json({ success: false, error: "Invalid setup package selected." }, { status: 400 });
    }

    if (paymentMethod === "MPESA") {
      const normalizedPhone = normalizePhoneNumber(mpesaPhone || phone);
      if (!normalizedPhone || !/^254\d{9}$/.test(normalizedPhone)) {
        return NextResponse.json(
          { success: false, error: "Please enter a valid Kenyan M-PESA phone number (e.g. 07XX XXX XXX)." },
          { status: 400 },
        );
      }

      const mpesaCreds = getPlatformMpesaCredentials();
      const callbackUrl =
        mpesaCreds.callbackUrl ||
        `${process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin}/api/mpesa/callback`;

      const stk = await sendMpesaStkPush({
        amount: Math.round(pkg.price),
        phone: normalizedPhone,
        accountReference: "SETUP-2H",
        transactionDesc: `2H Setup ${pkg.displayName}`,
        callbackUrl,
        credentials: mpesaCreds,
      });

      if (!stk?.CheckoutRequestID) {
        return NextResponse.json(
          {
            success: false,
            error: stk?.ResponseDescription || "M-PESA STK Push could not be initiated.",
          },
          { status: 502 },
        );
      }

      return NextResponse.json({
        success: true,
        provider: "MPESA",
        checkoutRequestId: stk.CheckoutRequestID,
        amount: pkg.price,
        currency: pkg.currency,
        phone: normalizedPhone,
        message: `M-PESA STK Push sent to ${normalizedPhone}. Enter your PIN on your phone to continue.`,
      });
    }

    // PAYSTACK Checkout
    const paystackCreds = getPlatformPaystackCredentials();
    const reference = `SETUP-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;

    const init = await initializePaystackTransaction({
      email,
      amount: pkg.price,
      currency: pkg.currency || "KES",
      reference,
      callbackUrl: `${origin}/setup-service`,
      metadata: {
        purpose: "ASSISTED_SETUP",
        packageId,
        businessName,
        name,
        email,
        phone,
        catalogUrl: catalogUrl || "",
        notes: notes || "",
      },
      credentials: paystackCreds,
    });

    return NextResponse.json({
      success: true,
      provider: "PAYSTACK",
      authorizationUrl: init.authorization_url,
      reference: init.reference,
      amount: pkg.price,
      currency: pkg.currency,
    });
  } catch (err: any) {
    console.error("[CONCIERGE_PAY_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to initiate setup payment." },
      { status: 500 },
    );
  }
}
