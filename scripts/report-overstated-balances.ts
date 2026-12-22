/**
 * scripts/report-overstated-balances.ts  (read-only)
 *
 * Before the double-payout fix, approving an order payout did not reduce the store's withdrawable
 * balance, and refunding a customer did not either. This lists the stores whose balance still
 * includes money that was already paid out or returned.
 * It changes nothing: review each store, then correct it with a recorded adjustment.
 *
 *   npm run report:overstated-balances
 */
import prisma from "../server/db/prismadb";
import { getRefundDeductions, isOrderInBalance, loadPayoutFunding } from "../lib/payments/ledgerService";
import { roundCurrency } from "../lib/payments/attribution";

async function main() {
  // Old order payouts were logged with a positive amount; the fix logs them as negative.
  const entries = await prisma.transactionLedger.findMany({
    where: { entryType: "WITHDRAWAL_RELEASE", amount: { gt: 0 } },
    select: { companyId: true, amount: true, reference: true, metadata: true },
  });
  const payouts = entries.flatMap((e) => {
    const orderId = (e.metadata as any)?.orderId;
    return typeof orderId === "string" ? [{ ...e, orderId }] : [];
  });
  const payments = await prisma.payment.findMany({
    where: { orderId: { in: payouts.map((p) => p.orderId) }, status: "COMPLETED" },
    select: { id: true, orderId: true, status: true, createdAt: true },
  });
  const funding = await loadPayoutFunding(payouts.map((p) => p.companyId), payments.map((p) => p.id));

  const overstated = new Map<string, { orders: number; amount: number }>();
  for (const p of payouts) {
    // Money that never reached the balance was not left behind in it.
    if (!isOrderInBalance(funding, p.companyId, payments.filter((x) => x.orderId === p.orderId))) continue;
    const row = overstated.get(p.companyId) || { orders: 0, amount: 0 };
    overstated.set(p.companyId, { orders: row.orders + 1, amount: row.amount + p.amount });
  }

  const refunds = await prisma.payment.findMany({
    where: { status: "REFUNDED" },
    select: { orderId: true },
    distinct: ["orderId"],
  });
  const missedRefunds = (await Promise.all(refunds.map((r) => getRefundDeductions(r.orderId)))).flat();
  if (missedRefunds.length) {
    console.log("Refunds not yet taken out of a store's balance:");
    console.table(missedRefunds.map(({ companyId, orderRef, amount, currency }) => ({ companyId, orderRef, amount, currency })));
  } else {
    console.log("Every recorded refund has been taken out of the stores' balances.");
  }

  const stores = await prisma.company.findMany({
    where: { id: { in: [...overstated.keys()] } },
    select: { id: true, name: true },
  });
  const names = new Map(stores.map((s) => [s.id, s.name]));
  const rows = [...overstated].map(([companyId, { orders, amount }]) => {
    const available = roundCurrency(funding.available.get(companyId) ?? 0);
    return {
      store: names.get(companyId) || companyId,
      companyId,
      orderPayouts: orders,
      overstatedBy: roundCurrency(amount),
      availableNow: available,
      // More was overstated than is left, so the difference has probably been withdrawn as well.
      likelyPaidTwice: roundCurrency(Math.max(0, amount - available)),
    };
  });

  console.log(`Order payouts recorded before the fix: ${payouts.length}. Stores with an overstated balance: ${rows.length}.`);
  if (rows.length) console.table(rows.sort((a, b) => b.overstatedBy - a.overstatedBy));
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Report failed:", err);
    process.exit(1);
  });
