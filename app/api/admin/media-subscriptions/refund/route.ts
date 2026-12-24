import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { recordStaffRefund } from "@/lib/media/refunds";

const refundSchema = z.object({
  accessId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Choose a payment."),
  amount: z.number().positive("Enter an amount above 0.").max(10_000_000).optional(),
  /** How the money was returned, such as an M-Pesa code. */
  note: z.string().trim().min(3, "Say how you returned the money, for example the M-Pesa code.").max(300),
  /** Made once per form, so a double click records one refund. */
  requestId: z.string().regex(/^[\w-]{8,64}$/),
});

/** Records money staff have returned for an item or a membership. A full refund ends the buyer's access. */
export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsed = await parseJsonBody(request, refundSchema);
  if (!parsed.success) return parsed.response;
  const result = await recordStaffRefund({ ...parsed.data, companyId: context.companyId, by: context.user?.name || context.user?.email || context.user?.id });
  if (!result.ok) return formatResponse(false, null, result.message, result.status);
  return formatResponse(true, { full: result.full, refunded: result.refunded }, result.full ? "Refund recorded. Their access has ended." : "Part refund recorded. They keep access.", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["finance.transactions", "orders.refund"], companyRecords: { accessId: "contentAccess" } });
