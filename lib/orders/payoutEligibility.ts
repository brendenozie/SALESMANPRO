import { OrderStatus, PaymentStatus } from "@prisma/client";
import { roundCurrency } from "@/lib/payments/attribution";
import type { GhubaPayoutState } from "@/types/ghuba-order";

/** The payment fields a payout decision needs. Spread into any order query that leads to one. */
export const PAYOUT_PAYMENT_SELECT = {
  id: true,
  createdAt: true,
  amount: true,
  grossAmount: true,
  status: true,
  provider: true,
  transactionId: true,
  metadata: true,
} as const;

const BLOCKED_STATUSES: string[] = [
  OrderStatus.CANCELLED,
  OrderStatus.FAILED,
  OrderStatus.REFUNDED,
  OrderStatus.DISPUTED,
  OrderStatus.CHARGEBACK,
];
const CASH_METHODS = ["COD", "PICKUP", "PICKUPATSHOP", "CASH", "SPLIT"];

type PayoutOrder = {
  status: string;
  paymentStatus: string;
  paymentOption?: string | null;
  paymentMethod?: string | null;
  fulfillmentResponsibility?: string | null;
  Payment?: Array<{
    status: string;
    provider?: string | null;
    transactionId?: string | null;
    metadata?: unknown;
    amount?: number;
    grossAmount?: number;
  }> | null;
};

type PaidOrRefunded = { status: string; amount?: number; grossAmount?: number };
const grossOf = (p: PaidOrRefunded) => p.grossAmount || p.amount || 0;
const refundedTotal = (payments: PaidOrRefunded[]) =>
  payments.filter((p) => p.status === PaymentStatus.REFUNDED).reduce((sum, p) => sum + grossOf(p), 0);

/** The part of an order's payment that was refunded: 0 for none, 1 for all of it. */
export function getRefundedShare(payments: PaidOrRefunded[], orderTotal = 0): number {
  if (!payments.some((p) => p.status === PaymentStatus.REFUNDED)) return 0;
  const completed = payments.filter((p) => p.status === PaymentStatus.COMPLETED);
  const paid = Math.max(0, ...completed.map(grossOf)) || orderTotal;
  // Without a known amount paid, treat the refund as full.
  const share = paid > 0 ? refundedTotal(payments) / paid : 1;
  return share > 0.999999 ? 1 : share;
}

/** What a store is still owed for an order after refunds. Matches the refund deduction from its balance. */
export function getPayoutAfterRefunds(net: number, payments: PaidOrRefunded[]): number {
  return roundCurrency(net - roundCurrency(net * getRefundedShare(payments)));
}

const isCashMethod = (value?: string | null) => CASH_METHODS.includes(String(value || "").toUpperCase());

/** Whether the customer paid into the store's own gateway account. */
export function isPaidToStoreAccount(metadata: unknown): boolean {
  const meta = (metadata && typeof metadata === "object" ? metadata : {}) as Record<string, unknown>;
  return meta.ownership === "MERCHANT_MANAGED" || meta.credentialSource === "MERCHANT_CONFIGURED";
}

type PaymentSource = { provider?: string | null; transactionId?: string | null; metadata?: unknown };
const isCashPayment = (p: PaymentSource) =>
  isCashMethod(p.provider) || String(p.transactionId || "").toUpperCase().startsWith("CASH-");

/** Whether a payment's money reached the platform: not cash, and not the store's own gateway account. */
export const isHeldByPlatform = (p: PaymentSource) => !isCashPayment(p) && !isPaidToStoreAccount(p.metadata);

/** Thrown when a payout is refused. `status` is the HTTP status the API should return. */
export class PayoutBlockedError extends Error {
  readonly status = 409;
}

/**
 * Ghuba may pay a store only from money Ghuba has received for the order.
 *
 * - Online payment into Ghuba's account: payable once there is a completed payment record.
 *   The order's own paymentStatus is not enough, since it can be set without a payment.
 * - Online payment into the store's own gateway, or cash the store collected: nothing is owed.
 * - Cash collected through Ghuba-managed delivery: payable once platform staff confirm that
 *   Ghuba has the cash. Nothing in the system records that handover.
 */
export function getPayoutState(order: PayoutOrder): GhubaPayoutState {
  if (BLOCKED_STATUSES.includes(order.status)) {
    return { state: "BLOCKED", reason: `This order is ${order.status.toLowerCase()}, so it cannot be paid out.` };
  }
  if (
    order.paymentStatus === PaymentStatus.REFUNDED ||
    order.paymentStatus === PaymentStatus.PARTIALLY_REFUNDED ||
    getRefundedShare(order.Payment || []) === 1
  ) {
    return { state: "BLOCKED", reason: "The customer's payment was refunded, so this order cannot be paid out." };
  }

  const completed = (order.Payment || []).filter((p) => p.status === PaymentStatus.COMPLETED);
  const online = completed.filter((p) => !isCashPayment(p));
  const heldByGhuba = online.filter(isHeldByPlatform);

  if (order.paymentStatus === PaymentStatus.COMPLETED && heldByGhuba.length > 0) {
    const refunded = refundedTotal(order.Payment || []);
    return {
      state: "READY",
      reason: refunded > 0
        ? `KES ${roundCurrency(refunded).toLocaleString()} of this payment was refunded to the customer, so the payout is reduced.`
        : null,
    };
  }
  if (online.length > 0 && heldByGhuba.length === 0) {
    return { state: "BLOCKED", reason: "The customer paid into the store's own account, so Ghuba owes nothing for this order." };
  }

  const isCashOrder =
    isCashMethod(order.paymentOption) || isCashMethod(order.paymentMethod) || completed.length > online.length;
  if (isCashOrder && online.length === 0) {
    return order.fulfillmentResponsibility === "GHUBA_MANAGED"
      ? { state: "NEEDS_CASH_CONFIRMATION", reason: "Cash order delivered by Ghuba. Platform staff must confirm that Ghuba received the cash." }
      : { state: "BLOCKED", reason: "The store collected this payment in cash, so Ghuba owes nothing for this order." };
  }

  return { state: "BLOCKED", reason: "No completed payment is recorded for this order, so it cannot be paid out." };
}

/** A store may request a payout that still needs a cash confirmation; staff settle that on approval. */
export function assertPayoutRequestable(order: PayoutOrder): void {
  const payout = getPayoutState(order);
  if (payout.state === "BLOCKED") throw new PayoutBlockedError(payout.reason!);
}

export function assertPayoutApprovable(order: PayoutOrder, cashReceivedByGhuba: boolean): GhubaPayoutState {
  const payout = getPayoutState(order);
  if (payout.state === "BLOCKED" || (payout.state === "NEEDS_CASH_CONFIRMATION" && !cashReceivedByGhuba)) {
    throw new PayoutBlockedError(payout.reason!);
  }
  return payout;
}
