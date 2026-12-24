import prisma from "@/server/db/prismadb";

export interface ActiveMediaSubscriptionResult {
  active: boolean;
  planId?: string;
  planName?: string;
  expiresAt?: Date;
  subscriptionId?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

interface PaidPeriod {
  id: string;
  contentId: string;
  createdAt: Date;
}
interface PlanTerms {
  id: string;
  name: string;
  durationDays: number | null;
}

/**
 * When one member's access ends. Renewing early adds to the time already paid for; a payment made
 * after a gap starts from its own date.
 */
export function membershipOf(payments: PaidPeriod[], plans: Map<string, PlanTerms>, now = new Date()): ActiveMediaSubscriptionResult {
  let end = 0;
  let current: ActiveMediaSubscriptionResult = { active: false };
  for (const payment of [...payments].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const plan = plans.get(payment.contentId);
    if (!plan) continue;
    const start = Math.max(end, payment.createdAt.getTime());
    end = start + Math.max(1, plan.durationDays || 30) * DAY_MS;
    // The plan named is the one covering today; the end date covers everything paid for.
    if (start <= now.getTime() && end > now.getTime()) {
      current = { active: true, planId: plan.id, planName: plan.name, subscriptionId: payment.id };
    }
  }
  return end > now.getTime() ? { ...current, active: true, expiresAt: new Date(end) } : { active: false, expiresAt: end ? new Date(end) : undefined };
}

/**
 * Whether someone holds a paid-up membership of the store: a COMPLETED `MEDIA_SUBSCRIPTION` payment
 * for one of its plans with digital access, still within the plan's days.
 */
export async function hasActiveMediaSubscription(
  companyId: string | null | undefined,
  identity: { userId?: string | null; userEmail?: string | null }
): Promise<ActiveMediaSubscriptionResult> {
  if (!companyId) return { active: false };

  const orConditions: any[] = [];
  if (identity.userId) {
    orConditions.push({ userId: identity.userId }, { consumerId: identity.userId });
  }
  if (identity.userEmail) {
    orConditions.push({ customerId: identity.userEmail });
  }
  if (orConditions.length === 0) return { active: false };

  const payments = await prisma.contentAccess.findMany({
    where: {
      companyId,
      contentType: "MEDIA_SUBSCRIPTION",
      paymentStatus: "COMPLETED",
      OR: orConditions,
    },
    select: { id: true, contentId: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 60,
  });
  if (payments.length === 0) return { active: false };

  const plans = await prisma.membershipPlan.findMany({
    where: { id: { in: [...new Set(payments.map((p) => p.contentId))] }, companyId, hasDigitalAccess: true },
    select: { id: true, name: true, durationDays: true },
  });
  return membershipOf(payments, new Map(plans.map((p) => [p.id, p])));
}

/** People whose membership covers today. */
export async function countActiveMembers(companyId: string, now = new Date()): Promise<number> {
  const plans = await prisma.membershipPlan.findMany({
    where: { companyId, hasDigitalAccess: true },
    select: { id: true, name: true, durationDays: true },
  });
  if (plans.length === 0) return 0;
  const payments = await prisma.contentAccess.findMany({
    where: { companyId, contentType: "MEDIA_SUBSCRIPTION", paymentStatus: "COMPLETED" },
    select: { id: true, contentId: true, createdAt: true, userId: true, consumerId: true, customerId: true },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });
  const planMap = new Map(plans.map((p) => [p.id, p]));
  const byMember = new Map<string, typeof payments>();
  for (const p of payments) {
    const who = p.userId || p.consumerId || p.customerId || p.id;
    byMember.set(who, [...(byMember.get(who) || []), p]);
  }
  return [...byMember.values()].filter((mine) => membershipOf(mine, planMap, now).active).length;
}
