// =========================================================
// app/api/admin/event-orders/route.ts
// =========================================================

import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { listEventOrders } from "@/lib/events/orderList";

async function getEventOrders(request: Request, context: { companyId?: string }) {
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const eventId = searchParams.get("eventId");
  const status = searchParams.get("status");
  const search = searchParams.get("search");

  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }

  const orders = await listEventOrders(companyId, { eventId, status, search });
  return formatResponse(
    true,
    {
      orders,
      totalCount: orders.length,
    },
    "Orders fetched successfully",
    200
  );
}

export const GET = withApiHandler(getEventOrders, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["orders.view", "finance.view", "services.manage"], companyRecords: { eventId: "event" },
});
