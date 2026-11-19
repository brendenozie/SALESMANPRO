import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from '@/server/db/prismadb';
import { PlanStatus, SubscriptionStatus, BillingCycle } from '@prisma/client';
import { formatResponse } from "@/lib/formatResponse";

import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const adminPayloadSchema = z.object({}).passthrough();
// PUT /api/subscriptions/[id] - Update subscription
async function handlePUT(request: Request, context: any) {
  const { id } = context.params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const companyId = context.companyId || context.user?.companyId;

  try {
    const parsedBody = await parseJsonBody(request, adminPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { planId, status, billingCycle, amount, endDate } = parsedBody.data as any;

    const updatedSubscription = await prisma.subscription.update({
      where: { id },
      data: {
        planId,
        status,
        billingCycle,
        amount,
        endDate: endDate ? new Date(endDate) : null,
        updatedAt: new Date(),
      },
    });

    
    try {
      await cacheDel(`tenant:${updatedSubscription.companyId}:subscriptions:*`);
      await cacheDel(`admin:subscriptions:*`);
    } catch (e) {}
    return formatResponse(true, updatedSubscription, 'Subscription updated successfully.');
  } catch (error: any) {
    console.error('Error updating subscription:', error);

    if (error.code === 'P2025') {
      return formatResponse(false, null, 'Subscription not found', 404);
    }

    return formatResponse(false, null, "Failed to process subscription request", 500);
  }
}

// DELETE /api/subscriptions/[id] - Delete subscription
async function handleDELETE(request: Request, { params }: { params: { id: string } }) {
  


  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

  try {
    await prisma.subscription.delete({ where: { id } });

    
    try {
      await cacheDel(`tenant:${updatedSubscription.companyId}:subscriptions:*`);
      await cacheDel(`admin:subscriptions:*`);
    } catch (e) {}
    return formatResponse(true, null, `Subscription with id ${id} deleted successfully.`);
  } catch (error: any) {
    console.error('Error deleting subscription:', error);

    if (error.code === 'P2025') {
      return formatResponse(false, null, 'Subscription not found', 404);
    }

    return formatResponse(false, null, "Failed to process subscription request", 500);
  }
}

// Export wrapped handlers
export const PUT = withApiHandler(handlePUT);
export const DELETE = withApiHandler(handleDELETE);
