import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createMaintenanceSchema = z.object({
  vehicleId: objectIdSchema,
  description: z.string().trim().min(1, "Description is required"),
  scheduledDate: z.string().min(1, "Scheduled date is required"),
  cost: z.coerce.number().nonnegative().optional(),
  status: z.string().trim().optional(),
  notes: z.string().optional(),
});

export const GET = withApiHandler(
  async (_req: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

    const cacheKey = buildTenantCacheKey(companyId, "maintenance", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    const records = await prisma.transportMaintenance.findMany({
      where: { vehicle: { companyId } },
      include: { vehicle: { select: { registration: true, model: true } } },
      orderBy: { scheduledDate: "desc" },
      take: 200,
    });

    try {
      await cacheSet(cacheKey, records, 60);
    } catch (e) {}

    return formatResponse(true, records, "Maintenance history retrieved", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle" } },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

      const parsed = await parseJsonBody(req, createMaintenanceSchema);
      if (!parsed.success) return parsed.response;

      const { vehicleId, description, scheduledDate, cost, status, notes } = parsed.data;

      const vehicle = await prisma.transportVehicle.findFirst({
        where: { id: vehicleId, companyId },
        select: { id: true },
      });
      if (!vehicle) {
        return formatResponse(false, null, "Vehicle not found in this company", 404);
      }

      const maintenance = await prisma.transportMaintenance.create({
        data: {
          vehicleId,
          description,
          scheduledDate: new Date(scheduledDate),
          cost: cost ?? 0,
          status: (status || "SCHEDULED") as any,
          notes,
        },
        include: {
          vehicle: { select: { registration: true, make: true, model: true } },
        },
      });

      if (status === "IN_PROGRESS") {
        await prisma.transportVehicle.update({
          where: { id: vehicleId },
          data: { status: "MAINTENANCE" },
        });
      }

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:maintenance:*`),
          cacheDel(`admin:maintenance:*`),
        ]);
      } catch (e) {}
      return formatResponse(true, maintenance, "Service record created", 201);
    } catch (error: any) {
      console.error("[TRANSPORT_MAINTENANCE_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to create maintenance record", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle" } },
);
