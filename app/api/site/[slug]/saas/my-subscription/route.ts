import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { isPlatformPlan, PLATFORM_APPROVAL_ONLY } from "@/lib/subscriptions/approval";

const selfServiceActionSchema = z.object({
  subscriptionId: objectIdSchema,
  action: z.enum(["SWITCH_PLAN", "RETRY_PAYMENT", "CANCEL_AT_PERIOD_END"]),
  targetPlanId: objectIdSchema.optional(),
  billingCycle: z.enum(["MONTHLY", "ANNUALLY"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const session = await getAuthSession();
  const userId = (session?.user as any)?.id;
  if (!userId) {
    return NextResponse.json({ success: false, message: "Authentication required" }, { status: 401 });
  }

  const { slug } = await context.params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) {
    return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
  }

  const [subscriptions, plans, invoices] = await Promise.all([
    prisma.subscriptionCompany.findMany({
      where: {
        userId,
        OR: [{ companyId: company.id }, { plan: { is: { companyId: company.id } } }],
      },
      include: {
        plan: { select: { id: true, name: true, priceMonthly: true, priceAnnually: true, currency: true } },
        payments: { orderBy: { createdAt: "desc" }, take: 20 },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.plan.findMany({
      where: { companyId: company.id, status: "ACTIVE" },
      orderBy: { priceMonthly: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        priceMonthly: true,
        priceAnnually: true,
        currency: true,
        features: true,
      },
    }),
    prisma.invoice.findMany({
      where: {
        companyId: company.id,
        ...(session?.user?.email ? { customerEmail: session.user.email } : {}),
      },
      orderBy: { issueDate: "desc" },
      take: 20,
      select: {
        id: true,
        invoiceNumber: true,
        amount: true,
        amountDue: true,
        currency: true,
        status: true,
        dueDate: true,
        issueDate: true,
      },
    }),
  ]);

  const licenses = subscriptions.flatMap((s) => {
    const meta = (s.meta as Record<string, any>) || {};
    const list = Array.isArray(meta.licenses) ? meta.licenses : [];
    return list.map((lic: any) => ({
      ...lic,
      subscriptionId: s.id,
      planName: s.plan?.name || "Plan",
    }));
  });

  const payments = subscriptions.flatMap((s) =>
    (s.payments || []).map((p) => ({
      id: p.id,
      subscriptionId: s.id,
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      type: p.type,
      gateway: p.gateway,
      gatewayMessage: p.gatewayMessage,
      paidAt: p.paidAt?.toISOString() || null,
      createdAt: p.createdAt.toISOString(),
    })),
  );

  return NextResponse.json({
    success: true,
    data: {
      currency: company.currency || "KES",
      subscriptions: subscriptions.map((s) => ({
        id: s.id,
        status: s.status,
        billingCycle: s.billingCycle,
        amountPaid: s.amountPaid || 0,
        currency: s.currency || company.currency || "KES",
        startedAt: s.startedAt.toISOString(),
        renewalDate: s.renewalDate?.toISOString() || null,
        trialEndsAt: s.trialEndsAt?.toISOString() || null,
        gracePeriodEndsAt: s.gracePeriodEndsAt?.toISOString() || null,
        cancelAtPeriodEnd: s.cancelAtPeriodEnd,
        plan: s.plan,
      })),
      plans,
      licenses,
      payments,
      invoices: invoices.map((inv) => ({
        ...inv,
        dueDate: inv.dueDate.toISOString(),
        issueDate: inv.issueDate.toISOString(),
      })),
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const session = await getAuthSession();
  const userId = (session?.user as any)?.id;
  if (!userId) {
    return NextResponse.json({ success: false, message: "Authentication required" }, { status: 401 });
  }

  const { slug } = await context.params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) {
    return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
  }

  const parsed = await parseJsonBody(request, selfServiceActionSchema);
  if (!parsed.success) return parsed.response;

  const { subscriptionId, action, targetPlanId, billingCycle } = parsed.data;

  const sub = await prisma.subscriptionCompany.findUnique({
    where: { id: subscriptionId },
    include: { plan: true },
  });

  if (!sub || sub.userId !== userId) {
    return NextResponse.json({ success: false, message: "Subscription not found" }, { status: 404 });
  }

  if (action === "CANCEL_AT_PERIOD_END") {
    const updated = await prisma.subscriptionCompany.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: true },
    });
    return NextResponse.json({
      success: true,
      message: "Subscription will cancel at the end of the current billing period.",
      data: updated,
    });
  }

  if (action === "RETRY_PAYMENT") {
    const amount = sub.amountPaid || sub.plan?.priceMonthly || 0;
    const payment = await prisma.subscriptionPayment.create({
      data: {
        subscriptionId: sub.id,
        amount,
        currency: sub.currency || company.currency || "KES",
        status: "PENDING",
        type: "RENEWAL",
        gateway: sub.gateway || "MPESA",
        gatewayMessage: "Customer-initiated payment retry",
      },
    });
    return NextResponse.json({
      success: true,
      message: "Payment retry initiated. Complete payment at checkout to restore immediate access.",
      checkoutUrl: `/site/${slug}/saas/checkout?plan=${sub.planId || ""}&retryPaymentId=${payment.id}`,
    });
  }

  if (action === "SWITCH_PLAN") {
    if (!targetPlanId) {
      return NextResponse.json({ success: false, message: "targetPlanId is required" }, { status: 400 });
    }
    const targetPlan = await prisma.plan.findFirst({
      where: { id: targetPlanId, companyId: company.id, status: "ACTIVE" },
    });
    if (!targetPlan) {
      return NextResponse.json({ success: false, message: "Target plan not found" }, { status: 404 });
    }
    // A platform plan changes with a payment or a super admin, not by request.
    if (isPlatformPlan(sub.plan) || isPlatformPlan(targetPlan)) {
      return NextResponse.json({ success: false, message: PLATFORM_APPROVAL_ONLY }, { status: 403 });
    }

    const cycle = billingCycle || (sub.billingCycle as "MONTHLY" | "ANNUALLY") || "MONTHLY";
    const targetPrice =
      cycle === "ANNUALLY"
        ? targetPlan.priceAnnually ?? (targetPlan.priceMonthly ?? 0) * 12
        : targetPlan.priceMonthly ?? targetPlan.price ?? 0;

    const updated = await prisma.subscriptionCompany.update({
      where: { id: sub.id },
      data: {
        planId: targetPlan.id,
        billingCycle: cycle,
        amountPaid: targetPrice,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Switched to ${targetPlan.name} (${cycle.toLowerCase()}).`,
      data: updated,
    });
  }

  return NextResponse.json({ success: false, message: "Unsupported action" }, { status: 400 });
}
