import { OrderStatus, PaymentStatus } from "@prisma/client";

/** Orders in these states must never be completed by a buyer confirming receipt. */
export const ESCROW_BLOCKED_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.CANCELLED,
  OrderStatus.FAILED,
  OrderStatus.REFUNDED,
  OrderStatus.DISPUTED,
  OrderStatus.CHARGEBACK,
];

type EscrowOrder = {
  status: string;
  paymentStatus: string;
  consumerId?: string | null;
  email?: string | null;
};

type EscrowUser = { id?: string | null; email?: string | null; role?: string | null };

/** Escrow holds money only once the provider payment has been confirmed. */
export function isEscrowFunded(order: Pick<EscrowOrder, "paymentStatus">): boolean {
  return order.paymentStatus === PaymentStatus.COMPLETED;
}

/**
 * Decides whether a user may release escrow for an order.
 * Only the buyer or Ghuba platform staff may: a store admin would be releasing funds to themselves.
 */
export function checkEscrowRelease(
  order: EscrowOrder,
  user: EscrowUser,
): { allowed: true } | { allowed: false; status: 403 | 409; error: string } {
  const role = String(user.role || "").toUpperCase();
  const isPlatformStaff = role === "SUPER_ADMIN" || role === "GHUBA_ADMIN";
  const isBuyer = Boolean(
    (order.consumerId && user.id && order.consumerId === user.id) ||
      (order.email && user.email && order.email.toLowerCase() === user.email.toLowerCase()),
  );

  if (!isPlatformStaff && !isBuyer) {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: You are not authorized to release escrow for this order.",
    };
  }
  if (!isEscrowFunded(order)) {
    return {
      allowed: false,
      status: 409,
      error: "Payment for this order has not been confirmed, so there are no escrow funds to release.",
    };
  }
  if ((ESCROW_BLOCKED_ORDER_STATUSES as string[]).includes(order.status)) {
    return {
      allowed: false,
      status: 409,
      error: `Escrow cannot be released for an order that is ${order.status.toLowerCase()}.`,
    };
  }
  return { allowed: true };
}
