import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import { transferTable, transferOrderItems } from "@/lib/pos/restaurantService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handlePostTransfer(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const {
    transferType,
    fromTableId,
    toTableId,
    sourceOrderId,
    targetOrderId,
    itemIds,
    staffId,
    staffName = context.user?.name || "Staff",
    reason,
  } = body;
  const effectiveStaffId = context.user?.id || staffId;

  if (!effectiveStaffId) {
    return formatResponse(false, null, "staffId is required", 400);
  }

  if (transferType === "ITEMS") {
    if (!sourceOrderId || !targetOrderId || !Array.isArray(itemIds) || itemIds.length === 0) {
      return formatResponse(
        false,
        null,
        "sourceOrderId, targetOrderId, and itemIds array are required for item transfer",
        400
      );
    }

    const result = await transferOrderItems({
      companyId,
      sourceOrderId,
      targetOrderId,
      itemIds,
      staffId: effectiveStaffId,
      staffName,
    });

    return formatResponse(true, result, "Items transferred successfully", 200);
  }

  if (!fromTableId || !toTableId) {
    return formatResponse(false, null, "fromTableId and toTableId are required", 400);
  }

  const result = await transferTable({
    companyId,
    fromTableId,
    toTableId,
    staffId: effectiveStaffId,
    staffName,
    reason,
  });

  return formatResponse(true, result, result.message, 200);
}

export const POST = restaurantApi(["pos.create_sale", "restaurant.manage"], handlePostTransfer, { requireAuth: true, requireTenant: true });
