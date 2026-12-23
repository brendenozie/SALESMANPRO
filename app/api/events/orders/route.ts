import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { verifySignedTrackingToken } from "@/lib/services/trackingToken";
import { getTicketOrder, requestRefund } from "@/lib/events/ticketOrder";
import { confirmTicketPayment } from "@/lib/events/ticketPayment";

/** The signed link sent to the buyer is the proof of ownership, so guests need no account. */
async function getOrder(request: Request) {
  const access = verifySignedTrackingToken(new URL(request.url).searchParams.get("token") || "");
  if (!access) return formatResponse(false, null, "This ticket link is not valid or has expired.", 401);

  let order = await getTicketOrder(access.companyId, access.reference);
  if (!order) return formatResponse(false, null, "Order not found", 404);
  if (order.status !== "PAID" && order.status !== "REFUNDED") {
    await confirmTicketPayment(access.reference).catch((err) => console.warn("[TICKET_PAYMENT_CHECK]", err?.message || err));
    order = (await getTicketOrder(access.companyId, access.reference)) || order;
  }
  const response = formatResponse(true, order);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

const refundSchema = z.object({
  token: z.string().min(1),
  action: z.literal("requestRefund"),
  reason: z.string().trim().max(500).optional(),
});

async function changeOrder(request: Request) {
  const parsed = refundSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return formatResponse(false, null, "Invalid request", 400);
  const access = verifySignedTrackingToken(parsed.data.token);
  if (!access) return formatResponse(false, null, "This ticket link is not valid or has expired.", 401);
  const result = await requestRefund(access.companyId, access.reference, parsed.data.reason || "");
  if (!result.ok) return formatResponse(false, null, result.message, result.status);
  return formatResponse(true, await getTicketOrder(access.companyId, access.reference), "Refund requested");
}

export const GET = withApiHandler(getOrder, { requireAuth: false, requireRateLimit: true });
export const POST = withApiHandler(changeOrder, { requireAuth: false, requireRateLimit: true });
