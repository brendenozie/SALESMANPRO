import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { startOfDay, subDays } from "date-fns";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

    const cacheKey = buildTenantCacheKey(companyId, "analytics", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    try {
      const sevenDaysAgo = subDays(startOfDay(new Date()), 7);

      const [totalBeds, activeAllocations, resolvedTickets, visitorCount, blocks, onDutyStaff] =
        await Promise.all([
          prisma.hostelRoom.aggregate({
            where: { block: { companyId } },
            _sum: { capacity: true },
          }),
          prisma.hostelAllocation.count({
            where: {
              status: "ACTIVE",
              room: { block: { companyId } },
            },
          }),
          prisma.hostelMaintenanceRequest.findMany({
            where: {
              room: { block: { companyId } },
              status: "COMPLETED",
              resolvedDate: { not: null },
            },
            select: { createdAt: true, resolvedDate: true },
            take: 500,
          }),
          prisma.hostelVisitor.count({
            where: { companyId, checkIn: { gte: sevenDaysAgo } },
          }),
          prisma.hostelBlock.findMany({
            where: { companyId },
            include: {
              rooms: {
                include: {
                  allocations: { where: { status: "ACTIVE" }, select: { id: true } },
                },
              },
            },
            take: 100,
          }),
          prisma.hostelStaff.count({
            where: { companyId, isOnDuty: true },
          }),
        ]);

      const totalCapacity = totalBeds._sum.capacity || 0;
      const occupancyRate =
        totalCapacity > 0 ? ((activeAllocations / totalCapacity) * 100).toFixed(1) : "0";

      const totalRepairTime = resolvedTickets.reduce((acc, ticket) => {
        if (!ticket.resolvedDate) return acc;
        return acc + (ticket.resolvedDate.getTime() - ticket.createdAt.getTime());
      }, 0);

      const mttr =
        resolvedTickets.length > 0
          ? (totalRepairTime / resolvedTickets.length / 3600000).toFixed(1)
          : "0";

      const colors = ["bg-indigo-500", "bg-violet-500", "bg-fuchsia-500", "bg-slate-700"];
      const wingData = blocks.map((block, index) => {
        const blockCapacity = block.rooms.reduce((acc, r) => acc + r.capacity, 0);
        const blockOccupancy = block.rooms.reduce((acc, r) => acc + r.allocations.length, 0);
        const percentage = blockCapacity > 0 ? Math.round((blockOccupancy / blockCapacity) * 100) : 0;

        return {
          label: block.name,
          val: percentage,
          color: colors[index % colors.length],
        };
      });

      const analyticsData = {
        occupancy: `${occupancyRate}%`,
        mttr: `${mttr} hrs`,
        visitors: visitorCount.toString(),
        activeStaff: onDutyStaff,
        wingData,
      };

      try {
        await cacheSet(cacheKey, analyticsData, 60);
      } catch (e) {
        console.error("Error caching analytics data:", e);
      }

      return formatResponse(true, analyticsData, "Analytics fetched successfully", 200);
    } catch (error) {
      console.error("REPORTS_API_ERROR", error);
      return formatResponse(false, null, "Analytics failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"] },
);
