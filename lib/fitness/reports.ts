/**
 * lib/fitness/reports.ts
 *
 * Money a gym received, each payment counted once and on the day it came in:
 *  - payments recorded on memberships and on class and session bookings
 *  - paid orders (POS, programmes, packages). A membership sold through one keeps no money of its own.
 */
import prisma from "@/server/db/prismadb";
import { getRefundedShare } from "@/lib/orders/payoutEligibility";
import { DAY, entriesOf, FITNESS_BOOKING, money, type PaymentEntry } from "./rules";

interface Income { at: Date; amount: number; source: "memberships" | "sessions" | "orders" }

export async function listIncome(companyId: string, from: Date, to = new Date()): Promise<Income[]> {
  // A record is written whenever a payment on it is settled, so older ones cannot hold newer money.
  const changed = { companyId, updatedAt: { gte: from } };
  const [memberships, bookings, orders] = await Promise.all([
    prisma.fitnessMembership.findMany({ where: { ...changed, amountPaid: { gt: 0 } }, select: { payments: true } }),
    prisma.booking.findMany({ where: { ...changed, ...FITNESS_BOOKING, amountPaid: { gt: 0 } }, select: { payments: true } }),
    prisma.customerOrder.findMany({
      where: { companyId, paymentStatus: "COMPLETED", status: { notIn: ["CANCELLED", "FAILED"] as any }, createdAt: { gte: new Date(from.getTime() - 30 * DAY), lte: to } },
      select: { totalFinalPrice: true, transactionDate: true, createdAt: true, Payment: { select: { status: true, amount: true, grossAmount: true } } } as any,
    }) as any,
  ]);
  const income: Income[] = [];
  const add = (at: Date, amount: number, source: Income["source"]) => at >= from && at <= to && amount !== 0 && income.push({ at, amount, source });
  const read = (rows: Array<{ payments: unknown }>, source: Income["source"]) => {
    for (const row of rows) {
      for (const e of entriesOf(row) as PaymentEntry[]) if (e.status === "PAID") add(new Date(e.settledAt || e.at), e.type === "REFUND" ? -e.amount : e.amount, source);
    }
  };
  read(memberships, "memberships");
  read(bookings, "sessions");
  for (const o of orders as any[]) {
    const total = Number(o.totalFinalPrice || 0);
    add(new Date(o.transactionDate || o.createdAt), money(total * (1 - getRefundedShare(o.Payment || [], total))), "orders");
  }
  return income;
}

export const sumIncome = (income: Income[], from?: Date, to?: Date) => money(income.filter((i) => (!from || i.at >= from) && (!to || i.at <= to)).reduce((t, i) => t + i.amount, 0));

/** What members and customers still owe. */
export async function outstandingBalance(companyId: string) {
  const [memberships, sessions, orders] = await Promise.all([
    prisma.fitnessMembership.findMany({ where: { companyId, price: { gt: 0 }, status: { in: ["ACTIVE", "SUSPENDED", "EXPIRED"] } }, select: { price: true, amountPaid: true } }),
    prisma.booking.aggregate({ where: { companyId, ...FITNESS_BOOKING, status: { in: ["CONFIRMED", "ATTENDED", "COMPLETED", "NO_SHOW"] }, balanceDue: { gt: 0 } }, _sum: { balanceDue: true } }),
    prisma.customerOrder.aggregate({ where: { companyId, paymentStatus: "PENDING", status: { notIn: ["CANCELLED", "FAILED"] as any } }, _sum: { totalFinalPrice: true } }),
  ]);
  return money(memberships.reduce((t, m) => t + Math.max(0, (m.price || 0) - (m.amountPaid || 0)), 0) + (sessions._sum.balanceDue || 0) + (orders._sum.totalFinalPrice || 0));
}
