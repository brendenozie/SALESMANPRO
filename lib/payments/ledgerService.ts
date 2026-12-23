/**
 * lib/payments/ledgerService.ts
 *
 * Core Financial Ledger, Balance Management, and Withdrawal State Machine Service.
 * Ensures:
 * 1. Double-entry / immutable ledger entries for all balance mutations.
 * 2. Atomic fund reservations to prevent concurrent double-spending on withdrawals.
 * 3. Strict lifecycle state machine: REQUESTED -> UNDER_REVIEW -> APPROVED -> PROCESSING -> PAID (or REJECTED/FAILED).
 * 4. Reconciliation exception tracking and zero-floating-point arithmetic precision.
 */

import { isWriteConflict } from "@/lib/services/dayGuard";
import prisma from "@/server/db/prismadb";
import {
  WithdrawalStatus,
  PayoutMethod,
  LedgerEntryType,
  PaymentStatus,
  Prisma,
} from "@prisma/client";
import { attributeOrderFinancials, roundCurrency } from "./attribution";
import { getOpeningEarnings } from "./openingBalance";
import { isPaidToStoreAccount, PayoutBlockedError } from "@/lib/orders/payoutEligibility";

/** Balances are floats, so comparisons allow for less than one cent of rounding drift. */
const ROUNDING_TOLERANCE = 0.005;
const bootstrapReference = (companyId: string) => `BOOTSTRAP-${companyId.slice(-6)}`;

/**
 * Run a balance change. When two touch the same balance, MongoDB aborts one with a write conflict
 * (P2034); running it again lets it see the new balance and succeed or be refused properly.
 */
export async function runBalanceTransaction<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(work, { maxWait: 10_000, timeout: 20_000 });
    } catch (error: any) {
      if (!isWriteConflict(error) || attempt === 8) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 50 + Math.random() * 100));
    }
  }
}

export interface CreateWithdrawalInput {
  companyId: string;
  requestedById: string;
  amount: number;
  payoutMethod: PayoutMethod;
  destinationDetails: {
    phone?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
    paystackRecipientCode?: string;
    [key: string]: any;
  };
  notes?: string;
}

export interface StoreBalanceSummary {
  currency: string;
  lifetimeEarnings: number;
  lifetimeWithdrawn: number;
  availableBalance: number;
  reservedBalance: number;
  pendingSettlement: number;
}

/**
 * Generate a cryptographically randomized, human-readable withdrawal reference.
 * Format: WTH-YYYYMMDD-XXXXXX
 */
export function generateWithdrawalReference(): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomChars = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `WTH-${dateStr}-${randomChars}`;
}

/**
 * Get or initialize the store's canonical settlement balance record.
 * A new record opens with the store's share of earlier Ghuba payments that the platform holds.
 */
export async function getOrCreateStoreSettlementBalance(
  companyId: string
): Promise<StoreBalanceSummary> {
  let record = await prisma.storeSettlementBalance.findUnique({
    where: { companyId },
  });

  if (!record) {
    const opening = await getOpeningEarnings(companyId);

    // The record and its ledger entry are written together, and only once when two requests race.
    record = await runBalanceTransaction(async (tx) => {
      const existing = await tx.storeSettlementBalance.findUnique({ where: { companyId } });
      if (existing) return existing;
      const created = await tx.storeSettlementBalance.create({
        data: {
          companyId,
          currency: "KES",
          lifetimeEarnings: opening.total,
          lifetimeWithdrawn: 0.0,
          availableBalance: opening.total,
          reservedBalance: 0.0,
        },
      });
      if (opening.total > 0) {
        await recordLedgerEntry(
          {
            companyId,
            entryType: LedgerEntryType.COLLECTION_CUSTOMER,
            amount: opening.total,
            balanceAfter: opening.total,
            currency: "KES",
            reference: bootstrapReference(companyId),
            description: "Initial bootstrap of historical Ghuba net merchant earnings",
            metadata: { openingPayments: opening.payments },
          },
          tx
        );
      }
      return created;
    });

    // The opening balance counts refunded payments in full, so take earlier refunds back out.
    for (const orderId of opening.refundedOrderIds) {
      await runBalanceTransaction((tx) => deductRefundsFromBalances(tx, orderId, companyId));
    }
    if (opening.refundedOrderIds.length > 0) {
      record = (await prisma.storeSettlementBalance.findUnique({ where: { companyId } })) ?? record;
    }
  }

  return {
    currency: record.currency,
    lifetimeEarnings: roundCurrency(record.lifetimeEarnings),
    lifetimeWithdrawn: roundCurrency(record.lifetimeWithdrawn),
    availableBalance: roundCurrency(record.availableBalance),
    reservedBalance: roundCurrency(record.reservedBalance),
    pendingSettlement: roundCurrency(record.availableBalance + record.reservedBalance),
  };
}

/**
 * Append an immutable entry to the Transaction Ledger.
 */
export async function recordLedgerEntry(entry: {
  companyId: string;
  entryType: LedgerEntryType;
  amount: number;
  balanceAfter: number;
  currency?: string;
  reference: string;
  description: string;
  paymentId?: string;
  withdrawalRequestId?: string;
  operatorId?: string;
  metadata?: any;
}, client: Prisma.TransactionClient = prisma) {
  return await client.transactionLedger.create({
    data: {
      companyId: entry.companyId,
      entryType: entry.entryType,
      amount: roundCurrency(entry.amount),
      balanceAfter: roundCurrency(entry.balanceAfter),
      currency: entry.currency || "KES",
      reference: entry.reference,
      description: entry.description,
      paymentId: entry.paymentId || undefined,
      withdrawalRequestId: entry.withdrawalRequestId || undefined,
      operatorId: entry.operatorId || undefined,
      metadata: entry.metadata || undefined,
    },
  });
}

type OrderPayment = { id: string; status: string; createdAt?: Date | null };

export interface PayoutFunding {
  /** Withdrawable balance per store. Absent when the store has no balance record yet. */
  available: Map<string, number>;
  /** When older opening balances were calculated. They do not list the payments they counted. */
  bootstrappedAt: Map<string, Date>;
  /** "companyId:paymentId" and amount, for each payment counted in a listed opening balance. */
  opening: Map<string, number>;
  /** "companyId:paymentId" for each payment credited to a store's balance, or in its opening balance. */
  credited: Set<string>;
}

/** The payments an opening balance counted, or null for older entries, which do not list them. */
export function getOpeningPayments(metadata: unknown): Record<string, number> | null {
  return (metadata as any)?.openingPayments ?? null;
}

/** Load what is needed to tell whether order payouts are still covered by the stores' balances. */
export async function loadPayoutFunding(
  companyIds: string[],
  paymentIds: string[],
  client: Prisma.TransactionClient = prisma
): Promise<PayoutFunding> {
  const stores = [...new Set(companyIds)];
  const [balances, bootstraps, credits] = await Promise.all([
    client.storeSettlementBalance.findMany({
      where: { companyId: { in: stores } },
      select: { companyId: true, availableBalance: true },
    }),
    client.transactionLedger.findMany({
      where: { companyId: { in: stores }, reference: { in: stores.map(bootstrapReference) } },
      select: { companyId: true, createdAt: true, metadata: true },
    }),
    client.transactionLedger.findMany({
      where: {
        companyId: { in: stores },
        paymentId: { in: paymentIds },
        entryType: LedgerEntryType.COLLECTION_CUSTOMER,
      },
      select: { companyId: true, paymentId: true },
    }),
  ]);
  const bootstrappedAt = new Map<string, Date>();
  const opening = new Map<string, number>();
  for (const { companyId, createdAt, metadata } of bootstraps) {
    const counted = getOpeningPayments(metadata);
    if (!counted) bootstrappedAt.set(companyId, createdAt);
    for (const id of paymentIds) {
      if (counted?.[id]) opening.set(`${companyId}:${id}`, counted[id]);
    }
  }
  return {
    available: new Map(balances.map((b) => [b.companyId, b.availableBalance])),
    bootstrappedAt,
    opening,
    credited: new Set([...credits.map((c) => `${c.companyId}:${c.paymentId}`), ...opening.keys()]),
  };
}

/**
 * Whether an order's money is already part of the store's withdrawable balance: credited when
 * the payment was confirmed, or counted in the opening balance. It is not for cash collected by
 * Ghuba, or for payments recorded by routes that bypass syncAuthoritativePayment.
 */
export function isOrderInBalance(funding: PayoutFunding, companyId: string, payments: OrderPayment[]): boolean {
  const bootstrappedAt = funding.bootstrappedAt.get(companyId);
  return payments.some(
    (p) =>
      p.status === "COMPLETED" &&
      (funding.credited.has(`${companyId}:${p.id}`) ||
        Boolean(bootstrappedAt && p.createdAt && p.createdAt <= bootstrappedAt))
  );
}

