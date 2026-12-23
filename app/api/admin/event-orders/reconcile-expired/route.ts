import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clearEventCaches } from "@/lib/events/eventCache";
import { releaseExpiredPendingEventPurchases } from "@/lib/events/paymentReconciliation";

async function handlePost(request: Request, context: { companyId?: string }) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized company context required", 403);
  }

  const body = await request.json().catch(() => ({}));
  const maxAgeMinutes =
    typeof body?.maxAgeMinutes === "number" && body.maxAgeMinutes >= 5
      ? body.maxAgeMinutes
      : 30;

  const result = await releaseExpiredPendingEventPurchases({
    maxAgeMinutes,
    companyId,
  });

  if (result.expiredCount > 0) await clearEventCaches(companyId);
  return formatResponse(
    true,
    result,
    result.expiredCount > 0
      ? `Released ${result.releasedTickets} ticket(s) from ${result.expiredCount} expired pending order(s).`
      : "No expired pending orders found.",
    200,
  );
}

export const POST = withApiHandler(handlePost, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["orders.cancel", "finance.transactions", "services.manage"],
});
