import { MembershipInterval } from "@prisma/client";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { membershipOf } from "@/lib/media/subscriptions";
import { MEMBERSHIP, titleOf } from "@/lib/media/purchases";
import { refundedTotal, refundsOf } from "@/lib/media/refunds";
import { hasAnyPermission } from "@/lib/rbac";

const INTERVAL_DAYS: Record<MembershipInterval, number> = { DAILY: 1, WEEKLY: 7, MONTHLY: 30, QUARTERLY: 90, YEARLY: 365, CUSTOM: 30 };
const DAY_MS = 86_400_000;

const planFields = z.object({
  name: z.string().trim().min(1, "Enter a plan name.").max(120),
  description: z.string().trim().max(1000).nullish(),
  price: z.number().min(0).max(10_000_000),
  interval: z
    .string()
    .transform((v) => v.toUpperCase())
    .pipe(z.nativeEnum(MembershipInterval))
    .optional() as unknown as z.ZodType<MembershipInterval | undefined>,
  durationDays: z.number().int().min(1).max(3660).nullish(),
  features: z.array(z.string().trim().max(200)).max(30).optional(),
});
const planUpdate = planFields.partial().extend({ id: z.string().max(64), isActive: z.boolean().optional() });

export const GET = withApiHandler(async (_request: Request, context: any) => {
  const companyId = context.companyId;
  const [plans, payments, unpaid, sales] = await Promise.all([
    prisma.membershipPlan.findMany({ take: 100, where: { companyId, hasDigitalAccess: true }, orderBy: { price: "asc" } }),
    prisma.contentAccess.findMany({
      take: 5000,
      where: { companyId, contentType: MEMBERSHIP, paymentStatus: "COMPLETED" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.contentAccess.findMany({
      take: 25,
      where: { companyId, contentType: MEMBERSHIP, paymentStatus: "FAILED" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.contentAccess.findMany({
      take: 50,
      where: { companyId, paymentStatus: { in: ["COMPLETED", "REFUNDED"] }, amount: { gt: 0 } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const now = Date.now();
  const planMap = new Map(plans.map((p) => [p.id, p]));
  // One person may have paid many times. Count people, not payments.
  const byMember = new Map<string, typeof payments>();
  for (const p of payments) {
    const who = p.userId || p.consumerId || p.customerId || p.id;
    byMember.set(who, [...(byMember.get(who) || []), p]);
  }
  const people = await prisma.user.findMany({
    where: { id: { in: [...new Set([...payments, ...unpaid, ...sales].map((p) => p.userId).filter((x): x is string => Boolean(x)))].slice(0, 2000) } },
    select: { id: true, name: true, email: true },
  });
  const personOf = new Map(people.map((u) => [u.id, u]));
  const nameOf = (p: { userId: string | null; customerId: string | null }) =>
    personOf.get(p.userId || "")?.name || personOf.get(p.userId || "")?.email || p.customerId || "Customer";

  // The same item sells many times. Look each title up once.
  const titles = new Map<string, string>();
  await Promise.all([...new Map(sales.map((s) => [s.contentId, s])).values()].map(async (s) => titles.set(s.contentId, await titleOf(s))));

  const members = [...byMember.values()].map((mine) => {
    const state = membershipOf(mine, planMap);
    const latest = mine[0];
    const plan = planMap.get(state.planId || latest.contentId);
    return {
      id: latest.id,
      userId: latest.userId,
      name: nameOf(latest),
      email: personOf.get(latest.userId || "")?.email || latest.customerId || "",
      planId: plan?.id || latest.contentId,
      planName: plan?.name || "Membership",
      amount: latest.amount,
      currency: latest.currency,
      active: state.active,
      expiresAt: state.expiresAt?.toISOString() || null,
      endsSoon: Boolean(state.active && state.expiresAt && state.expiresAt.getTime() - now <= 7 * DAY_MS),
    };
  });

  const formattedPlans = plans.map((plan) => {
    const mine = members.filter((m) => m.planId === plan.id);
    const active = mine.filter((m) => m.active);
    return {
      ...plan,
      activeSubscribers: active.length,
      expiringSoonCount: active.filter((m) => m.endsSoon).length,
      expiredCount: mine.length - active.length,
      mrr: Math.round(active.length * plan.price * (30 / Math.max(1, plan.durationDays || 30))),
      totalRevenue: payments.filter((p) => p.contentId === plan.id).reduce((sum, p) => sum + p.amount, 0),
    };
  });
  const active = members.filter((m) => m.active);

  return formatResponse(true, {
    plans: formattedPlans,
    summary: {
      activeSubscribers: active.length,
      expiringSoonCount: active.filter((m) => m.endsSoon).length,
      expiredCount: members.length - active.length,
      totalMrr: formattedPlans.reduce((sum, p) => sum + p.mrr, 0),
      renewalRatePct: members.length > 0 ? Math.round((active.length / members.length) * 100) : null,
      failedCheckoutsCount: unpaid.length,
    },
    members: members.sort((a, b) => Number(b.active) - Number(a.active) || (a.expiresAt || "").localeCompare(b.expiresAt || "")).slice(0, 200),
    expiringSoon: active.filter((m) => m.endsSoon).slice(0, 15),
    canRefund: hasAnyPermission(context.authContext, ["finance.transactions", "orders.refund"]),
    recentSales: sales.map((s) => ({
      id: s.id,
      buyer: nameOf(s),
      contentType: s.contentType,
      contentId: s.contentId,
      title: titles.get(s.contentId) || "Item",
      status: s.paymentStatus,
      refunded: refundedTotal(refundsOf(s)),
      amount: s.amount,
      currency: s.currency,
      paymentMethod: s.paymentMethod,
      createdAt: s.createdAt.toISOString(),
    })),
    failedCheckouts: unpaid.map((f) => ({
      id: f.id,
      planName: planMap.get(f.contentId)?.name || "Membership",
      name: nameOf(f),
      amount: f.amount,
      currency: f.currency,
      createdAt: f.createdAt.toISOString(),
    })),
  }, "Media subscription plans fetched", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish", "finance.view"] });

export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, planFields);
  if (!parsed.success) return parsed.response;
  const { name, description, price, interval = "MONTHLY", durationDays, features } = parsed.data;
  const plan = await prisma.membershipPlan.create({
    data: {
      companyId: context.companyId,
      name,
      description: description || null,
      price,
      interval,
      durationDays: durationDays || INTERVAL_DAYS[interval] || 30,
      hasGymAccess: false,
      hasClassAccess: false,
      hasDigitalAccess: true,
      features: (features || []).filter(Boolean),
      isActive: true,
    },
  });
  return formatResponse(true, plan, "Media subscription plan created", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });

export const PATCH = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, planUpdate);
  if (!parsed.success) return parsed.response;
  const { id, isActive, price, name, description, features } = parsed.data;
  const existing = await prisma.membershipPlan.findFirst({ where: { id, companyId: context.companyId, hasDigitalAccess: true }, select: { id: true } });
  if (!existing) return formatResponse(false, null, "Subscription plan not found for this store", 404);
  // The length is fixed once sold: members keep the time they paid for.
  const updated = await prisma.membershipPlan.update({
    where: { id },
    data: { isActive, price, name, description, features: features?.filter(Boolean) },
  });
  return formatResponse(true, updated, "Media subscription plan updated", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });
