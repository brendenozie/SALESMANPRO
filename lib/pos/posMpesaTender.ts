/**
 * M-Pesa at the till: what the POS screens send and what the server accepts.
 * No server imports, so both sides share the same rules.
 *
 * - STK:  the POS sent a prompt and Safaricom confirmed it. Only the prompt's id is sent.
 * - TILL: the customer paid the store's till or paybill directly. The cashier enters the code
 *         and amount from the store's own M-Pesa message.
 */
import { z } from "zod";

export const normalizeMpesaCode = (code: string) => code.replace(/\s/g, "").toUpperCase();

export const posMpesaSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("STK"), checkoutRequestId: z.string().min(1) }),
  z.object({
    type: z.literal("TILL"),
    code: z
      .string()
      .transform(normalizeMpesaCode)
      .refine((code) => /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{10}$/.test(code), {
        message: "Enter the 10-character M-Pesa code, for example QX76HJ92LK.",
      }),
    amount: z.coerce.number().positive({ message: "Enter the amount received." }),
  }),
]);

export type PosMpesaInput = z.infer<typeof posMpesaSchema>;
export interface TillEntry {
  code: string;
  amount: string;
}

/** Shillings may be rounded on the prompt, so a difference under 1 is not an underpayment. */
export const isUnderpaid = (received: number, due: number) => received <= due - 1;

/** What to send for an M-Pesa sale, or why the sale cannot be finished yet. */
export function buildPosMpesa(params: {
  till: TillEntry | null;
  stkStatus: string;
  checkoutRequestId: string | null;
  total: number;
}): { posMpesa: PosMpesaInput; error?: undefined } | { posMpesa?: undefined; error: string } {
  const { till, stkStatus, checkoutRequestId, total } = params;
  if (!till) {
    return stkStatus === "completed" && checkoutRequestId
      ? { posMpesa: { type: "STK", checkoutRequestId } }
      : { error: "Send the M-Pesa prompt and wait for it to be confirmed, or choose \"Paid to till\" and enter the code." };
  }
  const parsed = posMpesaSchema.safeParse({ type: "TILL", ...till });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data.type === "TILL" && isUnderpaid(parsed.data.amount, total)) {
    return { error: `The customer paid ${parsed.data.amount.toLocaleString()}, but the total is ${total.toLocaleString()}.` };
  }
  return { posMpesa: parsed.data };
}
