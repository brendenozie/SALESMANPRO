import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { subMonths, startOfMonth, endOfMonth, format, isWithinInterval } from "date-fns";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const months = Array.from({ length: 6 }).map((_, i) => subMonths(new Date(), i)).reverse();

      const cacheKey = buildTenantCacheKey(companyId, "trend", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const trendData = await Promise.all(
        months.map(async (date) => {
          const start = startOfMonth(date);
          const end = endOfMonth(date);

          // 1. Sum Expenses for this specific month
          const expenses = await prisma.expense.aggregate({
            where: {
              date: { gte: start, lte: end },
              status: "Paid",
              companyId,
            },
            _sum: { amount: true },
          });

          // 2. Fetch records that had ANY activity in this month
          const records = await prisma.studentFeeRecord.findMany({
            where: {
              student: { companyId },
              lastPaymentDate: { gte: format(start, "yyyy-MM-dd") },
            },
            take: 2000,
          });

          let monthlyIncome = 0;
          records.forEach((record) => {
            const payments = (record.payments as any[]) || [];
            payments.forEach((p) => {
              const paymentDate = new Date(p.date);
              if (!isNaN(paymentDate.getTime()) && isWithinInterval(paymentDate, { start, end })) {
                monthlyIncome += Number(p.amount) || 0;
              }
            });
          });

          return {
            month: format(date, "MMM"),
            income: monthlyIncome,
            expenses: expenses._sum.amount || 0,
          };
        })
      );

      try {
        if (trendData) {
          await cacheSet(cacheKey, trendData, 60);
        }
      } catch (e) {}

      return formatResponse(true, trendData, "Trend data fetched successfully", 200);
    } catch (error) {
      console.error(error);
      return formatResponse(false, null, "Trend calculation failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.reports", "reports.finance", "finance.view"] }
);
