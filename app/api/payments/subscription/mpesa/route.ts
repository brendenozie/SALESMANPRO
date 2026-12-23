import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/payments/subscription/mpesa/route.ts
 *
 * Store Subscription Direct M-Pesa STK Push Initiation API.
 * Allows Store Admins / Tenants to pay for SalesmanPro SaaS subscriptions
 * via automated Safaricom Daraja STK Push using platform default credentials.
 */

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { sendMpesaStkPush } from "@/lib/payments/mpesa";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { LAUNCH_PACKAGES, launchBillingCycle } from "@/lib/subscriptions/subscription-plans";
import { resolveLaunchIncludedPlan } from "@/lib/subscriptions/launch-packages.server";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { startPlatformPurchase } from "@/lib/subscriptions/platformPurchase";
import { isPlatformPlan } from "@/lib/subscriptions/approval";
import { settleMpesaPayment } from "@/lib/subscriptions/settleMpesaPayment";
import { cacheGet, cacheSet } from "@/lib/cache";

const subMpesaSchema = z.object({
  companyId: objectIdSchema,
  planId: z.string().trim().min(1, "planId is required"),
  phone: z.string().trim().min(7, "phone is required").max(25),
  billingPeriod: z.string().trim().optional(),
});

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const session = await getAuthSession();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const parsedBody = await parseJsonBody(req, subMpesaSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { companyId, planId, phone, billingPeriod } = parsedBody.data;

    // 1. Validate company ownership
    const company = await prisma.company.findFirst({
      where: {
        id: companyId,
        OR: [
          { userId },
          { id: companyId }, // Allow team admins
        ],
      },
    });

    if (!company) {
      return NextResponse.json(
        { success: false, error: "Store/Company not found or access denied" },
        { status: 404 },
      );
    }

    // 2. Validate plan or assisted launch package
    const launchPkg = LAUNCH_PACKAGES.find((pkg) => pkg.id === planId);
    let plan = null;
    let price = 0;
    let actualPlanId: string | null = null;
    let txDesc = "";
    // cycle drives renewal on confirmation (see computeRenewalDate): LAUNCH:<pkg> grants the package's included months
    const cycle = launchPkg ? launchBillingCycle(launchPkg) : (billingPeriod || "MONTHLY").toUpperCase();

    if (launchPkg) {
      price = launchPkg.price;
      txDesc = `SalesmanPro ${launchPkg.name}`;
      plan = await resolveLaunchIncludedPlan();
      if (!plan) {
        return NextResponse.json(
          { success: false, error: "Starter Store plan is not configured; cannot sell launch package." },
          { status: 500 },
        );
      }
      actualPlanId = plan.id;
    } else {
      plan = await prisma.plan.findUnique({
        where: { id: planId },
      });
      if (!plan) {
        return NextResponse.json({ success: false, error: "Subscription plan not found" }, { status: 404 });
      }
      if (plan.companyId === companyId && !isPlatformPlan(plan)) {
        return NextResponse.json({ success: false, error: "Choose one of the platform's plans" }, { status: 400 });
      }
      price = plan.priceMonthly ?? plan.price ?? 0;
      if (cycle === "ANNUALLY" && plan.priceAnnually) {
        price = plan.priceAnnually;
      }
      actualPlanId = plan.id;
      txDesc = `SalesmanPro ${plan.name} Subscription`;
    }

    if (price <= 0) {
      return NextResponse.json({ success: false, error: "Invalid plan price" }, { status: 400 });
    }

    // 4. Normalize Safaricom Phone Number (07xx, 01xx, +254xx -> 254xxxxxxxxx)
    const normalizedPhone = normalizePhoneNumber(phone);
    if (!normalizedPhone || normalizedPhone.length < 12) {
      return NextResponse.json(
        { success: false, error: "Invalid Kenyan phone number for M-Pesa STK Push" },
        { status: 400 },
      );
    }

    // 5. Resolve platform payment credentials (always platform defaults for subscriptions)
    const config = await resolvePaymentConfiguration({
      purpose: "SUBSCRIPTION",
      provider: "MPESA",
    });

    const mpesaConfig = config.mpesa || (config.credentials as any);
    const callbackUrl =
      mpesaConfig.callbackUrl ||
      `${process.env.NEXT_PUBLIC_BASE_URL || "https://salesmanpro.store"}/api/subscriptions/mpesa/callback`;

    // 6. Send Safaricom STK Push
    const accountRef = launchPkg
      ? `LNCH-${company.slug || company.id.slice(-6)}`
      : `SUB-${company.slug || company.id.slice(-6)}`;
    const stkResponse = await sendMpesaStkPush({
      amount: Math.round(price),
      phone: normalizedPhone,
      accountReference: accountRef,
      transactionDesc: txDesc,
      callbackUrl,
      credentials: mpesaConfig,
    });

    if (!stkResponse?.CheckoutRequestID) {
      throw new Error(stkResponse?.ResponseDescription || "Safaricom Daraja rejected STK Push request");
    }

    const checkoutRequestId = stkResponse.CheckoutRequestID;

    // 7. Record the payment. The plan changes when the money is confirmed.
    const { subscription: subCompany, payment } = await startPlatformPurchase({
      companyId,
      userId,
      planId: actualPlanId!,
      billingCycle: cycle,
      price,
      gateway: "MPESA",
      gatewayRef: checkoutRequestId,
      gatewayMessage: `M-Pesa STK Push initiated to ${normalizedPhone}`,
    });

    return NextResponse.json({
      success: true,
      message: `M-Pesa STK push sent to ${normalizedPhone}. Please enter your M-Pesa PIN on your phone to complete your subscription.`,
      checkoutRequestId,
      subscriptionId: subCompany.id,
      paymentId: payment.id,
      amount: price,
      accountReference: accountRef,
    });
  } catch (err: any) {
    console.error("[SUBSCRIPTION_MPESA_STK_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to initiate M-Pesa subscription payment" },
      { status: 500 },
    );
  }
}

