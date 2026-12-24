import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { authOptions } from "@/lib/auth";
import { parseJsonBody } from "@/lib/api/parseBody";
import { findCompanyCached } from "@/lib/company-fetcher";
import { MEMBERSHIP, PurchaseError, startPurchase } from "@/lib/media/purchases";
import { hasActiveMediaSubscription } from "@/lib/media/subscriptions";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const subscribeSchema = z.object({
  planId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Choose a plan."),
  phoneNumber: z.string().max(40).nullish(),
  paymentMethod: z.string().max(40).nullish(),
  reference: z.string().max(200).nullish(),
});

const limited = (req: NextRequest) => {
  const ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  return rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)
    ? null
    : NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
};

/** The store's plans, and the signed-in person's membership. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const refused = limited(req);
  if (refused) return refused;
  try {
    const { slug } = await params;
    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });

    const plans = await prisma.membershipPlan.findMany({
      take: 100,
      where: { companyId: company.id, hasDigitalAccess: true, isActive: true },
      orderBy: { price: "asc" },
      select: { id: true, name: true, description: true, price: true, interval: true, durationDays: true, features: true },
    });
    const viewer = (await getServerSession(authOptions))?.user as any;
    const [activeSubscription, lastPayment] = await Promise.all([
      hasActiveMediaSubscription(company.id, { userId: viewer?.id, userEmail: viewer?.email }),
      viewer?.id
        ? prisma.contentAccess.findFirst({
            where: { companyId: company.id, userId: viewer.id, contentType: MEMBERSHIP, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } },
            orderBy: { createdAt: "desc" },
            select: { id: true, paymentStatus: true },
          })
        : null,
    ]);
    return NextResponse.json({
      success: true,
      currency: company.currency || "KES",
      plans,
      activeSubscription,
      paymentStatus: lastPayment?.paymentStatus || null,
      lastPaymentId: lastPayment?.id || null,
    });
  } catch (error: any) {
    console.error("[MEDIA_PLANS]", error);
    return NextResponse.json({ success: false, error: "Failed to fetch subscription plans" }, { status: 500 });
  }
}

/** Joins a plan, or renews it: time already paid for is kept. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const refused = limited(req);
  if (refused) return refused;
  try {
    const viewer = (await getServerSession(authOptions))?.user as any;
    if (!viewer?.id) return NextResponse.json({ success: false, error: "Please sign in to subscribe." }, { status: 401 });

    const { slug } = await params;
    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });
    const parsed = await parseJsonBody(req, subscribeSchema);
    if (!parsed.success) return parsed.response;

    const plan = await prisma.membershipPlan.findFirst({
      where: { id: parsed.data.planId, companyId: company.id, hasDigitalAccess: true, isActive: true },
    });
    if (!plan) return NextResponse.json({ success: false, error: "Subscription plan not found" }, { status: 404 });
    // A free plan would otherwise stack up for ever with every click.
    if (plan.price <= 0 && (await hasActiveMediaSubscription(company.id, { userId: viewer.id, userEmail: viewer.email })).active) {
      return NextResponse.json({ success: true, active: true, pending: false, planName: plan.name, message: "Your membership is already active." });
    }

    const method = String(parsed.data.paymentMethod || "MPESA").toUpperCase();
    const payment = await startPurchase({
      companyId: company.id,
      buyer: viewer,
      contentType: MEMBERSHIP,
      contentId: plan.id,
      title: plan.name,
      price: plan.price,
      currency: company.currency || "KES",
      method: method === "PAYSTACK" ? "CARD" : method,
      phoneNumber: parsed.data.phoneNumber || undefined,
      reference: parsed.data.reference || undefined,
    });
    const active = payment.paymentStatus === "COMPLETED";
    return NextResponse.json({
      success: true,
      active,
      pending: !active,
      subscriptionId: payment.id,
      planName: plan.name,
      checkoutRequestId: payment.orderId,
      message: active ? `Subscribed to ${plan.name}.` : `M-Pesa prompt sent for ${plan.name}. Confirm on your phone to activate.`,
    });
  } catch (error: any) {
    if (error instanceof PurchaseError) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    console.error("[MEDIA_SUBSCRIBE]", error);
    return NextResponse.json({ success: false, error: "We could not start the payment. Please try again." }, { status: 500 });
  }
}
