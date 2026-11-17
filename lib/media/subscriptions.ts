import prisma from "@/server/db/prismadb";

export interface ActiveMediaSubscriptionResult {
  active: boolean;
  planId?: string;
  planName?: string;
  expiresAt?: Date;
  subscriptionId?: string;
}

/**
 * Checks whether a user/consumer holds an active recurring media subscription
 * (MembershipPlan with hasDigitalAccess = true + COMPLETED ContentAccess record
 * within the plan's durationDays window).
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

  if (orConditions.length === 0) {
    return { active: false };
  }

  const subRecords = await prisma.contentAccess.findMany({
    where: {
      companyId,
      contentType: "MEDIA_SUBSCRIPTION",
      paymentStatus: "COMPLETED",
      OR: orConditions,
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  if (subRecords.length === 0) {
    return { active: false };
  }

  const planIds = Array.from(new Set(subRecords.map((s) => s.contentId)));
  const plans = await prisma.membershipPlan.findMany({
    where: {
      id: { in: planIds },
      companyId,
      hasDigitalAccess: true,
    },
    select: { id: true, name: true, durationDays: true },
  });

  const planMap = new Map(plans.map((p) => [p.id, p]));
  const nowMs = Date.now();

  for (const record of subRecords) {
    const plan = planMap.get(record.contentId);
    if (!plan) continue;
    const durationMs = Math.max(1, plan.durationDays || 30) * 24 * 60 * 60 * 1000;
    const expiresAt = new Date(record.createdAt.getTime() + durationMs);
    if (expiresAt.getTime() > nowMs) {
      return {
        active: true,
        planId: plan.id,
        planName: plan.name,
        expiresAt,
        subscriptionId: record.id,
      };
    }
  }

  return { active: false };
}