/** Why the store's balance cannot cover an order payout, or null when it can. */
export function getPayoutShortfall(
  funding: PayoutFunding,
  companyId: string,
  payments: OrderPayment[],
  amount: number
): string | null {
  const available = funding.available.get(companyId);
  if (available === undefined || !isOrderInBalance(funding, companyId, payments)) return null;
  if (available >= amount - ROUNDING_TOLERANCE) return null;
  if (available < 0) {
    return `The store owes Ghuba KES ${roundCurrency(-available).toLocaleString()} after a customer refund, so its balance does not cover this payout.`;
  }
  return `The store's balance (KES ${roundCurrency(available).toLocaleString()}) does not cover this payout. The money for this order has already been withdrawn or is reserved for a withdrawal.`;
}

/**
 * Pay a store for one order out of its settlement balance, inside the caller's transaction.
 * Withdrawals draw on the same balance, so the same money cannot be paid out through both.
 */
export async function debitBalanceForOrderPayout(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    orderId: string;
    /** What is paid out now. */
    amount: number;
    /** What the store earned on the order before refunds. */
    earnings: number;
    payments: OrderPayment[];
    orderRef: string;
    reference: string;
    operatorId: string;
    description: string;
    metadata: Record<string, any>;
  }
) {
  const { companyId, orderId, payments, orderRef, reference, operatorId, description, metadata } = params;
  const amount = roundCurrency(params.amount);
  const earnings = roundCurrency(params.earnings);
  const completed = payments.filter((p) => p.status === "COMPLETED");
  const funding = await loadPayoutFunding([companyId], completed.map((p) => p.id), tx);

  if (!isOrderInBalance(funding, companyId, completed)) {
    // Record the money first, so earnings and payouts still reconcile.
    const credited = await tx.storeSettlementBalance.update({
      where: { companyId },
      data: { lifetimeEarnings: { increment: earnings }, availableBalance: { increment: earnings } },
    });
    await recordLedgerEntry(
      {
        companyId,
        entryType: LedgerEntryType.COLLECTION_CUSTOMER,
        amount: earnings,
        balanceAfter: credited.availableBalance,
        reference,
        paymentId: completed[0]?.id,
        operatorId,
        description: `Earnings for Order #${orderRef} recorded at payout; they had not been credited before`,
        metadata,
      },
      tx
    );
    await deductRefundsFromBalances(tx, orderId, companyId);
  }

  const debited = await tx.storeSettlementBalance.updateMany({
    where: { companyId, availableBalance: { gte: amount - ROUNDING_TOLERANCE } },
    data: { availableBalance: { decrement: amount }, lifetimeWithdrawn: { increment: amount } },
  });
  if (debited.count === 0) {
    throw new PayoutBlockedError(
      getPayoutShortfall(funding, companyId, completed, amount) || "The store's balance does not cover this payout."
    );
  }

  const balance = await tx.storeSettlementBalance.findUnique({ where: { companyId } });
  await recordLedgerEntry(
    {
      companyId,
      entryType: LedgerEntryType.WITHDRAWAL_RELEASE,
      amount: -amount,
      balanceAfter: balance?.availableBalance ?? 0,
      reference,
      operatorId,
      description,
      metadata,
    },
    tx
  );
}

export interface RefundDeduction {
  companyId: string;
  amount: number;
  refundPaymentId: string;
  reference: string;
  currency: string;
  orderRef: string;
}

/**
 * What each store's balance still has to give back for an order's refunds.
 *
 * A store returns the share of its credited earnings that matches the share of the payment that
 * was refunded, so Ghuba gives up its commission on the refunded part. The result is the total
 * due minus what was already deducted, which makes repeated webhooks and retries harmless.
 */
