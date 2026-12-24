export type PaymentState = "PAID" | "FAILED" | "WAITING";

/** Asks every few seconds, for as long as an M-Pesa prompt can be answered. A failed check is tried again. */
export async function waitForPayment(ask: () => Promise<PaymentState>, stillHere: () => boolean = () => true): Promise<PaymentState> {
  for (let attempt = 0; attempt < 30 && stillHere(); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const state = await ask().catch(() => "WAITING" as const);
    if (state !== "WAITING") return state;
  }
  return "WAITING";
}
