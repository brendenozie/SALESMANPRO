import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createFuelSchema = z.object({
  vehicleId: objectIdSchema,
  quantity: z.coerce.number().positive("Quantity must be positive"),
  cost: z.coerce.number().nonnegative("Cost must be non-negative"),
  odometer: z.coerce.number().nonnegative("Odometer must be non-negative"),
  notes: z.string().optional(),
});

export const GET = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

    const cacheKey = buildTenantCacheKey(companyId, "fuel", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const logs = await prisma.transportFuelLog.findMany({
      where: { vehicle: { companyId } },
      include: { vehicle: { select: { registration: true, type: true } } },
      orderBy: { date: "desc" },
      take: 200,
    });

    try {
      await cacheSet(cacheKey, logs, 60);
    } catch (e) {}

    return formatResponse(true, logs, "Fuel logs retrieved", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle" } },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

      const parsed = await parseJsonBody(req, createFuelSchema);
      if (!parsed.success) return parsed.response;

      const { vehicleId, quantity, cost, odometer, notes } = parsed.data;

      const vehicle = await prisma.transportVehicle.findFirst({
        where: { id: vehicleId, companyId },
        select: { id: true },
      });
      if (!vehicle) {
        return formatResponse(false, null, "Vehicle not found in this company", 404);
      }

      const log = await prisma.transportFuelLog.create({
        data: {
          vehicleId,
          quantity,
          cost,
          odometer,
          notes,
          date: new Date(),
        },
        include: { vehicle: { select: { registration: true, type: true } } },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:fuel:*`),
          cacheDel(`admin:fuel:*`),
        ]);
      } catch (e) {}
      return formatResponse(true, log, "Refuel event recorded", 201);
    } catch (error: any) {
      console.error("[TRANSPORT_FUEL_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to record refuel event", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle" } },
);