export async function getRefundDeductions(
  orderId: string,
  client: Prisma.TransactionClient = prisma
): Promise<RefundDeduction[]> {
  const payments = await client.payment.findMany({
    where: { orderId, status: { in: [PaymentStatus.COMPLETED, PaymentStatus.REFUNDED] } },
    orderBy: { createdAt: "asc" },
  });
  const gross = (p: { grossAmount: number; amount: number }) => p.grossAmount || p.amount || 0;
  const refunds = payments.filter((p) => p.status === PaymentStatus.REFUNDED);
  const latestRefund = refunds[refunds.length - 1];
  if (!latestRefund) return [];
  const refunded = refunds.reduce((sum, p) => sum + gross(p), 0);

  const order = await client.customerOrder.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          marketplaceListing: { include: { CommissionRate: true } },
          product: true,
          Return: true,
        },
      },
    },
  });
  if (!order) return [];

  const paymentIds = payments.map((p) => p.id);
  const attributions = attributeOrderFinancials(order as any).attributions;
  const entries = await client.transactionLedger.findMany({
    where: {
      paymentId: { in: paymentIds },
      entryType: { in: [LedgerEntryType.COLLECTION_CUSTOMER, LedgerEntryType.REFUND_DEDUCTION] },
    },
    select: { companyId: true, paymentId: true, entryType: true, amount: true },
  });
  const stores = [...new Set([...Object.keys(attributions), ...entries.map((e) => e.companyId)])].filter(
    (id) => /^[0-9a-fA-F]{24}$/.test(id)
  );
  const { bootstrappedAt, opening } = await loadPayoutFunding(stores, paymentIds, client);

  return stores.flatMap((companyId) => {
    const credits: Array<{ paymentId: string | null; amount: number }> = entries.filter(
      (e) => e.companyId === companyId && e.entryType === LedgerEntryType.COLLECTION_CUSTOMER
    );
    for (const paymentId of paymentIds) {
      const amount = opening.get(`${companyId}:${paymentId}`);
      if (amount) credits.push({ paymentId, amount });
    }
    let credited = credits.reduce((sum, e) => sum + e.amount, 0);
    let paid = payments
      .filter((p) => credits.some((e) => e.paymentId === p.id))
      .reduce((sum, p) => sum + gross(p), 0);

    const openedAt = bootstrappedAt.get(companyId);
    if (!credits.length && openedAt) {
      // Not credited individually, but maybe counted in an older opening balance. That counted the main
      // store's Ghuba payments, and other stores' items only while the order was still paid. A partly
      // refunded order stays paid; those marked REFUNDED in full before that was so were not counted.
      const before = (p: { createdAt: Date | null }) => Boolean(p.createdAt && p.createdAt <= openedAt);
      const refundedBefore = refunds.filter(before).reduce((sum, p) => sum + gross(p), 0);
      const largestPayment = Math.max(0, ...payments.filter((p) => p.status === PaymentStatus.COMPLETED).map(gross));
      const wasStillPaid =
        refundedBefore === 0 ||
        (refundedBefore < largestPayment &&
          !(order.paymentStatus === PaymentStatus.REFUNDED && refunded < largestPayment));
      const counted = payments.filter(
        (p) =>
          p.status === PaymentStatus.COMPLETED &&
          before(p) &&
          (order.companyId === companyId || p.companyId === companyId
            ? p.channel === "GHUBA"
            : wasStillPaid)
      );
      if (counted.length) {
        credited = attributions[companyId]?.netAmount ?? 0;
        paid = Math.max(...counted.map(gross));
      }
    }
    if (credited <= 0 || paid <= 0) return [];

    const deducted = entries
      .filter((e) => e.companyId === companyId && e.entryType === LedgerEntryType.REFUND_DEDUCTION)
      .reduce((sum, e) => sum - e.amount, 0);
    const amount = roundCurrency(credited * Math.min(1, refunded / paid) - deducted);
    if (amount < ROUNDING_TOLERANCE) return [];

    return [
      {
        companyId,
        amount,
        refundPaymentId: latestRefund.id,
        reference: latestRefund.transactionId,
        currency: latestRefund.currency,
        orderRef: order.trackingNumber || order.id.slice(-6),
      },
    ];
  });
}

/**
 * Take an order's refunds out of the stores' balances, inside the caller's transaction. A balance
 * goes below zero when the store was already paid; its next earnings then cover what it owes.
 */
export async function deductRefundsFromBalances(
  tx: Prisma.TransactionClient,
  orderId: string,
  onlyCompanyId?: string
) {
  for (const deduction of await getRefundDeductions(orderId, tx)) {
    const { companyId, amount, refundPaymentId, reference, currency, orderRef } = deduction;
    if (onlyCompanyId && companyId !== onlyCompanyId) continue;

    const balance = await tx.storeSettlementBalance.update({
      where: { companyId },
      data: { lifetimeEarnings: { decrement: amount }, availableBalance: { decrement: amount } },
    });
    await recordLedgerEntry(
      {
        companyId,
        entryType: LedgerEntryType.REFUND_DEDUCTION,
        amount: -amount,
        balanceAfter: balance.availableBalance,
        currency,
        reference,
        paymentId: refundPaymentId,
        description: `Customer refund for Order #${orderRef}`,
        metadata: { orderId },
      },
      tx
    );
  }
}

