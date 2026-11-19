import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { mergeBills } from "@/lib/pos/restaurantService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handlePostMerge(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const {
    sourceOrderId,
    targetOrderId,
    staffId,
    staffName = context.user?.name || "Staff",
    reason,
  } = body;
  const effectiveStaffId = staffId || context.user?.id;

  if (!sourceOrderId || !targetOrderId || !effectiveStaffId) {
    return formatResponse(
      false,
      null,
      "sourceOrderId, targetOrderId, and staffId are required",
      400
    );
  }

  const result = await mergeBills({
    companyId,
    sourceOrderId,
    targetOrderId,
    staffId: effectiveStaffId,
    staffName,
    reason,
  });

  return formatResponse(true, result, result.message, 200);
}

export const POST = withApiHandler(handlePostMerge, { requireAuth: true, requireTenant: true });
