import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";

export const GET = withApiHandler(
  async (request, { params }) => {
    const rawCompanyIdentifier = params?.slug as string;

    const auth = await authorizeFinanceTenant(request, null, rawCompanyIdentifier);
    if (!auth.authorized) {
      return auth.response;
    }

    const companyId = auth.companyId;
    const userId = auth.userId;

    try {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      const cacheKey = buildTenantCacheKey(companyId, "finance-legal", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const [
        company,
        totalClients,
        activeContracts,
        pendingInvoices,
        outstandingReceivablesAgg,
        revenueData,
        paidInvoicesMonthAgg,
        expensesMonthAgg,
        pendingExpensesCount,
        scheduledMeetings,
        activeCases,
        totalDocuments,
        tasks,
        caseDistribution,
        historicalBilling,
        historicalPaidInvoices,
      ] = await prisma.$transaction([
        prisma.company.findUnique({
          where: { id: companyId },
          select: { currency: true, name: true },
        }),

        // 1. Total Clients
        prisma.client.count({ where: { companyId } }),

        // 2. Active Contracts
        prisma.offerContract.count({ where: { companyId, status: { in: ["Pending", "Accepted"] } } }),

        // 3. Pending / Overdue Invoices
        prisma.invoice.count({
          where: { companyId, status: { in: ["PENDING", "OVERDUE", "PARTIALLY_PAID"] } },
        }),

        // 4. Total Outstanding Receivables
        prisma.invoice.aggregate({
          _sum: { amountDue: true },
          where: { companyId, status: { in: ["PENDING", "OVERDUE", "PARTIALLY_PAID"] } },
        }),

        // 5. Billing Transactions This Month
        prisma.billingTransaction.aggregate({
          _sum: { amount: true },
          where: { companyId, status: "COMPLETED", transactionDate: { gte: monthStart } },
        }),

        // 6. Paid Invoices This Month
        prisma.invoice.aggregate({
          _sum: { amountPaid: true },
          where: { companyId, issueDate: { gte: monthStart }, amountPaid: { gt: 0 } },
        }),

        // 7. Approved/Paid Expenses This Month
        prisma.expense.aggregate({
          _sum: { amount: true },
          where: { companyId, date: { gte: monthStart }, status: { in: ["Approved", "Paid", "Reconciled"] } },
        }),

        // 8. Pending Expense Approvals
        prisma.expense.count({
          where: { companyId, status: { in: ["Pending Approval", "Submitted"] } },
        }),

        // 9. Scheduled Meetings for Today
        prisma.financeAppointment.count({
          where: { companyId, status: { in: ["SCHEDULED", "CONFIRMED"] }, date: { gte: todayStart, lte: todayEnd } },
        }),

        // 10. Active Legal/Finance Cases
        prisma.case.count({
          where: { companyId, status: { in: ["PENDING", "ACTIVE"] } },
        }),

        // 11. Documents Count
        prisma.document.count({ where: { companyId } }),

        // 12. Critical Tasks (assigned to user or company-wide pending deadlines)
        prisma.task.findMany({
          where: {
            companyId,
            status: "PENDING",
            dueDate: { gte: todayStart, lte: new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000) },
          },
          take: 5,
          orderBy: { dueDate: "asc" },
          select: { id: true, taskName: true, dueDate: true, dueTime: true, assignedToId: true },
        }),

        // 13. Case Distribution Data
        prisma.case.groupBy({
          by: ["caseType"],
          where: { companyId },
          _count: { _all: true },
          orderBy: { caseType: "asc" },
        }),

        // 14. Last 6 months BillingTransaction history
        prisma.billingTransaction.findMany({
          where: { companyId, status: "COMPLETED", transactionDate: { gte: sixMonthsAgo } },
          select: { amount: true, transactionDate: true },
        }),

        // 15. Last 6 months Invoice collections history
        prisma.invoice.findMany({
          where: { companyId, issueDate: { gte: sixMonthsAgo }, amountPaid: { gt: 0 } },
          select: { amountPaid: true, issueDate: true },
        }),
      ]);

      // Build 6-month revenue buckets from real records
      const monthBuckets: { key: string; label: string; total: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const label = d.toLocaleDateString("en-US", { month: "short" });
        monthBuckets.push({ key, label, total: 0 });
      }

      for (const tx of historicalBilling) {
        const d = new Date(tx.transactionDate);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const bucket = monthBuckets.find((b) => b.key === key);
        if (bucket) bucket.total += Number(tx.amount || 0);
      }

      for (const inv of historicalPaidInvoices) {
        const d = new Date(inv.issueDate);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const bucket = monthBuckets.find((b) => b.key === key);
        if (bucket) bucket.total += Number(inv.amountPaid || 0);
      }

      const revenueThisMonth =
        Number(revenueData._sum.amount || 0) + Number(paidInvoicesMonthAgg._sum.amountPaid || 0);

      const responseData = {
        currency: company?.currency || "KES",
        companyName: company?.name || "Finance & Legal",
        metrics: {
          totalClients,
          activeContracts,
          pendingInvoices,
          revenueThisMonth,
          scheduledMeetings,
          outstandingReceivables: Number(outstandingReceivablesAgg._sum.amountDue || 0),
          expensesThisMonth: Number(expensesMonthAgg._sum.amount || 0),
          pendingExpenses: pendingExpensesCount,
          activeCases,
          totalDocuments,
        },
        tasks: tasks
          .filter((t) => !t.assignedToId || t.assignedToId === userId)
          .map((task) => ({
            id: task.id,
            name: task.taskName,
            dueDate: task.dueDate?.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) || "Today",
            dueTime: task.dueTime || "Any time",
          })),
        charts: {
          caseDistribution: caseDistribution.map((item) => ({
            type: item.caseType,
            count: (item._count as any)?._all ?? 0,
          })),
          revenueGrowth: monthBuckets.map((b) => Math.round(b.total * 100) / 100),
          revenueMonthLabels: monthBuckets.map((b) => b.label),
        },
      };

      try {
        await cacheSet(cacheKey, responseData, 60);
      } catch (e) {
        console.error("Failed to cache finance/legal dashboard data:", e);
      }

      return formatResponse(true, responseData);
    } catch (error) {
      console.error("Error fetching finance/legal dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, { message: "Failed to fetch dashboard data", error: errorMessage }, "Error", 500);
    }
  },
  { requireAuth: true }
);
