import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import { sendOrderToKitchen } from "@/lib/pos/restaurantService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handlePostKitchen(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { orderId, staffName } = body;

  if (!orderId) {
    return formatResponse(false, null, "orderId is required", 400);
  }

  const result = await sendOrderToKitchen(companyId, orderId, staffName || context.user?.name);
  return formatResponse(true, result, "Order sent to kitchen", 200);
}

export const POST = restaurantApi(["pos.access", "orders.process", "restaurant.manage"], handlePostKitchen, { requireAuth: true, requireTenant: true });
