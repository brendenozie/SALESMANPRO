import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const adminPayloadSchema = z.object({}).passthrough();

async function handlePUT(request: Request, context: any) {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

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
    } catch {}
    return formatResponse(true, updatedSubscription, "Subscription updated successfully.");
  } catch (error: any) {
    console.error("Error updating subscription:", error);
    if (error.code === "P2025") {
      return formatResponse(false, null, "Subscription not found", 404);
    }
    return formatResponse(false, null, "Failed to process subscription request", 500);
  }
}

async function handleDELETE(_request: Request, context: any) {
  const { id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  try {
    const deleted = await prisma.subscription.delete({ where: { id } });

    try {
      await cacheDel(`tenant:${deleted.companyId}:subscriptions:*`);
      await cacheDel(`admin:subscriptions:*`);
    } catch {}
    return formatResponse(true, null, `Subscription with id ${id} deleted successfully.`);
  } catch (error: any) {
    console.error("Error deleting subscription:", error);
    if (error.code === "P2025") {
      return formatResponse(false, null, "Subscription not found", 404);
    }
    return formatResponse(false, null, "Failed to process subscription request", 500);
  }
}

export const PUT = withApiHandler(handlePUT, {
  requireAuth: true,
  allowedRoles: ["SUPER_ADMIN"],
});
export const DELETE = withApiHandler(handleDELETE, {
  requireAuth: true,
  allowedRoles: ["SUPER_ADMIN"],
});
