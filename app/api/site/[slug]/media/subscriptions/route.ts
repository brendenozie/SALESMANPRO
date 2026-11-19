import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { hasActiveMediaSubscription } from "@/lib/media/subscriptions";
import { getCompanyPaymentConfig } from "@/lib/paymentsv2/index";
import { initiateMpesaPayment } from "@/lib/paymentsv2/mpesa";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (_req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: {
        OR: [{ slug }, ...(isObjectId ? [{ id: slug }] : [])],
      },
      select: { id: true, currency: true, name: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });
    }

    const plans = await prisma.membershipPlan.findMany({
      take: 100,
      where: { companyId: company.id, hasDigitalAccess: true, isActive: true },
      orderBy: { price: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        interval: true,
        durationDays: true,
        features: true,
      },
    });

    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;
    const userEmail = session?.user?.email;
    const activeSubscription = await hasActiveMediaSubscription(company.id, {
      userId,
      userEmail,
    });

    return NextResponse.json({
      success: true,
      currency: company.currency || "KES",
      plans,
      activeSubscription,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to fetch subscription plans" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;
    const userEmail = session?.user?.email;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Please sign in to subscribe." },
        { status: 401 }
      );
    }

    const { slug } = await params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: {
        OR: [{ slug }, ...(isObjectId ? [{ id: slug }] : [])],
      },
      select: { id: true, currency: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { planId, phoneNumber, paymentMethod = "MPESA", reference } = body;

    if (!planId) {
      return NextResponse.json({ success: false, error: "planId is required" }, { status: 400 });
    }

    const plan = await prisma.membershipPlan.findFirst({
      where: { id: planId, companyId: company.id, hasDigitalAccess: true, isActive: true },
    });

    if (!plan) {
      return NextResponse.json({ success: false, error: "Subscription plan not found" }, { status: 404 });
    }

    const currency = company.currency || "KES";
    const normalizedMethod = String(paymentMethod).toUpperCase();
    let paymentStatus = "PENDING";
    let orderId = `SUB-${Date.now()}`;
    let mpesaResponse: any = null;

    if (plan.price <= 0) {
      paymentStatus = "COMPLETED";
    } else if (normalizedMethod === "MPESA") {
      if (!phoneNumber) {
        return NextResponse.json(
          { success: false, error: "Phone number is required for M-Pesa payment." },
          { status: 400 }
        );
      }

      const paymentConfig = await getCompanyPaymentConfig(company.id);
      if (
        !paymentConfig?.credentials ||
        (paymentConfig.provider !== "mpesa" && paymentConfig.provider !== "ghuba")
      ) {
        return NextResponse.json(
          { success: false, error: "M-Pesa payment gateway is not configured for this store." },
          { status: 400 }
        );
      }

      mpesaResponse = await initiateMpesaPayment(
        {
          id: plan.id,
          trackingNumber: `SUB-${Date.now().toString().slice(-6)}`,
          totalFinalPrice: plan.price,
        },
        phoneNumber,
        paymentConfig.credentials as any
      );

      const checkoutRequestId = mpesaResponse?.CheckoutRequestID || mpesaResponse?.MerchantRequestID;
      if (!checkoutRequestId) {
        return NextResponse.json(
          {
            success: false,
            error: mpesaResponse?.CustomerMessage || "Failed to initiate M-Pesa STK push.",
          },
          { status: 402 }
        );
      }

      orderId = checkoutRequestId;
      paymentStatus = "PENDING";
    } else if (normalizedMethod === "PAYSTACK" || normalizedMethod === "CARD") {
      if (!reference) {
        return NextResponse.json(
          { success: false, error: "Payment reference is required." },
          { status: 400 }
        );
      }
      const paymentConfig = await getCompanyPaymentConfig(company.id);
      const secretKey =
        (paymentConfig?.credentials as any)?.secretKey || process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) {
        return NextResponse.json(
          { success: false, error: "Card verification gateway is not configured." },
          { status: 400 }
        );
      }

      const verifyRes = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        { headers: { Authorization: `Bearer ${secretKey}` } }
      );
      const verifyJson = await verifyRes.json().catch(() => null);
      if (!verifyRes.ok || verifyJson?.data?.status !== "success") {
        return NextResponse.json(
          { success: false, error: "Card payment could not be verified." },
          { status: 402 }
        );
      }
      if ((verifyJson.data.amount || 0) / 100 + 0.01 < plan.price) {
        return NextResponse.json(
          { success: false, error: "Verified payment amount is less than plan price." },
          { status: 402 }
        );
      }

      orderId = reference;
      paymentStatus = "COMPLETED";
    } else {
      return NextResponse.json(
        { success: false, error: `Unsupported payment method: ${paymentMethod}` },
        { status: 400 }
      );
    }

    const access = await prisma.contentAccess.create({
      data: {
        companyId: company.id,
        userId,
        customerId: userEmail || undefined,
        contentType: "MEDIA_SUBSCRIPTION",
        contentId: plan.id,
        amount: plan.price,
        currency,
        paymentMethod: normalizedMethod,
        paymentStatus,
        orderId,
      },
    });

    return NextResponse.json({
      success: true,
      active: paymentStatus === "COMPLETED",
      pending: paymentStatus === "PENDING",
      subscriptionId: access.id,
      planName: plan.name,
      checkoutRequestId: orderId,
      message:
        paymentStatus === "COMPLETED"
          ? `Subscribed to ${plan.name}.`
          : `M-Pesa prompt sent for ${plan.name}. Confirm on your phone to activate.`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to process subscription" },
      { status: 500 }
    );
  }
}
