import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { SubscriptionStatus } from "@prisma/client";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { mayDecideSubscription, PLATFORM_APPROVAL_ONLY } from "@/lib/subscriptions/approval";

const createSubscriptionSchema = z.object({
  userId: objectIdSchema,
  companyId: objectIdSchema.optional(),
  planId: objectIdSchema,
  billingCycle: z.enum(["MONTHLY", "ANNUALLY"]).default("MONTHLY"),
  amountPaid: z.coerce.number().min(0),
  currency: z.string().trim().optional(),
  gateway: z.string().trim().optional().nullable(),
  gatewayRef: z.string().trim().optional().nullable(),
  startDate: z.string().optional().nullable(),
  renewalDate: z.string().optional().nullable(),
  trialEndsAt: z.string().optional().nullable(),
  status: z.string().optional(),
  metadata: z.any().optional(),
});

async function handleGET(request: Request, context: any) {
  try {
    const { searchParams } = new URL(request.url);
    const role = String(context.user?.role || "").toUpperCase();

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const perPage = clampLimit(searchParams.get("perPage"), 10, 100);
    const skip = (page - 1) * perPage;

    const requestedCompanyId = searchParams.get("companyId");
    const effectiveCompanyId =
      role === "SUPER_ADMIN" ? requestedCompanyId || undefined : context.companyId;

    if (role !== "SUPER_ADMIN" && !effectiveCompanyId) {
      return formatResponse(false, null, "Company scope is required", 400);
    }

    const planId = searchParams.get("planId");
    const status = searchParams.get("status");

    const where: any = {};
    if (effectiveCompanyId) {
      where.OR = [
        { companyId: effectiveCompanyId },
        { plan: { is: { companyId: effectiveCompanyId } } },
      ];
    }
    if (planId) where.planId = planId;
    if (status) where.status = status;

    const cacheKey = buildTenantCacheKey(effectiveCompanyId || "all", "subscriptions-companies", {
      page,
      perPage,
      status,
      planId,
    });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const [totalItems, subscriptions] = await Promise.all([
      prisma.subscriptionCompany.count({ where }),
      prisma.subscriptionCompany.findMany({
        skip,
        take: perPage,
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true, slug: true } },
          plan: { select: { id: true, name: true, priceMonthly: true, priceAnnually: true } },
          payments: {
            select: {
              id: true,
              amount: true,
              currency: true,
              status: true,
              type: true,
              paidAt: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const totalPages = Math.ceil(totalItems / perPage) || 1;
    const payload = {
      subscriptions,
      totalItems,
      totalPages,
      currentPage: page,
      perPage,
    };

    try {
      await cacheSet(cacheKey, payload, 60);
    } catch {}

    return formatResponse(true, payload, "Subscriptions fetched successfully", 200);
  } catch (error: any) {
    console.error("Error fetching subscriptions:", error);
    return formatResponse(false, null, "Failed to process subscription request", 500);
  }
}

async function handlePOST(request: Request, context: any) {
  try {
    const parsedBody = await parseJsonBody(request, createSubscriptionSchema);
    if (!parsedBody.success) return parsedBody.response;

    const role = String(context.user?.role || "").toUpperCase();
    const data = parsedBody.data;
    const effectiveCompanyId =
      role === "SUPER_ADMIN" ? data.companyId || context.companyId : context.companyId;

    if (!effectiveCompanyId) {
      return formatResponse(false, null, "Company scope is required", 400);
    }

    const plan = await prisma.plan.findUnique({
      where: { id: data.planId },
      select: { id: true, name: true, companyId: true, currency: true },
    });
    if (!plan) {
      return formatResponse(false, null, "Plan not found", 404);
    }
    if (!mayDecideSubscription({ role, companyId: context.companyId }, plan)) {
      return formatResponse(false, null, PLATFORM_APPROVAL_ONLY, 403);
    }

    const initialStatus = data.status || SubscriptionStatus.ACTIVE;
    const isPaidInitial = initialStatus === "ACTIVE" && data.amountPaid > 0;

    const subscription = await prisma.subscriptionCompany.create({
      data: {
        userId: data.userId,
        companyId: effectiveCompanyId,
        planId: data.planId,
        billingCycle: data.billingCycle,
        amountPaid: data.amountPaid,
        currency: data.currency || plan.currency || "KES",
        status: initialStatus,
        startedAt: data.startDate ? new Date(data.startDate) : new Date(),
        renewalDate: data.renewalDate ? new Date(data.renewalDate) : null,
        trialEndsAt: data.trialEndsAt ? new Date(data.trialEndsAt) : null,
        gateway: data.gateway || null,
        gatewaySubscriptionId: data.gatewayRef || null,
        meta: data.metadata || null,
      },
    });

    if (data.amountPaid > 0) {
      await prisma.subscriptionPayment.create({
        data: {
          subscriptionId: subscription.id,
          amount: data.amountPaid,
          currency: data.currency || plan.currency || "KES",
          status: isPaidInitial ? "SUCCESS" : "PENDING",
          type: "INITIAL",
          gateway: data.gateway || "MANUAL",
          gatewayRef: data.gatewayRef || null,
          paidAt: isPaidInitial ? new Date() : null,
          meta: data.metadata || null,
        },
      });
    }

    try {
      await cacheDel(`tenant:${effectiveCompanyId}:subscriptions-companies:*`);
      await cacheDel(`tenant:${effectiveCompanyId}:subscriptions:*`);
      await cacheDel(`tenant:${effectiveCompanyId}:saas-dashboard-v2:*`);
    } catch {}

    return formatResponse(true, subscription, "Subscription created successfully.", 201);
  } catch (error: any) {
    console.error("Error creating subscription:", error);
    return formatResponse(false, null, "Failed to process subscription request", 500);
  }
}

export const GET = withApiHandler(handleGET, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN", "FINANCE", "FINANCE_OFFICER"],
});

export const POST = withApiHandler(handlePOST, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["SUPER_ADMIN", "ADMIN"],
});
