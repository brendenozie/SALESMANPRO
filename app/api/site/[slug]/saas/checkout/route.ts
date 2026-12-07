import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { computeRenewalDate } from "@/lib/subscriptions/subscription-plans";

const saasCheckoutSchema = z.object({
  planId: objectIdSchema.optional(),
  retryPaymentId: objectIdSchema.optional(),
  billingCycle: z.enum(["MONTHLY", "ANNUALLY"]).default("MONTHLY"),
  paymentMethod: z.enum(["TRIAL", "MPESA", "CARD", "PAYSTACK"]).default("TRIAL"),
  phoneNumber: z.string().trim().optional(),
});

function buildInitialLicense(appName: string, seatLimit = 5) {
  return {
    id: crypto.randomUUID(),
    key: `sp_live_${crypto.randomBytes(16).toString("hex")}`,
    appId: null,
    appName,
    seatLimit,
    seatsUsed: 1,
    apiCallsThisMonth: 0,
    status: "ACTIVE",
    issuedAt: new Date().toISOString(),
    lastUsedAt: null,
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const session = await getAuthSession();
  const userId = (session?.user as any)?.id;
  if (!userId) {
    return NextResponse.json(
      { success: false, message: "Please sign in to subscribe." },
      { status: 401 },
    );
  }

  const { slug } = await context.params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) {
    return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
  }

  const parsed = await parseJsonBody(request, saasCheckoutSchema);
  if (!parsed.success) return parsed.response;

  const { planId, retryPaymentId, billingCycle, paymentMethod, phoneNumber } = parsed.data;
  const now = new Date();

  try {
    // Case A: Retry an existing failed/pending subscription payment
    if (retryPaymentId) {
      const existingPayment = await prisma.subscriptionPayment.findUnique({
        where: { id: retryPaymentId },
        include: { subscription: { include: { plan: true } } },
      });

      if (!existingPayment || existingPayment.subscription.userId !== userId) {
        return NextResponse.json({ success: false, message: "Payment record not found" }, { status: 404 });
      }

      const sub = existingPayment.subscription;
      const meta = { ...((sub.meta as Record<string, any>) || {}) };
      const licenses = Array.isArray(meta.licenses) ? [...meta.licenses] : [];
      if (licenses.length === 0) {
        licenses.push(buildInitialLicense(sub.plan?.name || `${company.name} App`));
      }

      await prisma.subscriptionCompany.update({
        where: { id: sub.id },
        data: {
          gateway: paymentMethod,
          meta: { ...meta, licenses },
        },
      });

      await prisma.subscriptionPayment.update({
        where: { id: existingPayment.id },
        data: {
          status: "PENDING",
          gateway: paymentMethod,
          gatewayMessage: `Retry initiated via ${paymentMethod}${phoneNumber ? ` (${phoneNumber})` : ""}`,
        },
      });

      return NextResponse.json({
        success: true,
        status: "PENDING",
        subscriptionId: sub.id,
        licenseProvisioned: true,
        message: "Payment retry submitted. Your license key is ready in your portal.",
        redirectUrl: `/site/${slug}/saas/profile`,
      });
    }

    // Case B: New subscription checkout for a plan
    if (!planId) {
      return NextResponse.json({ success: false, message: "planId is required" }, { status: 400 });
    }

    const plan = await prisma.plan.findFirst({
      where: { id: planId, companyId: company.id, status: "ACTIVE" },
    });

    if (!plan) {
      return NextResponse.json({ success: false, message: "Plan not found" }, { status: 404 });
    }

    const price =
      billingCycle === "ANNUALLY"
        ? plan.priceAnnually ?? (plan.priceMonthly ?? 0) * 12
        : plan.priceMonthly ?? plan.price ?? 0;
    const currency = plan.currency || company.currency || "KES";
    const isTrial = paymentMethod === "TRIAL" || price === 0;
    const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const renewalDate = isTrial ? trialEnd : computeRenewalDate(billingCycle, now);

    const initialLicense = buildInitialLicense(plan.name);

    const subscription = await prisma.subscriptionCompany.create({
      data: {
        userId,
        companyId: company.id,
        planId: plan.id,
        billingCycle,
        amountPaid: isTrial ? 0 : price,
        currency,
        status: isTrial ? "TRIALING" : "AWAITING_CONFIRMATION",
        startedAt: now,
        renewalDate,
        ...(isTrial ? { trialEndsAt: trialEnd } : {}),
        gateway: paymentMethod,
        meta: {
          licenses: [initialLicense],
          checkoutInitiatedAt: now.toISOString(),
        },
      },
    });

    if (!isTrial) {
      await prisma.subscriptionPayment.create({
        data: {
          subscriptionId: subscription.id,
          amount: price,
          currency,
          status: "PENDING",
          type: "INITIAL",
          gateway: paymentMethod,
          gatewayMessage: `Checkout initiated via ${paymentMethod}${phoneNumber ? ` (${phoneNumber})` : ""}`,
        },
      });
    }

    return NextResponse.json(
      {
        success: true,
        status: subscription.status,
        subscriptionId: subscription.id,
        licenseKey: initialLicense.key,
        message: isTrial
          ? "14-day free trial activated and license key provisioned!"
          : "Subscription checkout initiated. Awaiting payment confirmation.",
        redirectUrl: `/site/${slug}/saas/profile`,
      },
      { status: 201 },
    );
  } catch (error: any) {
    console.error("[SAAS_CHECKOUT_ERROR]", error);
    return NextResponse.json(
      { success: false, message: "Failed to process SaaS checkout" },
      { status: 500 },
    );
  }
}
