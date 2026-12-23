import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import { splitBill } from "@/lib/pos/restaurantService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handlePostSplit(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { orderId, splitType, splits, staffId } = body;

  if (!orderId || !splitType || !Array.isArray(splits)) {
    return formatResponse(
      false,
      null,
      "orderId, splitType, and splits array are required",
      400
    );
  }

  const result = await splitBill({
    companyId,
    orderId,
    splitType,
    splits,
    staffId: staffId || context.user?.id,
  });

  return formatResponse(true, result, "Bill split configured successfully", 200);
}

export const POST = restaurantApi(["pos.create_sale", "restaurant.manage"], handlePostSplit, { requireAuth: true, requireTenant: true });
