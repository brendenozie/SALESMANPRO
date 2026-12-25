/**
 * lib/lms/revenue.ts
 *
 * What each course earned, from orders the gateway confirmed. An order for several courses is split by their prices,
 * so the parts add up to what the learner paid. The dashboard and instructor payouts both read this.
 */
import prisma from "@/server/db/prismadb";

export async function courseRevenue(companyId: string) {
  const courses = await prisma.course.findMany({ where: { companyId }, select: { id: true, price: true } });
  const byCourse = new Map<string, number>();
  const result = { byCourse, total: 0, returned: 0 };
  if (courses.length === 0) return result;
  const ids = new Set(courses.map((c) => c.id));
  const orders = await prisma.customerOrder.findMany({
    where: { companyId, paymentStatus: { in: ["COMPLETED", "REFUNDED"] }, items: { some: { productId: { in: [...ids] } } } },
    select: { totalFinalPrice: true, totalPrice: true, paymentStatus: true, items: { select: { productId: true, price: true, quantity: true } }, Payment: { select: { status: true, amount: true } } },
  });
  for (const order of orders) {
    const paid = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
    const refunded = Math.min(paid, order.Payment.filter((p) => p.status === "REFUNDED").reduce((sum, p) => sum + Number(p.amount || 0), 0));
    const kept = order.paymentStatus === "REFUNDED" ? 0 : paid - refunded;
    result.returned += paid - kept;
    const value = (i: (typeof order.items)[number]) => Number(i.price || 0) * Number(i.quantity || 1);
    const whole = order.items.reduce((sum, i) => sum + value(i), 0);
    for (const item of order.items) {
      if (!item.productId || !ids.has(item.productId)) continue;
      const part = whole > 0 ? (value(item) / whole) * kept : kept / order.items.length;
      byCourse.set(item.productId, (byCourse.get(item.productId) || 0) + part);
      result.total += part;
    }
  }
  for (const [id, amount] of byCourse) byCourse.set(id, Math.round(amount * 100) / 100);
  result.total = Math.round(result.total * 100) / 100;
  return result;
}
