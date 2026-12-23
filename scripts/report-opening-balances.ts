/**
 * scripts/report-opening-balances.ts  (read-only)
 *
 * Opening balances now list the payments they counted, and count only money the platform holds.
 * This lists stores whose older opening balance (a `BOOTSTRAP-` ledger entry without that list)
 * counted money the platform does not hold for them.
 * It recalculates from today's payment records, so treat the figures as a starting point.
 * It changes nothing: review each store, then correct it with a recorded adjustment.
 *
 *   npm run report:opening-balances
 */
import prisma from "../server/db/prismadb";
import { getOpeningPayments } from "../lib/payments/ledgerService";
import { getOrderIdsWithItemsOf } from "../lib/payments/openingBalance";
import { attributeOrderFinancials, DEFAULT_GHUBA_COMMISSION_RATE, roundCurrency } from "../lib/payments/attribution";
import { isHeldByPlatform } from "../lib/orders/payoutEligibility";

const CONCURRENCY = 5;

async function checkOpening({ companyId, amount, createdAt }: { companyId: string; amount: number; createdAt: Date }) {
  const [withItems, withPayments] = await Promise.all([
    getOrderIdsWithItemsOf(companyId),
    prisma.payment.findMany({ where: { companyId }, select: { orderId: true } }),
  ]);
  const orders = await prisma.customerOrder.findMany({
    where: {
      OR: [{ companyId }, { id: { in: [...withItems, ...withPayments.map((p) => p.orderId)] } }],
      createdAt: { lte: createdAt },
    },
    include: {
      items: { include: { marketplaceListing: { include: { CommissionRate: true } }, product: true, Return: true } },
      Payment: true,
    },
  });
  const deductions = await prisma.transactionLedger.findMany({
    where: { companyId, entryType: "REFUND_DEDUCTION" },
    select: { paymentId: true, amount: true },
  });

  let notHeld = 0;
  let otherStoresShare = 0;
  let orderCount = 0;
  for (const order of orders) {
    const paid = order.Payment.filter(
      (p) => p.status === "COMPLETED" && p.createdAt && p.createdAt <= createdAt && (!p.paidAt || p.paidAt <= createdAt)
    );
    let missing = 0;
    let others = 0;

    // The payments of the store's own orders were counted in full.
    for (const p of paid) {
      if (p.channel !== "GHUBA" || (p.companyId !== companyId && order.companyId !== companyId)) continue;
      const gross = p.grossAmount || p.amount || 0;
      const counted = p.netAmount || gross - (p.feeAmount || 0) - (p.refundAmount || 0);
      if (!isHeldByPlatform(p)) {
        missing += counted;
        continue;
      }
      const { attributions, totalGross } = attributeOrderFinancials({ ...order, channel: p.channel } as any);
      const ownGross = attributions[companyId]?.grossAmount ?? 0;
      if (totalGross > ownGross) others += counted * (1 - ownGross / totalGross);
    }

    // Its items in other stores' orders were counted when the order was marked paid.
    if (order.companyId !== companyId && order.paymentStatus === "COMPLETED" && !paid.some(isHeldByPlatform)) {
      for (const item of order.items) {
        if (item.marketplaceListing?.companyId !== companyId) continue;
        const returned = item.Return.filter((r) => r.status === "APPROVED").reduce((sum, r) => sum + (r.refundAmount || 0), 0);
        missing += (item.totalPrice || item.price * item.quantity) * (1 - DEFAULT_GHUBA_COMMISSION_RATE) - returned;
      }
    }
    if (missing + others <= 0) continue;

    // Refunds have already taken part of it back out.
    const deducted = deductions
      .filter((d) => order.Payment.some((p) => p.id === d.paymentId))
      .reduce((sum, d) => sum - d.amount, 0);
    const left = Math.max(0, 1 - deducted / (missing + others));
    if (left === 0) continue;
    notHeld += missing * left;
    otherStoresShare += others * left;
    orderCount++;
  }
  return { companyId, orders: orderCount, opened: amount, notHeld: roundCurrency(notHeld), otherStoresShare: roundCurrency(otherStoresShare) };
}

export async function findOverstatedOpenings() {
  const entries = await prisma.transactionLedger.findMany({
    where: { entryType: "COLLECTION_CUSTOMER", reference: { startsWith: "BOOTSTRAP-" } },
    select: { companyId: true, amount: true, createdAt: true, metadata: true },
  });
  const older = entries.filter((e) => !getOpeningPayments(e.metadata));

  const found: Awaited<ReturnType<typeof checkOpening>>[] = [];
  for (let i = 0; i < older.length; i += CONCURRENCY) {
    found.push(...(await Promise.all(older.slice(i, i + CONCURRENCY).map(checkOpening))));
  }
  const affected = found.filter((r) => r.notHeld + r.otherStoresShare > 0);

  const where = { in: affected.map((r) => r.companyId) };
  const [stores, balances] = await Promise.all([
    prisma.company.findMany({ where: { id: where }, select: { id: true, name: true } }),
    prisma.storeSettlementBalance.findMany({ where: { companyId: where }, select: { companyId: true, availableBalance: true } }),
  ]);
  return affected
    .map((r) => {
      const availableNow = roundCurrency(balances.find((b) => b.companyId === r.companyId)?.availableBalance ?? 0);
      return {
        store: stores.find((s) => s.id === r.companyId)?.name || r.companyId,
        ...r,
        availableNow,
        // More was overstated than is left, so the difference has probably been withdrawn.
        likelyWithdrawn: roundCurrency(Math.max(0, r.notHeld + r.otherStoresShare - Math.max(0, availableNow))),
      };
    })
    .sort((a, b) => b.notHeld + b.otherStoresShare - (a.notHeld + a.otherStoresShare));
}

if (require.main === module) {
  findOverstatedOpenings()
    .then((rows) => {
      console.log(`Stores whose older opening balance counted money the platform does not hold for them: ${rows.length}.`);
      if (rows.length) console.table(rows);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Report failed:", err);
      process.exit(1);
    });
}