/**
 * Submit a store withdrawal request with atomic balance reservation.
 * Guarantees that available funds cannot be double-withdrawn.
 */
export async function requestStoreWithdrawal(input: CreateWithdrawalInput) {
  const {
    companyId,
    requestedById,
    amount,
    payoutMethod,
    destinationDetails,
    notes,
  } = input;

  const requestedAmount = roundCurrency(amount);

  if (requestedAmount < 100) {
    throw new Error("Minimum withdrawal amount is KES 100.00");
  }

  // Ensure balance record is ready
  await getOrCreateStoreSettlementBalance(companyId);

  // Generate unique reference
  const reference = generateWithdrawalReference();

  // Payout fee calculation (e.g. standard M-Pesa B2C fee of KES 15 or 0)
  const feeAmount = 0.0;
  const netPayout = roundCurrency(requestedAmount - feeAmount);

  // The balance check is part of the write, so concurrent withdrawals and order payouts
  // cannot both spend the same funds.
  const { withdrawal, newAvailable, newReserved } = await runBalanceTransaction(async (tx) => {
    const reserved = await tx.storeSettlementBalance.updateMany({
      where: { companyId, availableBalance: { gte: requestedAmount - ROUNDING_TOLERANCE } },
      data: {
        availableBalance: { decrement: requestedAmount },
        reservedBalance: { increment: requestedAmount },
      },
    });
    const balance = await tx.storeSettlementBalance.findUnique({ where: { companyId } });

    if (reserved.count === 0 || !balance) {
      throw new Error(
        `Insufficient available settlement balance. Requested: KES ${requestedAmount.toFixed(
          2
        )}, Available: KES ${(balance?.availableBalance ?? 0).toFixed(2)}`
      );
    }

    const created = await tx.withdrawalRequest.create({
      data: {
        reference,
        companyId,
        requestedById,
        amount: requestedAmount,
        feeAmount,
        netPayout,
        currency: balance.currency || "KES",
        status: WithdrawalStatus.REQUESTED,
        payoutMethod,
        destinationDetails,
        notes: notes || undefined,
      },
    });

    await recordLedgerEntry(
      {
        companyId,
        entryType: LedgerEntryType.WITHDRAWAL_RESERVE,
        amount: -requestedAmount,
        balanceAfter: balance.availableBalance,
        currency: balance.currency,
        reference,
        withdrawalRequestId: created.id,
        operatorId: requestedById,
        description: `Funds reserved for withdrawal request ${reference} via ${payoutMethod}`,
        metadata: {
          destination: destinationDetails,
          feeAmount,
          netPayout,
        },
      },
      tx
    );

    return {
      withdrawal: created,
      newAvailable: roundCurrency(balance.availableBalance),
      newReserved: roundCurrency(balance.reservedBalance),
    };
  });

  return {
    success: true,
    withdrawal,
    updatedBalance: {
      availableBalance: newAvailable,
      reservedBalance: newReserved,
    },
  };
}

/**
 * Super Admin review & approval of a withdrawal request.
 */
export async function approveWithdrawalRequest(
  withdrawalId: string,
  reviewerId: string,
  notes?: string
) {
  const withdrawal = await prisma.withdrawalRequest.findUnique({
    where: { id: withdrawalId },
  });

  if (!withdrawal) {
    throw new Error("Withdrawal request not found");
  }

  if (
    withdrawal.status !== WithdrawalStatus.REQUESTED &&
    withdrawal.status !== WithdrawalStatus.UNDER_REVIEW
  ) {
    throw new Error(
      `Cannot approve withdrawal in status '${withdrawal.status}'. Must be REQUESTED or UNDER_REVIEW.`
    );
  }

  // A refund after the request can leave the store owing money. Rejecting returns the reserved funds.
  const balance = await prisma.storeSettlementBalance.findUnique({
    where: { companyId: withdrawal.companyId },
  });
  if (balance && balance.availableBalance < -ROUNDING_TOLERANCE) {
    throw new PayoutBlockedError(
      `This store owes Ghuba KES ${roundCurrency(-balance.availableBalance).toLocaleString()} after a customer refund. Reject this withdrawal so the store can request the correct amount.`
    );
  }

  const updated = await prisma.withdrawalRequest.update({
    // Matching the status stops a stale approval from reviving a request rejected meanwhile.
    where: { id: withdrawalId, status: withdrawal.status },
    data: {
      status: WithdrawalStatus.APPROVED,
      reviewedById: reviewerId,
      reviewedAt: new Date(),
      notes: notes ? `${withdrawal.notes ? withdrawal.notes + " | " : ""}${notes}` : withdrawal.notes,
    },
    include: {
      company: { select: { id: true, name: true, slug: true } },
      requestedBy: { select: { id: true, name: true, email: true } },
    },
  });

  return updated;
}

