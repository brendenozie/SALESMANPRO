/**
 * lib/events/ticketSettlement.ts
 *
 * Ticket money the platform's gateway account received for a store: credited to the store's
 * withdrawable balance less commission, and taken back when the gateway refunds the customer.
 *
 * Only money a gateway confirmed is ever credited. An order marked paid by staff is not, because
 * nothing reached the platform.
 */
import { LedgerEntryType, type Prisma } from "@prisma/client";
import { DEFAULT_GHUBA_COMMISSION_RATE, roundCurrency } from "@/lib/payments/attribution";
import { recordLedgerEntry, recordPaymentException } from "@/lib/payments/ledgerService";

interface TicketMoney {
  companyId: string;
  /** The checkout reference: one credit per checkout. */
  reference: string;
  currency: string;
}

/** Inside the caller's transaction. The balance record must exist (`getOrCreateStoreSettlementBalance`). */
export async function creditTicketSale(tx: Prisma.TransactionClient, sale: TicketMoney & { gross: number; eventTitle: string; kind?: string; description?: string }) {
  const { companyId, reference, currency } = sale;
  const known = await tx.transactionLedger.findFirst({
    where: { companyId, reference, entryType: LedgerEntryType.COLLECTION_CUSTOMER },
    select: { id: true },
  });
  if (known || sale.gross <= 0) return false;
  const gross = roundCurrency(sale.gross);
  const fee = roundCurrency(gross * DEFAULT_GHUBA_COMMISSION_RATE);
  const net = roundCurrency(gross - fee);
  const balance = await tx.storeSettlementBalance.update({
    where: { companyId },
    data: { lifetimeEarnings: { increment: net }, availableBalance: { increment: net } },
  });
  const entry = { companyId, reference, currency, balanceAfter: balance.availableBalance };
  await recordLedgerEntry(
    {
      ...entry,
      entryType: LedgerEntryType.COLLECTION_CUSTOMER,
      amount: net,
      description: sale.description || `Ticket sales for ${sale.eventTitle}, order ${reference}`,
      metadata: { kind: sale.kind || "EVENT_TICKETS", grossAmount: gross, feeAmount: fee, netAmount: net },
    },
    tx,
  );
  await recordLedgerEntry(
    { ...entry, entryType: LedgerEntryType.COMMISSION_GHUBA, amount: fee, description: `Platform commission for ${sale.description || `ticket order ${reference}`}` },
    tx,
  );
  return true;
}

/**
 * Takes a gateway refund out of the balance, giving back the commission on the refunded part. The
 * balance may go below zero when the store already withdrew the money. Returns the total refunded so far.
 */
export async function deductTicketRefund(tx: Prisma.TransactionClient, refund: TicketMoney & { amount: number; refundId: string; kind?: string }): Promise<number> {
  const { companyId, reference, currency } = refund;
  const refundReference = `${reference}-REFUND-${refund.refundId}`;
  const [credit, earlier] = await Promise.all([
    tx.transactionLedger.findFirst({ where: { companyId, reference, entryType: LedgerEntryType.COLLECTION_CUSTOMER } }),
    tx.transactionLedger.findMany({
      where: { companyId, reference: { startsWith: `${reference}-REFUND-` }, entryType: LedgerEntryType.REFUND_DEDUCTION },
    }),
  ]);
  const before = earlier.reduce((sum, e) => sum + Number((e.metadata as any)?.refundedAmount || 0), 0);
  if (earlier.some((e) => e.reference === refundReference)) return before;
  const total = before + refund.amount;
  const gross = Number((credit?.metadata as any)?.grossAmount || 0);
  if (!credit || gross <= 0) return total;

  const deducted = earlier.reduce((sum, e) => sum - e.amount, 0);
  const amount = roundCurrency(credit.amount * Math.min(1, total / gross) - deducted);
  if (amount <= 0) return total;
  const balance = await tx.storeSettlementBalance.update({
    where: { companyId },
    data: { lifetimeEarnings: { decrement: amount }, availableBalance: { decrement: amount } },
  });
  await recordLedgerEntry(
    {
      companyId,
      currency,
      entryType: LedgerEntryType.REFUND_DEDUCTION,
      amount: -amount,
      balanceAfter: balance.availableBalance,
      reference: refundReference,
      description: `Customer refund for ${refund.kind === "MEDIA" ? "content" : refund.kind === "TRAVEL" ? "travel" : refund.kind === "FITNESS" ? "gym" : "ticket"} order ${reference}`,
      metadata: { kind: refund.kind || "EVENT_TICKETS", refundedAmount: refund.amount },
    },
    tx,
  );
  return total;
}

/** Balances hold one currency, so money in another is passed to the platform's team instead of being added up wrongly. */
export async function reportUncredited(sale: TicketMoney & { gross: number; kind?: string }) {
  await recordPaymentException({
    provider: sale.kind || "EVENT_TICKETS",
    reference: sale.reference,
    amount: sale.gross,
    currency: sale.currency,
    exceptionType: "TICKET_SALE_NOT_CREDITED",
    description: `${sale.kind === "MEDIA" ? "Content" : sale.kind === "TRAVEL" ? "Travel" : sale.kind === "FITNESS" ? "Gym" : "Ticket"} order ${sale.reference} was collected for store ${sale.companyId} in ${sale.currency}, which is not its balance currency.`,
  });
}
