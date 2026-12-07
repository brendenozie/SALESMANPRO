import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { SubscriptionStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function handleGET(_: Request, context: any) {
  try {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    const cacheKey = buildTenantCacheKey(context.companyId || "super-admin", "subscriptions-companies", { id });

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
    console.error("Error fetching subscription:", error);
    return formatResponse(false, null, "Failed to process subscription request", 500);
  }
}

async function handlePUT(request: Request, context: any) {
  try {
    const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;

    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    const subscription = await prisma.subscriptionCompany.findUnique({
      where: { id },
      include: { plan: { select: { companyId: true } } },
    });
    if (!subscription) {
      return formatResponse(false, null, "Subscription not found.", 404);
    }
    if (
      !isSuperAdmin &&
      subscription.companyId !== context.companyId &&
      subscription.plan?.companyId !== context.companyId
    ) {
      return formatResponse(false, null, "Access denied: Subscription belongs to another company", 403);
    }

    const updated = await prisma.subscriptionCompany.update({
      where: { id },
      data: {
        status: body.status || subscription.status,
        planId: body.planId || subscription.planId,
        billingCycle: body.billingCycle || subscription.billingCycle,
        renewalDate: body.renewalDate ? new Date(body.renewalDate) : subscription.renewalDate,
        cancelAtPeriodEnd: body.cancelAtPeriodEnd ?? subscription.cancelAtPeriodEnd,
        gateway: body.gateway || subscription.gateway,
        gatewaySubscriptionId: body.gatewaySubscriptionId || subscription.gatewaySubscriptionId,
        amountPaid: body.amountPaid || subscription.amountPaid,
      },
    });

    try {
      await cacheDel(`tenant:${subscription.companyId}:subscriptions-companies:*`);
      await cacheDel(`admin:subscriptions-companies:*`);
    } catch {}
    return formatResponse(true, updated, "Subscription updated.");
  } catch (error: any) {
    console.error("Error updating subscription:", error);
    return formatResponse(false, null, "Failed to process subscription request", 500);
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
      data: { status: SubscriptionStatus.CANCELLED, endedAt: new Date() },
    });

    try {
      await cacheDel(`tenant:${exists.companyId}:subscriptions-companies:*`);
      await cacheDel(`admin:subscriptions-companies:*`);
    } catch {}
    return formatResponse(true, cancelled, "Subscription cancelled.");
  } catch (error: any) {
    console.error("Error deleting subscription:", error);
    return formatResponse(false, null, "Failed to process subscription request", 500);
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
