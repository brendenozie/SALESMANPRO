import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

const createVehicleSchema = z.object({
  registration: z.string().trim().min(1, "Registration is required"),
  make: z.string().trim().optional(),
  model: z.string().trim().optional(),
  type: z.string().trim().optional(),
  capacity: z.coerce.number().int().min(1).max(500).optional(),
  mileage: z.coerce.number().min(0).optional(),
  year: z.coerce.number().int().min(1950).max(2100).optional(),
});

const getVehicles = async (request: Request, context: { companyId?: string }) => {
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const status = searchParams.get("status");
  const type = searchParams.get("type");

  if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

  const cacheKey = buildTenantCacheKey(companyId, "vehicles", { status, type });

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  const vehicles = await prisma.transportVehicle.findMany({
    where: {
      companyId,
      ...(status && { status: status as any }),
      ...(type && { type: type as any }),
    },
    include: {
      _count: {
        select: { routes: true, maintenances: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  try {
    await cacheSet(cacheKey, vehicles, 60);
  } catch (e) {}

  return formatResponse(true, vehicles, "Fleet data retrieved", 200);
};

const postVehicle = async (request: Request, context: { companyId?: string }) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized company ID required", 400);
  }

  const parsed = await parseJsonBody(request, createVehicleSchema);
  if (!parsed.success) return parsed.response;

  const { registration, make, model, type, capacity, mileage, year } = parsed.data;

  try {
    const vehicle = await prisma.transportVehicle.create({
      data: {
        registration: registration.toUpperCase(),
        make: make || "",
        model: model || "",
        type: (type || "BUS") as any,
        capacity: capacity ?? 14,
        companyId,
        status: "ACTIVE",
        mileage,
        year,
      },
    });

    try {
      await Promise.all([
        cacheDel(`tenant:${companyId}:vehicles:*`),
        cacheDel(`admin:vehicles:*`),
      ]);
    } catch (e) {}
    return formatResponse(true, vehicle, "Vehicle successfully added to fleet", 201);
  } catch (error: any) {
    if (error.code === "P2002") {
      return formatResponse(false, null, "Registration number already exists", 409);
    }
    throw error;
  }
};

export const GET = withApiHandler(getVehicles, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"],
});
export const POST = withApiHandler(postVehicle, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["logistics.manage", "school.manage"],
});