export async function GET(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const checkoutRequestId = searchParams.get("checkoutRequestId");
    const paymentId = searchParams.get("paymentId");
    const subscriptionId = searchParams.get("subscriptionId");

    if (!checkoutRequestId && !paymentId && !subscriptionId) {
      return NextResponse.json({ success: false, error: "Missing query parameter" }, { status: 400 });
    }

    const find = () => prisma.subscriptionPayment.findFirst({
      where: {
        OR: [
          ...(checkoutRequestId ? [{ gatewayRef: checkoutRequestId }] : []),
          ...(paymentId ? [{ id: paymentId }] : []),
          ...(subscriptionId ? [{ subscriptionId }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        subscription: {
          select: {
            id: true,
            status: true,
            companyId: true,
            planId: true,
            renewalDate: true,
          },
        },
      },
    });

    let payment = await find();
    // The callback normally answers first. If it has not, ask Safaricom, at most every 15 seconds.
    if (payment?.status === "PENDING" && Date.now() - payment.createdAt.getTime() > 45_000) {
      const key = `subscription:mpesa:check:${payment.id}`;
      if (!(await cacheGet(key).catch(() => null))) {
        await cacheSet(key, 1, 15).catch(() => {});
        await settleMpesaPayment(payment.id);
        payment = await prisma.subscriptionPayment.findUnique({ where: { id: payment.id }, include: { subscription: true } });
      }
    }

    if (!payment) {
      return NextResponse.json({ success: false, error: "Subscription payment not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      status: payment.status, // "PENDING" | "SUCCESS" | "FAILED"
      subscriptionStatus: payment.subscription?.status, // "ACTIVE" | "PENDING"
      amount: payment.amount,
      gateway: payment.gateway,
      message: payment.gatewayMessage,
      paidAt: payment.paidAt,
      subscriptionId: payment.subscriptionId,
      checkoutRequestId: payment.gatewayRef,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: "Failed to query subscription payment status" }, { status: 500 });
  }
}

