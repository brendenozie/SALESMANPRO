import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { sendOrderToKitchen } from "@/lib/pos/restaurantService";

export const dynamic = "force-dynamic";

async function handlePostKitchen(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const body = await req.json();
  const { orderId, staffName } = body;

  if (!orderId) {
    return formatResponse(false, null, "orderId is required", 400);
  }

  const result = await sendOrderToKitchen(companyId, orderId, staffName || context.user?.name);
  return formatResponse(true, result, "Order sent to kitchen", 200);
}

export const POST = withApiHandler(handlePostKitchen, { requireAuth: true, requireTenant: true });
