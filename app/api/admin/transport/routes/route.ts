import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createRouteSchema = z.object({
  name: z.string().trim().min(1, "Route name is required"),
  startPoint: z.string().trim().min(1, "Start point is required"),
  endPoint: z.string().trim().min(1, "End point is required"),
  stops: z.array(z.any()).optional(),
  vehicleId: objectIdSchema.optional(),
});

const getRoutes = async (_request: Request, context: { companyId?: string }) => {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

  const cacheKey = buildTenantCacheKey(companyId, "routes", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const routes = await prisma.transportRoute.findMany({
    where: { companyId },
    include: {
      vehicle: {
        select: { registration: true, make: true, model: true },
      },
      _count: {
        select: { assignments: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  try {
    await cacheSet(cacheKey, routes, 60);
  } catch (e) { }

  return formatResponse(true, routes, "Routes retrieved successfully", 200);
};

const postRoute = async (request: Request, context: { companyId?: string }) => {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

  const parsed = await parseJsonBody(request, createRouteSchema);
  if (!parsed.success) return parsed.response;

  const { name, startPoint, endPoint, stops, vehicleId } = parsed.data;

  if (vehicleId) {
    const vehicle = await prisma.transportVehicle.findFirst({
      where: { id: vehicleId, companyId },
      select: { id: true },
    });
    if (!vehicle) {
      return formatResponse(false, null, "Vehicle not found in this company", 404);
    }
  }

  const route = await prisma.transportRoute.create({
    data: {
      name,
      startPoint,
      endPoint,
      stops: stops || [],
      companyId,
      vehicleId: vehicleId || null,
    },
    include: {
      vehicle: { select: { registration: true, make: true, model: true } },
    },
  });

  try {
    await Promise.all([
      cacheDel(`tenant:${companyId}:routes:*`),
      cacheDel(`admin:routes:*`),
    ]);
  } catch (e) { }
  return formatResponse(true, route, "New route established", 201);
};

export const GET = withApiHandler(getRoutes, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle" },
});
export const POST = withApiHandler(postRoute, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle" },
});
