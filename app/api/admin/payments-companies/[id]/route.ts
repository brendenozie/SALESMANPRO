import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { SubscriptionStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const adminPayloadSchema = z.object({}).passthrough();

async function handleGET(_: Request, context: any) {
  try {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    const cacheTenant = isSuperAdmin ? "super-admin" : context.companyId || "none";
    const cacheKey = buildTenantCacheKey(cacheTenant, "payments-companies", { id });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch {}

    const subscription = await prisma.subscriptionCompany.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true } },
        plan: true,
        payments: { orderBy: { paidAt: "desc" } },
      },
    });

    if (!subscription) {
      return formatResponse(false, null, "Subscription not found.", 404);
    }

    if (!isSuperAdmin && subscription.companyId !== context.companyId) {
      return formatResponse(false, null, "Access denied: Subscription belongs to another company", 403);
    }

    try {
      await cacheSet(cacheKey, subscription, 60);
    } catch {}

    return formatResponse(true, subscription);
  } catch (error: any) {
    console.error("[PAYMENTS_COMPANIES_ID_ERROR]", error);
    return formatResponse(false, null, "Failed to process payment request", 500);
  }
}

async function handlePUT(request: Request, context: any) {
  try {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const parsedBody = await parseJsonBody(request, adminPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const {
      status,
      planId,
      billingCycle,
      renewalDate,
      cancelAtPeriodEnd,
      gateway,
      gatewaySubscriptionId,
      amountPaid,
    } = body;

    const subscription = await prisma.subscriptionCompany.findUnique({
      where: { id },
    });

    if (!subscription) {
      return formatResponse(false, null, "Subscription not found.", 404);
    }

    const updated = await prisma.subscriptionCompany.update({
      where: { id },
      data: {
        status: status || subscription.status,
        planId: planId || subscription.planId,
        billingCycle: billingCycle || subscription.billingCycle,
        renewalDate: renewalDate ? new Date(renewalDate) : subscription.renewalDate,
        cancelAtPeriodEnd: cancelAtPeriodEnd ?? subscription.cancelAtPeriodEnd,
        gateway: gateway || subscription.gateway,
        gatewaySubscriptionId: gatewaySubscriptionId || subscription.gatewaySubscriptionId,
        amountPaid: amountPaid || subscription.amountPaid,
      },
    });

    try {
      await cacheDel(`tenant:${subscription.companyId}:payments-companies:*`);
      await cacheDel(`tenant:super-admin:payments-companies:*`);
      await cacheDel(`admin:payments-companies:*`);
    } catch {}
    return formatResponse(true, updated, "Subscription updated.");
  } catch (error: any) {
    console.error("[PAYMENTS_COMPANIES_ID_ERROR]", error);
    return formatResponse(false, null, "Failed to process payment request", 500);
  }
}

async function handleDELETE(_: Request, context: any) {
  try {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    const exists = await prisma.subscriptionCompany.findUnique({ where: { id } });

    if (!exists) {
      return formatResponse(false, null, "Subscription not found.", 404);
    }

    if (!isSuperAdmin && exists.companyId !== context.companyId) {
      return formatResponse(false, null, "Access denied: Subscription belongs to another company", 403);
    }

    const cancelled = await prisma.subscriptionCompany.update({
      where: { id },
      data: {
        status: SubscriptionStatus.CANCELLED,
        endedAt: new Date(),
      },
    });

    try {
      await cacheDel(`tenant:${exists.companyId}:payments-companies:*`);
      await cacheDel(`tenant:super-admin:payments-companies:*`);
      await cacheDel(`admin:payments-companies:*`);
    } catch {}
    return formatResponse(true, cancelled, "Subscription cancelled.");
  } catch (error: any) {
    console.error("[PAYMENTS_COMPANIES_ID_ERROR]", error);
    return formatResponse(false, null, "Failed to process payment request", 500);
  }
}

export const GET = withApiHandler(handleGET, {
  requireAuth: true,
  requireTenant: true,
  allowedRoles: ["ADMIN", "SUPER_ADMIN"],
});
export const PUT = withApiHandler(handlePUT, {
  requireAuth: true,
  allowedRoles: ["SUPER_ADMIN"],
});
export const DELETE = withApiHandler(handleDELETE, {
  requireAuth: true,
  requireTenant: true,
  allowedRoles: ["ADMIN", "SUPER_ADMIN"],
});