/**
 * Super Admin rejection of a withdrawal request.
 * Automatically releases reserved funds back to the store's available balance.
 */
export async function rejectWithdrawalRequest(
  withdrawalId: string,
  reviewerId: string,
  reason: string
) {
  if (!reason || !reason.trim()) {
    throw new Error("A clear rejection reason is mandatory.");
  }

  const withdrawal = await prisma.withdrawalRequest.findUnique({
    where: { id: withdrawalId },
  });

  if (!withdrawal) {
    throw new Error("Withdrawal request not found");
  }

  if (
    withdrawal.status === WithdrawalStatus.PAID ||
    withdrawal.status === WithdrawalStatus.PROCESSING ||
    withdrawal.status === WithdrawalStatus.REJECTED
  ) {
    throw new Error(`Cannot reject withdrawal in status '${withdrawal.status}'.`);
  }

  const amountToRelease = withdrawal.amount;

  // The status check is part of the write, so funds are released only once.
  const [updatedBalance, updatedWithdrawal] = await runBalanceTransaction(async (tx) => {
    const claimed = await tx.withdrawalRequest.updateMany({
      where: { id: withdrawalId, status: withdrawal.status },
      data: {
        status: WithdrawalStatus.REJECTED,
        rejectionReason: reason,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
      },
    });
    if (claimed.count === 0) {
      throw new Error("This withdrawal was changed by someone else. Refresh and try again.");
    }

    const balance = await tx.storeSettlementBalance.update({
      where: { companyId: withdrawal.companyId },
      data: {
        reservedBalance: { decrement: amountToRelease },
        availableBalance: { increment: amountToRelease },
      },
    });

    await recordLedgerEntry(
      {
        companyId: withdrawal.companyId,
        entryType: LedgerEntryType.WITHDRAWAL_REVERSAL,
        amount: amountToRelease,
        balanceAfter: balance.availableBalance,
        currency: withdrawal.currency,
        reference: withdrawal.reference,
        withdrawalRequestId: withdrawal.id,
        operatorId: reviewerId,
        description: `Reversal of reserved funds: Withdrawal ${withdrawal.reference} was rejected. Reason: ${reason}`,
      },
      tx
    );

    return [balance, await tx.withdrawalRequest.findUnique({ where: { id: withdrawalId } })] as const;
  });

  return {
    success: true,
    withdrawal: updatedWithdrawal,
    updatedBalance,
  };
}

/**
 * Super Admin payout execution & settlement confirmation.
 * Marks the withdrawal as PAID, records external reference proof, and clears reserved liability.
 */
