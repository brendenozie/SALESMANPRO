import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { startOfMonth, endOfMonth, subMonths } from "date-fns";

export const GET = withApiHandler(
  async (req: Request, context) => {
    const { searchParams } = new URL(req.url);
    const companyId = context.companyId;
    const period = searchParams.get("period") || "current";

    if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

    const cacheKey = buildTenantCacheKey(companyId, "reports", { period });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const targetDate = period === "current" ? new Date() : subMonths(new Date(), 1);
    const monthStart = startOfMonth(targetDate);
    const monthEnd = endOfMonth(targetDate);

    const [fuelLogs, maintenance, shiftStats, vehicleEfficiency] = await Promise.all([
      prisma.transportFuelLog.findMany({
        where: {
          vehicle: { companyId },
          date: { gte: monthStart, lte: monthEnd },
        },
        select: { cost: true, quantity: true },
        take: 1000,
      }),
      prisma.transportMaintenance.aggregate({
        where: {
          vehicle: { companyId },
          completedDate: { gte: monthStart, lte: monthEnd },
        },
        _sum: { cost: true },
        _count: { id: true },
      }),
      prisma.transportShift.groupBy({
        by: ["status"],
        where: {
          companyId,
          startTime: { gte: monthStart, lte: monthEnd },
        },
        _count: { id: true },
      }),
      prisma.transportVehicle.findMany({
        where: { companyId },
        select: {
          registration: true,
          fuelLogs: {
            where: { date: { gte: monthStart, lte: monthEnd } },
            orderBy: { odometer: "desc" },
            select: { odometer: true, quantity: true },
            take: 200,
          },
        },
        take: 200,
      }),
    ]);

    const totalFuelCost = fuelLogs.reduce((acc, log) => acc + log.cost, 0);

    const formattedEfficiency = vehicleEfficiency.map((v) => {
      const logs = v.fuelLogs;
      if (logs.length < 2) return { registration: v.registration, kml: 0 };

      const distance = (logs[0].odometer || 0) - (logs[logs.length - 1].odometer || 0);
      const fuelUsed = logs.reduce((sum, l) => sum + l.quantity, 0);
      return {
        registration: v.registration,
        kml: fuelUsed > 0 ? (distance / fuelUsed).toFixed(2) : 0,
      };
    });

    const reportPayload = {
      summary: {
        totalSpending: totalFuelCost + (maintenance._sum.cost || 0),
        fuelCost: totalFuelCost,
        maintenanceCost: maintenance._sum.cost || 0,
        maintenanceCount: maintenance._count.id,
      },
      shifts: shiftStats,
      efficiency: formattedEfficiency,
    };

    try {
      await cacheSet(cacheKey, reportPayload, 60);
    } catch (e) {}

    return formatResponse(true, reportPayload, "Reports generated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
