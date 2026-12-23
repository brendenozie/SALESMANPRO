import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { startOfDay, subDays } from "date-fns";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

  async function getAnalytics(_req: Request, context: HandlerContext) {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const cacheKey = buildTenantCacheKey(companyId, "property-analytics", {});
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { currency: true },
      });
      const currency = company?.currency || "KES";

      const totalBeds = await prisma.hostelRoom.aggregate({
        where: { block: { companyId } },
        _sum: { capacity: true },
      });

      const activeAllocations = await prisma.hostelAllocation.count({
        where: {
          status: "ACTIVE",
          room: { block: { companyId } },
        },
      });

      const totalCapacity = totalBeds._sum.capacity || 0;
      const occupancyRate =
      totalCapacity > 0 ? ((activeAllocations / totalCapacity) * 100).toFixed(1) : "0";

      const resolvedTickets = await prisma.hostelMaintenanceRequest.findMany({
        where: {
          room: { block: { companyId } },
          status: "COMPLETED",
          resolvedDate: { not: null },
        },
        select: { createdAt: true, resolvedDate: true },
        take: 1000,
      });

      const totalRepairTime = resolvedTickets.reduce((acc, ticket) => {
        if (!ticket.resolvedDate) return acc;
        return acc + (ticket.resolvedDate.getTime() - ticket.createdAt.getTime());
      }, 0);

      const mttr =
        resolvedTickets.length > 0
          ? (totalRepairTime / resolvedTickets.length / 3600000).toFixed(1)
          : "0";

      const sevenDaysAgo = subDays(startOfDay(new Date()), 7);
      const visitorCount = await prisma.hostelVisitor.count({
        where: { companyId, checkIn: { gte: sevenDaysAgo } },
      });

      const fees = await prisma.hostelFee.aggregate({
        where: { companyId },
        _sum: { totalAmount: true, amountPaid: true },
      });
      const invoicedRevenue = fees._sum.totalAmount || 0;
      const collectedRevenue = fees._sum.amountPaid || 0;
      const outstandingBalance = Math.max(invoicedRevenue - collectedRevenue, 0);
      const revenue = collectedRevenue;

      const blocks = await prisma.hostelBlock.findMany({
        where: { companyId },
        include: {
          rooms: {
            include: {
              allocations: { where: { status: "ACTIVE" } },
            },
          },
        },
      });

      const wingData = blocks.map((block, index) => {
        const blockCapacity = block.rooms.reduce((acc, r) => acc + r.capacity, 0);
        const blockOccupancy = block.rooms.reduce((acc, r) => acc + r.allocations.length, 0);
        const percentage = blockCapacity > 0 ? Math.round((blockOccupancy / blockCapacity) * 100) : 0;

        const colors = ["bg-indigo-500", "bg-violet-500", "bg-fuchsia-500", "bg-slate-700"];
        return {
          label: block.name,
          val: percentage,
          color: colors[index % colors.length],
        };
      });

      const onDutyStaff = await prisma.hostelStaff.count({
        where: { companyId, isOnDuty: true },
      });

      const analyticsData = {
        occupancy: `${occupancyRate}%`,
        revenue: `${currency} ${revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
        invoicedRevenue,
        collectedRevenue,
        outstandingBalance,
        currency,
        mttr: `${mttr} hrs`,
        visitors: visitorCount,
        activeStaff: onDutyStaff,
        wingData,
      };

      try {
        await cacheSet(cacheKey, analyticsData, 60);
    } catch (e) { }

    return formatResponse(true, analyticsData, "Analytics fetched successfully", 200);
  } catch (error) {
    console.error("REPORTS_API_ERROR", error);
    return formatResponse(false, null, "Analytics failed", 500);
  }
}

export const GET = withApiHandler(getAnalytics, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"],
});