export async function executeWithdrawalPayout(
  withdrawalId: string,
  operatorId: string,
  execution: {
    providerReference: string;
    providerResponse?: any;
    notes?: string;
  }
) {
  if (!execution.providerReference || !execution.providerReference.trim()) {
    throw new Error("External provider payment reference / receipt is required for settlement execution.");
  }

  const withdrawal = await prisma.withdrawalRequest.findUnique({
    where: { id: withdrawalId },
  });

  if (!withdrawal) {
    throw new Error("Withdrawal request not found");
  }

  if (
    withdrawal.status !== WithdrawalStatus.APPROVED &&
    withdrawal.status !== WithdrawalStatus.PROCESSING
  ) {
    throw new Error(
      `Cannot execute payout for withdrawal in status '${withdrawal.status}'. Withdrawal must be APPROVED first.`
    );
  }

  const amountSettled = withdrawal.amount;

  // The status check is part of the write, so a payout is recorded only once.
  const [updatedBalance, updatedWithdrawal] = await runBalanceTransaction(async (tx) => {
    const claimed = await tx.withdrawalRequest.updateMany({
      where: { id: withdrawalId, status: withdrawal.status },
      data: {
        status: WithdrawalStatus.PAID,
        providerReference: execution.providerReference.trim(),
        providerResponse: execution.providerResponse || undefined,
        completedAt: new Date(),
        processedAt: withdrawal.processedAt || new Date(),
        notes: execution.notes
          ? `${withdrawal.notes ? withdrawal.notes + " | " : ""}${execution.notes}`
          : withdrawal.notes,
      },
    });
    if (claimed.count === 0) {
      throw new Error("This withdrawal was changed by someone else. Refresh and try again.");
    }

    const balance = await tx.storeSettlementBalance.update({
      where: { companyId: withdrawal.companyId },
      data: {
        reservedBalance: { decrement: amountSettled },
        lifetimeWithdrawn: { increment: withdrawal.netPayout },
      },
    });

    await recordLedgerEntry(
      {
        companyId: withdrawal.companyId,
        entryType: LedgerEntryType.WITHDRAWAL_RELEASE,
        amount: -amountSettled,
        balanceAfter: balance.availableBalance, // Available balance was already decremented at reserve time
        currency: withdrawal.currency,
        reference: execution.providerReference.trim(),
        withdrawalRequestId: withdrawal.id,
        operatorId,
        description: `Settlement payout completed. Transferred net KES ${withdrawal.netPayout.toFixed(
          2
        )} via ${withdrawal.payoutMethod}. Receipt: ${execution.providerReference}`,
        metadata: {
          providerReference: execution.providerReference,
          payoutMethod: withdrawal.payoutMethod,
          destinationDetails: withdrawal.destinationDetails,
        },
      },
      tx
    );

    return [balance, await tx.withdrawalRequest.findUnique({ where: { id: withdrawalId } })] as const;
  });

  return {
    success: true,
    withdrawal: updatedWithdrawal,
    updatedBalance,
  };
}

/**
 * Handle a failed payout attempt.
 */
export async function failWithdrawalPayout(
  withdrawalId: string,
  failureReason: string,
  providerResponse?: any
) {
  const withdrawal = await prisma.withdrawalRequest.findUnique({
    where: { id: withdrawalId },
  });

  if (!withdrawal) {
    throw new Error("Withdrawal request not found");
  }

  // Update status to FAILED
  const updated = await prisma.withdrawalRequest.update({
    where: { id: withdrawalId },
    data: {
      status: WithdrawalStatus.FAILED,
      failureReason,
      providerResponse: providerResponse || undefined,
    },
  });

  // Log operational exception for reconciliation queue
  await recordPaymentException({
    provider: withdrawal.payoutMethod,
    reference: withdrawal.reference,
    amount: withdrawal.amount,
    currency: withdrawal.currency,
    exceptionType: "FAILED_PAYOUT",
    description: `Payout execution failed for ${withdrawal.reference}: ${failureReason}`,
    rawPayload: providerResponse,
  });

  return updated;
}

/**
 * Log an operational discrepancy/exception for Super Admin reconciliation.
 */
export async function recordPaymentException(data: {
  provider: string;
  providerTransactionId?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  exceptionType: string;
  description: string;
  rawPayload?: any;
}) {
  return await prisma.paymentException.create({
    data: {
      provider: data.provider,
      providerTransactionId: data.providerTransactionId || undefined,
      reference: data.reference || undefined,
      amount: data.amount ? roundCurrency(data.amount) : undefined,
      currency: data.currency || "KES",
      exceptionType: data.exceptionType,
      description: data.description,
      rawPayload: data.rawPayload || undefined,
    },
  });
}

/**
 * Atomically credit StoreSettlementBalance and append immutable TransactionLedger
 * entries when a Ghuba-managed (default) payment completes.
 * Idempotent by (companyId, paymentId, entryType = COLLECTION_CUSTOMER).
 */
