import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { isWithinInterval } from "date-fns";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const { searchParams } = new URL(req.url);
    const start = searchParams.get("start") || new Date(new Date().getFullYear(), 0, 1).toISOString();
    const end = searchParams.get("end") || new Date().toISOString();

    const startDate = new Date(start);
    const endDate = new Date(end);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return formatResponse(false, null, "Invalid start or end date", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "profit-loss", { endDate, startDate });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    try {
      // 1. Fetch Expenses grouped by Category
      const expensesByCategory = await prisma.expense.groupBy({
        by: ["category"],
        where: {
          companyId,
          date: { gte: startDate, lte: endDate },
          status: "Paid",
        },
        _sum: { amount: true },
      });

      // 2. Fetch Fee Records with relevant payments
      const feeRecords = await prisma.studentFeeRecord.findMany({
        where: {
          student: { companyId },
        },
        take: 5000,
      });

      let totalIncome = 0;
      const incomeSources = { Tuition: 0, Other: 0 };

      feeRecords.forEach((record) => {
        const payments = (record.payments as any[]) || [];
        if (payments.length > 0) {
          let hasCountedPayment = false;
          payments.forEach((p) => {
            const pAmount = Number(p.amount) || 0;
            if (p.date) {
              const pDate = new Date(p.date);
              if (!isNaN(pDate.getTime()) && isWithinInterval(pDate, { start: startDate, end: endDate })) {
                totalIncome += pAmount;
                incomeSources.Tuition += pAmount;
                hasCountedPayment = true;
              }
            } else {
              totalIncome += pAmount;
              incomeSources.Tuition += pAmount;
              hasCountedPayment = true;
            }
          });
          if (!hasCountedPayment && record.amountPaid && record.amountPaid > 0) {
            totalIncome += Number(record.amountPaid);
            incomeSources.Tuition += Number(record.amountPaid);
          }
        } else if (record.amountPaid && record.amountPaid > 0) {
          const paid = Number(record.amountPaid) || 0;
          totalIncome += paid;
          incomeSources.Tuition += paid;
        }
      });

      const totalExpenses = expensesByCategory.reduce((acc, curr) => acc + (curr._sum.amount || 0), 0);

      const responseData = {
        netSurplus: totalIncome - totalExpenses,
        totalIncome,
        totalExpenses,
        incomeBreakdown: [
          {
            label: "Student Fees",
            value: totalIncome,
            percent: 100,
          },
        ],
        expenseBreakdown: expensesByCategory.map((exp) => ({
          label: exp.category,
          value: exp._sum.amount || 0,
          percent: totalExpenses > 0 ? ((exp._sum.amount || 0) / totalExpenses) * 100 : 0,
        })),
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {}

      return formatResponse(true, responseData, "Profit/Loss data fetched successfully", 200);
    } catch (error) {
      console.error(error);
      return formatResponse(false, null, "Aggregation failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.reports", "reports.finance", "finance.view"] }
);
