import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_request: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized company ID is required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "calendar", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const events = await prisma.leaveRequest.findMany({
        where: {
          companyId,
          status: { in: ["APPROVED", "PENDING"] },
        },
        include: { user: { select: { name: true } } },
        take: 300,
      });

      const formattedEvents = events.map((e) => ({
        id: e.id,
        title: e.user?.name || "Unknown User",
        start: e.startDate,
        end: e.endDate,
        type: e.type,
        status: e.status,
      }));

      try {
        await cacheSet(cacheKey, formattedEvents, 60);
      } catch (e) { }

      return formatResponse(true, formattedEvents, "Calendar data fetched", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to load calendar", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.view", "staff.edit"] },
);
