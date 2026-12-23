import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createShiftSchema = z.object({
  routeId: objectIdSchema,
  driverId: objectIdSchema,
  vehicleId: objectIdSchema,
  startTime: z.string().min(1, "Start time is required"),
  endTime: z.string().min(1, "End time is required"),
});

export const GET = withApiHandler(
  async (req: Request, context) => {
    const { searchParams } = new URL(req.url);
    const companyId = context.companyId;
    const dateStr = searchParams.get("date");

    if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

    const dateFilter = dateStr
      ? {
          startTime: {
            gte: new Date(`${dateStr}T00:00:00.000Z`),
            lte: new Date(`${dateStr}T23:59:59.999Z`),
          },
        }
      : {};

    const cacheKey = buildTenantCacheKey(companyId, "shifts", { date: dateStr || "all" });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const shifts = await prisma.transportShift.findMany({
      where: { companyId, ...dateFilter },
      include: {
        route: { select: { name: true, startPoint: true, endPoint: true } },
        driver: { select: { user: { select: { name: true } } } },
        vehicle: { select: { registration: true, type: true } },
      },
      orderBy: { startTime: "asc" },
      take: 200,
    });

    try {
      await cacheSet(cacheKey, shifts, 60);
    } catch (e) {}

    return formatResponse(true, shifts, "Shifts retrieved successfully", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"], companyRecords: { routeId: "transportRoute", driverId: "transportDriver", vehicleId: "transportVehicle" } },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

      const parsed = await parseJsonBody(req, createShiftSchema);
      if (!parsed.success) return parsed.response;

      const { routeId, driverId, vehicleId, startTime, endTime } = parsed.data;
      const start = new Date(startTime);
      const end = new Date(endTime);

      const conflict = await prisma.transportShift.findFirst({
        where: {
          companyId,
          status: { not: "CANCELLED" },
          OR: [{ driverId }, { vehicleId }],
          AND: [{ startTime: { lt: end } }, { endTime: { gt: start } }],
        },
        include: {
          driver: { select: { user: { select: { name: true } } } },
          vehicle: { select: { registration: true } },
        },
      });

      if (conflict) {
        const entity =
          conflict.driverId === driverId
            ? `Driver (${conflict.driver?.user?.name || "Driver"})`
            : `Vehicle (${conflict.vehicle?.registration || "Vehicle"})`;
        return formatResponse(false, null, `${entity} is already booked for this time slot.`, 409);
      }

      const newShift = await prisma.transportShift.create({
        data: {
          routeId,
          driverId,
          vehicleId,
          startTime: start,
          endTime: end,
          companyId,
          status: "SCHEDULED",
        },
        include: {
          route: { select: { name: true } },
          driver: { select: { user: { select: { name: true } } } },
          vehicle: { select: { registration: true } },
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:shifts:*`),
          cacheDel(`admin:shifts:*`),
        ]);
      } catch (e) {}
      return formatResponse(true, newShift, "Shift authorized and dispatched", 201);
    } catch (error: any) {
      console.error("SHIFT_POST_ERROR", error);
      return formatResponse(false, null, "Failed to create shift", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { routeId: "transportRoute", driverId: "transportDriver", vehicleId: "transportVehicle" } },
);