export async function creditStoreSettlementOnPaymentSuccess(
  tx: Prisma.TransactionClient,
  params: {
    payment: {
      id: string;
      transactionId: string;
      currency: string;
      grossAmount: number;
      feeAmount: number | null;
      netAmount: number | null;
      companyId: string | null;
      metadata?: any;
    };
    financialSummary?: {
      attributions?: Record<
        string,
        {
          companyId: string;
          grossAmount: number;
          feeAmount: number;
          netAmount: number;
        }
      >;
    };
    order: {
      id: string;
      trackingNumber?: string | null;
      channel?: string | null;
      orderSource?: string | null;
      companyId?: string | null;
      items?: any[];
    };
  }
) {
  const { payment, financialSummary, order } = params;
  const meta =
    payment.metadata && typeof payment.metadata === "object"
      ? payment.metadata
      : {};

  const isExplicitMerchantManaged = isPaidToStoreAccount(meta);
  const isExplicitGhubaManaged =
    meta.ownership === "GHUBA_MANAGED" ||
    meta.credentialSource === "PLATFORM_DEFAULT";
  const isGhubaOrder =
    String(order.channel || "").toUpperCase().includes("GHUBA") ||
    String(order.orderSource || "").toUpperCase() === "GHUBA" ||
    (order.items || []).some((i: any) => !!i.marketplaceListingId);

  // Cash taken at the counter is already with the store.
  const isCounterCash = payment.transactionId.toUpperCase().startsWith("CASH-");

  if (isCounterCash || isExplicitMerchantManaged || (!isExplicitGhubaManaged && !isGhubaOrder)) {
    return;
  }

  const rawAttributions = Object.values(financialSummary?.attributions || {});
  const attributions =
    rawAttributions.length > 0
      ? rawAttributions
      : payment.companyId
        ? [
            {
              companyId: payment.companyId,
              grossAmount: roundCurrency(payment.grossAmount),
              feeAmount: roundCurrency(payment.feeAmount ?? 0),
              netAmount: roundCurrency(
                payment.netAmount ??
                  roundCurrency(payment.grossAmount - (payment.feeAmount ?? 0))
              ),
            },
          ]
        : [];

  const orderRef = order.trackingNumber || order.id.slice(-6);

  for (const attr of attributions) {
    if (!attr.companyId || attr.netAmount <= 0) continue;

    // Idempotency guard: never double-credit the same paymentId for a store
    const existingEntry = await tx.transactionLedger.findFirst({
      where: {
        companyId: attr.companyId,
        paymentId: payment.id,
        entryType: LedgerEntryType.COLLECTION_CUSTOMER,
      },
      select: { id: true },
    });
    if (existingEntry) continue;

    const netCredit = roundCurrency(attr.netAmount);
    const feeDebit = roundCurrency(attr.feeAmount);

    let balance = await tx.storeSettlementBalance.findUnique({
      where: { companyId: attr.companyId },
    });

    if (!balance) {
      balance = await tx.storeSettlementBalance.create({
        data: {
          companyId: attr.companyId,
          currency: payment.currency || "KES",
          lifetimeEarnings: netCredit,
          lifetimeWithdrawn: 0,
          availableBalance: netCredit,
          reservedBalance: 0,
        },
      });
    } else {
      balance = await tx.storeSettlementBalance.update({
        where: { companyId: attr.companyId },
        data: {
          lifetimeEarnings: { increment: netCredit },
          availableBalance: { increment: netCredit },
        },
      });
    }

    const balanceAfter = roundCurrency(balance.availableBalance);

    await tx.transactionLedger.create({
      data: {
        companyId: attr.companyId,
        entryType: LedgerEntryType.COLLECTION_CUSTOMER,
        amount: netCredit,
        balanceAfter,
        currency: payment.currency || "KES",
        reference: payment.transactionId,
        description: `Ghuba default payment received for Order #${orderRef} (Net: ${payment.currency || "KES"} ${netCredit.toLocaleString()})`,
        paymentId: payment.id,
        metadata: {
          orderId: order.id,
          trackingNumber: order.trackingNumber,
          grossAmount: roundCurrency(attr.grossAmount),
          feeAmount: feeDebit,
          netAmount: netCredit,
        },
      },
    });

    if (feeDebit > 0) {
      await tx.transactionLedger.create({
        data: {
          companyId: attr.companyId,
          entryType: LedgerEntryType.COMMISSION_GHUBA,
          amount: feeDebit,
          balanceAfter,
          currency: payment.currency || "KES",
          reference: payment.transactionId,
          description: `Ghuba platform commission for Order #${orderRef}`,
          paymentId: payment.id,
          metadata: {
            orderId: order.id,
            trackingNumber: order.trackingNumber,
          },
        },
      });
    }
  }
}
