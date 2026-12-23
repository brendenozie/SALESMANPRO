import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { MembershipInterval } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const INTERVAL_DAYS: Record<string, number> = {
  DAILY: 1,
  WEEKLY: 7,
  MONTHLY: 30,
  QUARTERLY: 90,
  YEARLY: 365,
};

export const GET = withApiHandler(async (_request: Request, context: any) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const [plans, subAccesses, failedAccesses] = await Promise.all([
    prisma.membershipPlan.findMany({
      take: 100,
      where: { companyId, hasDigitalAccess: true },
      orderBy: { price: "asc" },
    }),
    prisma.contentAccess.findMany({
      take: 1000,
      where: {
        companyId,
        contentType: "MEDIA_SUBSCRIPTION",
        paymentStatus: "COMPLETED",
      },
      select: {
        id: true,
        contentId: true,
        amount: true,
        currency: true,
        createdAt: true,
        consumerId: true,
        userId: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.contentAccess.findMany({
      take: 25,
      where: {
        companyId,
        contentType: "MEDIA_SUBSCRIPTION",
        paymentStatus: "FAILED",
      },
      select: {
        id: true,
        contentId: true,
        amount: true,
        currency: true,
        createdAt: true,
        consumerId: true,
        userId: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const expiringSoon: Array<{
    id: string;
    planName: string;
    amount: number;
    currency: string;
    expiresAt: string;
    consumerId: string | null;
    userId: string | null;
  }> = [];

  let totalActive = 0;
  let totalExpiringSoon = 0;
  let totalExpired = 0;
  let totalMrr = 0;

  const formattedPlans = plans.map((plan) => {
    const durationDays = Math.max(1, plan.durationDays || 30);
    const durationMs = durationDays * 24 * 60 * 60 * 1000;
    const planAccesses = subAccesses.filter((a) => a.contentId === plan.id);
    let activeSubscribers = 0;
    let expiringSoonCount = 0;
    let expiredCount = 0;

    for (const a of planAccesses) {
      const expiresAtMs = a.createdAt.getTime() + durationMs;
      if (expiresAtMs > nowMs) {
        activeSubscribers += 1;
        if (expiresAtMs - nowMs <= sevenDaysMs) {
          expiringSoonCount += 1;
          if (expiringSoon.length < 15) {
            expiringSoon.push({
              id: a.id,
              planName: plan.name,
              amount: a.amount || plan.price,
              currency: a.currency || "KES",
              expiresAt: new Date(expiresAtMs).toISOString(),
              consumerId: a.consumerId,
              userId: a.userId,
            });
          }
        }
      } else {
        expiredCount += 1;
      }
    }

    const totalRevenue = planAccesses.reduce((sum, a) => sum + (a.amount || 0), 0);
    const mrr = Math.round(activeSubscribers * plan.price * (30 / durationDays));

    totalActive += activeSubscribers;
    totalExpiringSoon += expiringSoonCount;
    totalExpired += expiredCount;
    totalMrr += mrr;

    return {
      ...plan,
      activeSubscribers,
      expiringSoonCount,
      expiredCount,
      mrr,
      totalRevenue,
    };
  });

  const totalEver = totalActive + totalExpired;
  const renewalRatePct = totalEver > 0 ? Math.round((totalActive / totalEver) * 100) : null;

  return formatResponse(
    true,
    {
      plans: formattedPlans,
      summary: {
        activeSubscribers: totalActive,
        expiringSoonCount: totalExpiringSoon,
        expiredCount: totalExpired,
        totalMrr,
        renewalRatePct,
        failedCheckoutsCount: failedAccesses.length,
      },
      expiringSoon,
      failedCheckouts: failedAccesses.map((f) => ({
        id: f.id,
        planName: plans.find((p) => p.id === f.contentId)?.name || "Membership Pass",
        amount: f.amount || 0,
        currency: f.currency || "KES",
        createdAt: f.createdAt.toISOString(),
        consumerId: f.consumerId,
        userId: f.userId,
      })),
    },
    "Media subscription plans fetched",
    200
  );
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.view", "cms.publish", "finance.view"] });

export const POST = withApiHandler(async (request: Request, context: any) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    name,
    description,
    price,
    interval = "MONTHLY",
    durationDays,
    features = [],
  } = body;

  if (!name || typeof price !== "number" || price < 0) {
    return formatResponse(false, null, "Valid plan name and non-negative price are required", 400);
  }

  const upperInterval = String(interval).toUpperCase();
  const validInterval = (
    upperInterval in INTERVAL_DAYS ? upperInterval : "MONTHLY"
  ) as MembershipInterval;

  const resolvedDays =
    typeof durationDays === "number" && durationDays > 0
      ? durationDays
      : INTERVAL_DAYS[validInterval] || 30;

  const plan = await prisma.membershipPlan.create({
    data: {
      companyId,
      name: String(name).trim(),
      description: description ? String(description).trim() : null,
      price,
      interval: validInterval,
      durationDays: resolvedDays,
      hasGymAccess: false,
      hasClassAccess: false,
      hasDigitalAccess: true,
      features: Array.isArray(features) ? features.map(String) : [],
      isActive: true,
    },
  });

  return formatResponse(true, plan, "Media subscription plan created", 201);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });

export const PATCH = withApiHandler(async (request: Request, context: any) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { id, isActive, price, name, description, features } = body;

  if (!id) {
    return formatResponse(false, null, "Plan id is required", 400);
  }

  const existing = await prisma.membershipPlan.findFirst({
    where: { id, companyId, hasDigitalAccess: true },
  });

  if (!existing) {
    return formatResponse(false, null, "Subscription plan not found for this store", 404);
  }

  const updated = await prisma.membershipPlan.update({
    where: { id },
    data: {
      ...(typeof isActive === "boolean" ? { isActive } : {}),
      ...(typeof price === "number" && price >= 0 ? { price } : {}),
      ...(typeof name === "string" && name.trim() ? { name: name.trim() } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(Array.isArray(features) ? { features: features.map(String) } : {}),
    },
  });

  return formatResponse(true, updated, "Media subscription plan updated", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["cms.publish"] });
