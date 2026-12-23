/**
 * lib/subscriptions/platformPurchase.ts
 *
 * A store buying a platform plan. The plan it pays for is kept on the payment and moves to the
 * subscription only when the payment is confirmed.
 */
import prisma from "@/server/db/prismadb";
import { isPlatformPlan } from "@/lib/subscriptions/approval";

export interface PlatformPurchase {
  companyId: string;
  userId: string;
  planId: string;
  billingCycle: string;
  price: number;
  gateway: string;
  gatewayRef: string;
  gatewayMessage: string;
}

/** Records a payment that has been requested but not received. */
export async function startPlatformPurchase(p: PlatformPurchase) {
  const candidates = await prisma.subscriptionCompany.findMany({
    where: { companyId: p.companyId, status: { in: ["PENDING", "ACTIVE", "AWAITING_CONFIRMATION", "GRACE_PERIOD"] } },
    include: { plan: { select: { name: true, companyId: true } } },
    orderBy: { createdAt: "desc" },
  });
  // The store's customers have subscriptions here too. Those are on the store's own plans.
  const current = candidates.find((s) => isPlatformPlan(s.plan));

  const wanted = { planId: p.planId, billingCycle: p.billingCycle, amountPaid: p.price };
  const subscription = !current
    ? await prisma.subscriptionCompany.create({
        data: { companyId: p.companyId, userId: p.userId, ...wanted, currency: "KES", gateway: p.gateway, startedAt: new Date(), status: "PENDING" },
      })
    : current.status === "PENDING"
      ? await prisma.subscriptionCompany.update({ where: { id: current.id }, data: { ...wanted, gateway: p.gateway } })
      : current;

  const payment = await prisma.subscriptionPayment.create({
    data: {
      subscription: { connect: { id: subscription.id } },
      amount: p.price,
      currency: "KES",
      gateway: p.gateway,
      gatewayRef: p.gatewayRef,
      gatewayMessage: p.gatewayMessage,
      status: "PENDING",
      type: "INITIAL",
      meta: { purchase: wanted },
    },
  });
  return { subscription, payment };
}

/** What a confirmed payment changes on its subscription. Empty for payments that carry no purchase. */
export function purchasedPlan(payment?: { meta?: unknown } | null): {
  planId?: string;
  billingCycle?: string;
  amountPaid?: number;
} {
  const purchase = (payment?.meta as any)?.purchase;
  if (!purchase?.planId) return {};
  return { planId: purchase.planId, billingCycle: purchase.billingCycle, amountPaid: purchase.amountPaid };
}
