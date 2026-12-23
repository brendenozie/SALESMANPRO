import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

// Helper: start of day
const getStartOfDay = (date: Date) => {
  const newDate = new Date(date);
  newDate.setHours(0, 0, 0, 0);
  return newDate;
};

export const GET = withApiHandler(
  async (_request, { params }) => {
    const companyId = params?.slug as string;

    try {
      const isObjectId = /^[0-9a-fA-F]{24}$/.test(companyId);
      const company = await prisma.company.findFirst({
        where: {
          OR: [
            ...(isObjectId ? [{ id: companyId }] : []),
            { slug: companyId },
          ],
        },
        select: { id: true, currency: true, name: true, slug: true },
      });

      if (!company) {
        return formatResponse(false, { message: "Company not found" }, "Not found", 404);
      }

      const resolvedCompanyId = company.id;
      const cacheKey = buildTenantCacheKey(resolvedCompanyId, "ecommerce", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) {}

      const currency = company.currency || "KES";
      const companyName = company.name || "Your Company";
      const monthlyTarget = 50000;

      const now = new Date();
      const todayStart = getStartOfDay(now);
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      // --- Parallelized Counts and Simple KPIs ---
      const [
        newClients,
        totalClients,
        lowStock,
        communicationsToday,
        pendingOrders,
        pendingRequests,
        openTasksCount,
        overdueTasksCount,
        pendingTasksListRaw,
        recentOrdersRaw,
        activePromotionsRaw,
        customerOrderTodayAgg,
        completedOrdersToday,
        commissionAgg,
        monthlyAggOrders,
        agentSalesGroup,
        salesLast7DaysArr,
      ] = await Promise.all([
        prisma.consumer.count({
          where: { createdAt: { gte: todayStart }, companyId: resolvedCompanyId },
        }),
        prisma.consumer.count({
          where: { companyId: resolvedCompanyId },
        }),
        prisma.inventoryItem.count({
          where: { quantity: { lte: 5 }, companyId: resolvedCompanyId },
        }),
        prisma.conversation.count({
          where: { createdAt: { gte: todayStart }, companyId: resolvedCompanyId },
        }),
        prisma.customerOrder.count({
          where: { status: "PENDING", companyId: resolvedCompanyId },
        }),
        prisma.request.count({
          where: { status: "PENDING", companyId: resolvedCompanyId },
        }),
        prisma.task.count({
          where: { status: "PENDING", companyId: resolvedCompanyId },
        }),
        prisma.task.count({
          where: {
            companyId: resolvedCompanyId,
            dueDate: { lt: todayStart },
            NOT: { status: "COMPLETED" },
          },
        }),
        prisma.task.findMany({
          where: { companyId: resolvedCompanyId, status: "PENDING" },
          orderBy: { dueDate: "asc" },
          take: 5,
          select: { id: true, taskName: true, dueDate: true },
        }),
        prisma.customerOrder.findMany({
          where: { companyId: resolvedCompanyId },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            name: true,
            status: true,
            totalFinalPrice: true,
            createdAt: true,
          },
        }),
        prisma.promotion.findMany({
          where: { companyId: resolvedCompanyId, endsAt: { gte: now } },
          orderBy: { endsAt: "asc" },
          take: 5,
          select: { id: true, title: true, description: true, badgeText: true },
        }),
        prisma.customerOrder.aggregate({
          where: {
            createdAt: { gte: todayStart },
            companyId: resolvedCompanyId,
            status: { notIn: ["CANCELLED", "FAILED"] },
          },
          _sum: { totalFinalPrice: true, totalPrice: true },
          _count: { id: true },
        }),
        prisma.customerOrder.count({
          where: {
            status: "COMPLETED",
            createdAt: { gte: todayStart },
            companyId: resolvedCompanyId,
          },
        }),
        prisma.commission.aggregate({
          where: { createdAt: { gte: todayStart }, companyId: resolvedCompanyId },
          _sum: { commissionEarned: true },
        }),
        prisma.customerOrder.aggregate({
          where: {
            createdAt: { gte: monthStart },
            companyId: resolvedCompanyId,
            status: { notIn: ["CANCELLED", "FAILED"] },
          },
          _sum: { totalFinalPrice: true, totalPrice: true },
        }),
        prisma.clientInventoryLog.groupBy({
          by: ["salesAgentId"],
          where: {
            createdAt: { gte: monthStart },
            salesAgent: { companyId: resolvedCompanyId },
          },
          _sum: { totalPrice: true },
          orderBy: { _sum: { totalPrice: "desc" } },
          take: 1,
        }),
        (async () => {
          const daysMap = new Map<string, { name: string; total: number; dateStr: string }>();
          const dayKeys: string[] = [];

          for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, "0");
            const day = String(d.getDate()).padStart(2, "0");
            const dateStr = `${y}-${m}-${day}`;
            const name = d.toLocaleDateString("en-US", { weekday: "short" });
            daysMap.set(dateStr, { name, total: 0, dateStr });
            dayKeys.push(dateStr);
          }

          const sevenDaysAgoStart = getStartOfDay(new Date());
          sevenDaysAgoStart.setDate(sevenDaysAgoStart.getDate() - 6);

          const recentOrders = await prisma.customerOrder.findMany({
            where: {
              companyId: resolvedCompanyId,
              createdAt: { gte: sevenDaysAgoStart },
              status: { notIn: ["CANCELLED", "FAILED"] },
            },
            select: {
              createdAt: true,
              totalFinalPrice: true,
              totalPrice: true,
            },
          }).catch(() => []);

          for (const order of recentOrders) {
            if (!order.createdAt) continue;
            const od = new Date(order.createdAt);
            const y = od.getFullYear();
            const m = String(od.getMonth() + 1).padStart(2, "0");
            const day = String(od.getDate()).padStart(2, "0");
            const dateStr = `${y}-${m}-${day}`;
            
            const val = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
            const entry = daysMap.get(dateStr);
            if (entry) {
              entry.total += val;
            } else {
              const weekday = od.toLocaleDateString("en-US", { weekday: "short" });
              for (const item of daysMap.values()) {
                if (item.name === weekday) {
                  item.total += val;
                  break;
                }
              }
            }
          }

          return dayKeys.map((key) => {
            const entry = daysMap.get(key)!;
            return {
              name: entry.name,
              total: Math.round(entry.total * 100) / 100,
            };
          });
        })(),
      ]);

      const todaySales = customerOrderTodayAgg._sum.totalFinalPrice || customerOrderTodayAgg._sum.totalPrice || 0;
      const totalOrdersToday = customerOrderTodayAgg._count.id || 0;
      const averageOrderValueToday = totalOrdersToday > 0 ? todaySales / totalOrdersToday : 0;
      const commissionEarned = commissionAgg._sum.commissionEarned || 0;
      const totalRevenueMonth = monthlyAggOrders._sum.totalFinalPrice || monthlyAggOrders._sum.totalPrice || 0;
      const monthlyTargetProgress = monthlyTarget > 0 ? Math.min(100, (totalRevenueMonth / monthlyTarget) * 100) : 0;

      const activityBreakdown = {
        pendingOrders: pendingOrders || 0,
        pendingRequests: pendingRequests || 0,
        openTasks: openTasksCount || 0,
      };

      const pendingTasksList = pendingTasksListRaw.map((t) => ({
        id: t.id,
        taskName: t.taskName ?? "Task",
        dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : null,
      }));

      const recentOrders = recentOrdersRaw.map((o) => ({
        id: o.id,
        name: o.name ?? "N/A",
        status: o.status ?? "UNKNOWN",
        totalPrice: typeof o.totalFinalPrice === "number" ? o.totalFinalPrice : 0,
        createdAt: o.createdAt ? new Date(o.createdAt).toISOString() : undefined,
      }));

      const activePromotions = activePromotionsRaw.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description ?? null,
        badgeText: p.badgeText ?? null,
      }));

      let topAgent = { name: "N/A", totalSales: 0 };
      if (agentSalesGroup.length > 0) {
        const topAgentId = agentSalesGroup[0].salesAgentId;
        const totalSales = agentSalesGroup[0]._sum.totalPrice || 0;
        const agentUser = await prisma.salesAgent.findUnique({
          where: { id: topAgentId },
          select: { user: { select: { name: true } } },
        });
        topAgent = {
          name: agentUser?.user?.name || "Unknown Agent",
          totalSales: totalSales,
        };
      }

      const response = {
        slug: company.slug || resolvedCompanyId,
        companyName,
        currency,
        todaySales: Math.round(todaySales * 100) / 100,
        completedOrdersToday,
        averageOrderValueToday: Math.round(averageOrderValueToday * 100) / 100,
        totalRevenueMonth: Math.round(totalRevenueMonth * 100) / 100,
        monthlyTarget,
        monthlyTargetProgress: Math.round(monthlyTargetProgress),
        newClients,
        totalClients,
        topAgent: {
          name: topAgent.name,
          totalSales: Math.round(topAgent.totalSales * 100) / 100,
        },
        lowStock,
        overdueTasksCount,
        activityBreakdown,
        commissionEarned: Math.round(commissionEarned * 100) / 100,
        communicationsToday,
        pendingTasksList,
        recentOrders,
        activePromotions,
        salesLast7Days: salesLast7DaysArr,
      };

      try {
        await cacheSet(cacheKey, response, 60);
      } catch (e) {
        console.error("Failed to cache ecommerce dashboard data:", e);
      }

      return formatResponse(true, response);
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return formatResponse(false, {
        message: "Failed to fetch dashboard data",
        error: errorMessage,
      }, errorMessage, 500);
    }
  },
  { requireAuth: true, requireTenant: true, companyFromSlug: true },
);
