import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { bookingScope, fitnessAbilities, GIVE_REFUND, TAKE_PAYMENT } from "@/lib/fitness/access";
import { actorOf, answer } from "@/lib/fitness/http";
import { recordStaffPayment, recordStaffRefund } from "@/lib/fitness/payments";
import { FitnessError } from "@/lib/fitness/rules";

const schema = z.object({
  type: z.enum(["PAYMENT", "REFUND"]).default("PAYMENT"),
  amount: z.coerce.number().positive(),
  method: z.string().min(2).max(40).default("CASH"),
  reference: z.string().max(80).optional().nullable(),
  note: z.string().max(300).optional().nullable(),
});

/** Money the gym received or returned itself. Nothing is charged or sent from here. */
export const POST = withApiHandler(
  (request, context) =>
    answer(async () => {
      const id = context.params.bookingId;
      if (!isValidObjectId(id)) throw new FitnessError("Invalid ID format");
      const parsed = await parseJsonBody(request, schema);
      if (!parsed.success) return parsed.response;
      const { type, ...money } = parsed.data;
      const can = fitnessAbilities(context.authContext);
      if (type === "REFUND" ? !can.refund : !can.takePayment) throw new FitnessError(`You may not record ${type === "REFUND" ? "refunds" : "payments"}.`, 403);
      const input = { companyId: context.companyId!, kind: "booking" as const, id, ...money, actor: actorOf(context), scope: bookingScope(context.authContext) };
      const saved = type === "REFUND" ? await recordStaffRefund(input) : await recordStaffPayment(input);
      return formatResponse(true, { id: saved.id, status: saved.status, amountPaid: saved.amountPaid, refundAmount: saved.refundAmount, balanceDue: saved.balanceDue }, type === "REFUND" ? "Refund recorded" : "Payment recorded", 201);
    }, "[FITNESS_booking_PAYMENT]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: [...TAKE_PAYMENT, ...GIVE_REFUND] }
);
