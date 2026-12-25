import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { hasPermission } from "@/lib/rbac";
import { lifecycleErrorStatus } from "@/lib/logistics/tenantGuards";
import {
  acknowledgeMessage, addShipmentMessage, cancelShipment, confirmShipment, issueNewPin, moveShipment, recordShipmentPayment, recordShipmentRefund, sendQuote, ShipmentError,
} from "@/lib/logistics/shipments";

const text = z.string().trim().max(1000);
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("QUOTE"), amount: z.coerce.number(), note: text.optional() }).passthrough(),
  z.object({ action: z.literal("CONFIRM") }).passthrough(),
  z.object({ action: z.literal("CANCEL"), reason: text }).passthrough(),
  z.object({ action: z.literal("RESCHEDULE"), date: z.string() }).passthrough(),
  z.object({ action: z.literal("MESSAGE"), text, to: z.enum(["CUSTOMER", "DRIVER"]) }).passthrough(),
  z.object({ action: z.literal("SEEN"), messageId: z.string().max(60) }).passthrough(),
  z.object({ action: z.literal("RECORD_PAYMENT"), method: z.string().max(20), reference: text.optional() }).passthrough(),
  z.object({ action: z.literal("RECORD_REFUND"), reference: text.optional(), note: text.optional() }).passthrough(),
  z.object({ action: z.literal("NEW_PIN") }).passthrough(),
]);

const DONE: Record<z.infer<typeof actionSchema>["action"], string> = {
  QUOTE: "Price sent to the customer", CONFIRM: "Booking confirmed", CANCEL: "Shipment cancelled", RESCHEDULE: "New date saved", MESSAGE: "Message sent",
  SEEN: "Marked as seen", RECORD_PAYMENT: "Payment recorded", RECORD_REFUND: "Refund recorded", NEW_PIN: "New PIN sent to the customer",
};

/** The team's side of a shipment: price, approval, date, messages, money. Assigning and moving it have their own routes. */
export const POST = withApiHandler(
  async (req, context) => {
    try {
      const deliveryId = (await context.params)?.deliveryId;
      if (!isValidObjectId(deliveryId)) return NextResponse.json({ success: false, message: "Valid delivery ID is required" }, { status: 400 });
      const parsed = await parseJsonBody(req, actionSchema);
      if (!parsed.success) return parsed.response;
      const body = parsed.data;
      const at = { companyId: context.companyId!, deliveryId, actor: { id: context.user!.id, name: context.user!.name || "Our team" } };
      switch (body.action) {
        case "QUOTE": await sendQuote({ ...at, amount: body.amount, note: body.note }); break;
        case "CONFIRM": await confirmShipment(at); break;
        case "CANCEL": await cancelShipment({ ...at, reason: body.reason }); break;
        case "RESCHEDULE": await moveShipment({ ...at, date: body.date }); break;
        case "MESSAGE": await addShipmentMessage({ ...at, from: "TEAM", to: body.to, text: body.text }); break;
        case "SEEN": await acknowledgeMessage({ ...at, messageId: body.messageId }); break;
        case "RECORD_PAYMENT": await recordShipmentPayment({ ...at, method: body.method, reference: body.reference }); break;
        case "RECORD_REFUND":
          if (!hasPermission(context.authContext, "finance.transactions")) return NextResponse.json({ success: false, message: "Ask someone who manages payments to record the refund" }, { status: 403 });
          await recordShipmentRefund({ ...at, reference: body.reference, note: body.note });
          break;
        case "NEW_PIN": await issueNewPin(at); break;
      }
      return NextResponse.json({ success: true, message: DONE[body.action] });
    } catch (error: any) {
      if (error instanceof ShipmentError) return NextResponse.json({ success: false, message: error.message }, { status: error.status });
      const status = lifecycleErrorStatus(error);
      if (status === 500) console.error("[SHIPMENT_ACTION_ERROR]", error);
      return NextResponse.json({ success: false, message: status === 500 ? "That did not work. Please try again." : error.message }, { status });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage"], companyRecords: { deliveryId: "delivery" } },
);
