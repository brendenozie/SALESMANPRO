import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

    export const GET = withApiHandler(
      async (_req, context) => {
        try {
          const companyId = context.companyId;
          if (!companyId) {
            return formatResponse(false, null, "Company ID is required", 400);
          }

              const resolvedParams = await context.params;
              const id = resolvedParams?.id;
              if(!id || !isValidObjectId(id)) {
                return formatResponse(false, null, "Valid shift ID is required", 400);
        }

    const cacheKey = buildTenantCacheKey(companyId, `manifest:${id}`, {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch { }

      const shift = await prisma.transportShift.findFirst({
        where: { id, companyId },
        include: {
          route: true,
          vehicle: true,
          driver: true,
        },
      });

if (!shift) return formatResponse(false, null, "Shift not found", 404);

const passengers = await prisma.transportAssignment.findMany({
  where: {
    routeId: shift.routeId,
    startDate: { lte: new Date() },
    OR: [{ endDate: null }, { endDate: { gte: new Date() } }],
  },
  include: {
    user: {
      select: {
        id: true,
        name: true,
        image: true,
        role: true,
      },
    },
  },
  take: 500,
});

const payload = {
  shift,
  passengers: passengers.map((p) => p.user),
  stops: shift.route.stops,
};

try {
  await cacheSet(cacheKey, payload, 60);
} catch { }

return formatResponse(true, payload, "Manifest generated", 200);
    } catch (error) {
  console.error("Error fetching manifest:", error);
  return formatResponse(false, null, "Failed to load manifest", 500);
}
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"], companyRecords: { id: "transportShift", routeId: "transportRoute" } }
);
