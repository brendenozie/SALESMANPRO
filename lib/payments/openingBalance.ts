/**
 * lib/payments/openingBalance.ts
 *
 * What a store's settlement balance starts with: its share of earlier Ghuba payments whose money
 * the platform holds. Later payments are credited one by one when they are confirmed.
 */
import prisma from "@/server/db/prismadb";
import { OrderChannel, PaymentStatus, Prisma } from "@prisma/client";
import { isHeldByPlatform } from "@/lib/orders/payoutEligibility";
import { attributeOrderFinancials, roundCurrency } from "./attribution";

const PAGE_SIZE = 500;

const ORDER_INCLUDE = {
  items: {
    include: { marketplaceListing: { include: { CommissionRate: true } }, product: true, Return: true },
  },
  Payment: { select: { status: true } },
} satisfies Prisma.CustomerOrderInclude;

export interface OpeningEarnings {
  total: number;
  /** The store's net share of each payment, by payment id. Kept on the opening ledger entry. */
  payments: Record<string, number>;
  /** Counted orders that also have refunds, which must be deducted afterwards. */
  refundedOrderIds: string[];
}

/** Orders with items of this store, including orders that belong to another store. */
export async function getOrderIdsWithItemsOf(companyId: string): Promise<string[]> {
  const items = await prisma.orderItem.findMany({
    where: { OR: [{ marketplaceListing: { companyId } }, { product: { companyId } }] },
    select: { orderId: true },
  });
  return [...new Set(items.flatMap((item) => item.orderId || []))];
}

export async function getOpeningEarnings(companyId: string): Promise<OpeningEarnings> {
  const orderIds = await getOrderIdsWithItemsOf(companyId);
  const payments: Record<string, number> = {};
  const refundedOrderIds = new Set<string>();
  // How much of each order is already covered, so paying one twice does not earn the store twice.
  const covered = new Map<string, number>();
  let total = 0;
  let cursor: string | undefined;

  for (;;) {
    const page = await prisma.payment.findMany({
      where: {
        status: PaymentStatus.COMPLETED,
        channel: OrderChannel.GHUBA,
        OR: [
          { companyId },
          { order: { companyId } },
          { orderId: { in: orderIds } },
        ],
      },
      include: { order: { include: ORDER_INCLUDE } },
      orderBy: { id: "asc" },
      take: PAGE_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    for (const payment of page) {
      const { order } = payment;
      if (!isHeldByPlatform(payment)) continue;

      const hasRefundRecord = order.Payment.some((p) => p.status === PaymentStatus.REFUNDED);
      const isMarkedRefunded =
        order.paymentStatus === PaymentStatus.REFUNDED ||
        order.paymentStatus === PaymentStatus.PARTIALLY_REFUNDED ||
        ["REFUNDED", "CHARGEBACK"].includes(String(order.status));
      // Money was returned, but nothing says how much, so it cannot be deducted afterwards.
      if (isMarkedRefunded && !hasRefundRecord) continue;

      const summary = attributeOrderFinancials({ ...order, channel: payment.channel } as any);
      const share = summary.attributions[companyId];
      if (!share || summary.totalGross <= 0) continue;
      // Recorded refunds are deducted afterwards, so returned items must not lower the amount as well.
      const net = share.netAmount + (hasRefundRecord ? share.refundAmount : 0);

      const before = covered.get(order.id) ?? 0;
      const after = Math.min(1, before + (payment.grossAmount || payment.amount || 0) / summary.totalGross);
      covered.set(order.id, after);
      const amount = roundCurrency(net * (after - before));
      if (amount <= 0) continue;

      payments[payment.id] = amount;
      total = roundCurrency(total + amount);
      if (hasRefundRecord) refundedOrderIds.add(order.id);
    }

    if (page.length < PAGE_SIZE) break;
    cursor = page[page.length - 1].id;
  }

  return { total, payments, refundedOrderIds: [...refundedOrderIds] };
}
